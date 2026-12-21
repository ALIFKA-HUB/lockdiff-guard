import {
  discoverAndReadTargets,
  foldCaseForCollision,
  type DiscoverTargetsInput,
  type GitTargetFile,
} from "../adapters/git.js";
import { normalizeNpmPair } from "../adapters/npm.js";
import type { ParseOptions } from "../adapters/parse.js";
import { normalizePnpmPair } from "../adapters/pnpm.js";
import { normalizePolicyPair } from "../adapters/policy.js";
import { canonicalizeAllowHost, compareCodePoint, matchPosixGlob } from "./canonical.js";
import { buildChangeSet } from "./diff.js";
import {
  BudgetTracker,
  MAX_FILE_BYTES,
  MAX_LOCKFILES,
  MAX_POLICY_FILES,
  MAX_SCALAR_BYTES,
  MAX_TOTAL_BYTES,
  checkFileSize,
  checkScalarBytes,
} from "./limits.js";
import {
  DIAGNOSTIC_LEVEL_RANK,
  SEVERITY_RANK,
  type CandidateFinding,
  type ChangeSet,
  type Diagnostic,
  type FailOnLevel,
  type FileChangeKind,
  type FileFormat,
  type FileRole,
  type Finding,
  type NormalizedLockDelta,
  type OfflineScopeReport,
  type PolicyDelta,
  type ScanDecision,
  type ScanReport,
  type ScanStatus,
  type ScannedFile,
  type Severity,
  type SuppressionsReport,
} from "./model.js";
import { VALID_RULE_IDS, evaluateAllRules } from "../rules/index.js";

export const DEFAULT_TOOL_VERSION = "0.1.1";

export const DEFAULT_OFFLINE_SCOPE: OfflineScopeReport = Object.freeze({
  npmV3:
    "npm v3 lockfile metadata (hasInstallScript, resolved, integrity, bin, inBundle) is inspected offline; registry packument install scripts are not fetched.",
  pnpmV9:
    "pnpm v9.0 lockfile metadata (resolution, prepare, hasBin, patched, overrides, patchedDependencies) is inspected offline; registry install scripts and binNames are not observable offline.",
  provenanceAndCve:
    "npm provenance attestation checks and CVE vulnerability scanning are not performed offline.",
});

export const ALLOW_HOST_ELIGIBLE_RULES: ReadonlySet<string> = new Set([
  "LD010",
  "LD011",
  "LD015",
  "LD016",
]);

export const SECONDARY_DEDUP_RULES: ReadonlySet<string> = new Set(["LD020", "LD022"]);

const VALID_FAIL_ON_LEVELS: ReadonlySet<string> = new Set([
  "critical",
  "high",
  "medium",
  "none",
]);

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const WINDOWS_DRIVE_PREFIX_RE = /^[A-Za-z]:/;

const CANONICAL_TARGET_SPECS: ReadonlyMap<
  string,
  {
    readonly canonicalBasename: string;
    readonly role: FileRole;
    readonly format: Exclude<FileFormat, "unknown">;
  }
> = new Map([
  ["PACKAGE-LOCK.JSON", { canonicalBasename: "package-lock.json", role: "lockfile", format: "npm-v3" }],
  ["PNPM-LOCK.YAML", { canonicalBasename: "pnpm-lock.yaml", role: "lockfile", format: "pnpm-v9" }],
  ["PNPM-WORKSPACE.YAML", { canonicalBasename: "pnpm-workspace.yaml", role: "policy", format: "pnpm-workspace" }],
  ["PACKAGE.JSON", { canonicalBasename: "package.json", role: "policy", format: "package-json" }],
  [".NPMRC", { canonicalBasename: ".npmrc", role: "policy", format: "npmrc" }],
]);

export type ScanOptions = {
  readonly toolVersion?: string | undefined;
  readonly failOn?: string | undefined;
  readonly allowHosts?: readonly string[] | undefined;
  readonly ignorePaths?: readonly string[] | undefined;
  readonly ignoreRules?: readonly string[] | undefined;
  readonly parseOptions?: ParseOptions | undefined;
  readonly offlineScope?: OfflineScopeReport | undefined;
};

export type ScanTargetsInput = {
  readonly targets: readonly GitTargetFile[];
  readonly files?: readonly ScannedFile[] | undefined;
  readonly diagnostics?: readonly Diagnostic[] | undefined;
  readonly ignoredFileCount?: number | undefined;
  readonly uninspectedFileCount?: number | undefined;
  readonly baseCommit?: string | null | undefined;
  readonly headCommit?: string | null | undefined;
};

export type ScanGitCommitsInput = DiscoverTargetsInput &
  Omit<ScanOptions, "ignorePaths"> & {
    readonly ignorePaths?: readonly string[] | undefined;
  };

export function exitCodeForDecision(decision: ScanDecision): 0 | 1 | 2 {
  switch (decision) {
    case "pass":
      return 0;
    case "block":
      return 1;
    case "error":
      return 2;
  }
}

type ValidatedIgnorePaths = {
  readonly list: readonly string[];
  readonly diagnostics: readonly Diagnostic[];
};

type ValidatedScanOptions = {
  readonly toolVersion: string;
  readonly failOn: FailOnLevel;
  readonly allowHostsList: readonly string[];
  readonly allowHostsSet: ReadonlySet<string>;
  readonly ignorePathsList: readonly string[];
  readonly ignoreRulesList: readonly string[];
  readonly ignoreRulesSet: ReadonlySet<string>;
  readonly offlineScope: OfflineScopeReport;
  readonly diagnostics: readonly Diagnostic[];
};

function makeErrorDiagnostic(
  code: string,
  message: string,
  file: string | null = null,
  entryKey: string | null = null,
): Diagnostic {
  return Object.freeze({
    level: "error",
    code,
    file,
    entryKey,
    message,
  });
}

function isValidIgnorePathGlob(glob: unknown): glob is string {
  if (typeof glob !== "string") return false;
  if (glob.length === 0) return false;
  if (CONTROL_CHAR_RE.test(glob)) return false;
  if (!checkScalarBytes(glob, MAX_SCALAR_BYTES).ok) return false;
  if (glob.includes("\\")) return false;
  if (glob.startsWith("/")) return false;
  if (WINDOWS_DRIVE_PREFIX_RE.test(glob)) return false;

  const segments = glob.split("/");
  let hasMeaningfulSegment = false;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i]!;
    if (seg === "..") return false;
    if (seg !== "" && seg !== ".") {
      hasMeaningfulSegment = true;
    }
  }
  return hasMeaningfulSegment;
}

function validateIgnorePaths(rawIgnorePaths: readonly string[] | undefined): ValidatedIgnorePaths {
  const valid = new Set<string>();
  const diagnostics: Diagnostic[] = [];

  if (rawIgnorePaths !== undefined) {
    if (!Array.isArray(rawIgnorePaths)) {
      diagnostics.push(
        makeErrorDiagnostic(
          "CONFIG_INVALID_IGNORE_PATH",
          "Invalid ignore-path option; expected array",
        ),
      );
      return {
        list: Object.freeze([]),
        diagnostics,
      };
    }
    for (let i = 0; i < rawIgnorePaths.length; i += 1) {
      const glob: unknown = rawIgnorePaths[i];
      if (!isValidIgnorePathGlob(glob)) {
        diagnostics.push(
          makeErrorDiagnostic("CONFIG_INVALID_IGNORE_PATH", "Invalid ignore-path glob pattern"),
        );
        continue;
      }
      valid.add(glob);
    }
  }

  return {
    list: Object.freeze([...valid].sort(compareCodePoint)),
    diagnostics,
  };
}

function validateScanOptions(options: ScanOptions | undefined): ValidatedScanOptions {
  const diagnostics: Diagnostic[] = [];

  let failOn: FailOnLevel = "high";
  if (options?.failOn !== undefined) {
    if (typeof options.failOn === "string" && VALID_FAIL_ON_LEVELS.has(options.failOn)) {
      failOn = options.failOn as FailOnLevel;
    } else {
      diagnostics.push(
        makeErrorDiagnostic("CONFIG_INVALID_FAIL_ON", "Invalid fail-on threshold value"),
      );
      failOn = "high";
    }
  }

  const allowHostsSet = new Set<string>();
  if (options?.allowHosts !== undefined) {
    if (!Array.isArray(options.allowHosts)) {
      diagnostics.push(
        makeErrorDiagnostic(
          "CONFIG_INVALID_ALLOW_HOST",
          "Invalid allow-host option; expected array",
        ),
      );
    } else {
      for (let i = 0; i < options.allowHosts.length; i += 1) {
        const raw: unknown = options.allowHosts[i];
        if (typeof raw !== "string") {
          diagnostics.push(
            makeErrorDiagnostic("CONFIG_INVALID_ALLOW_HOST", "Invalid allow-host value"),
          );
          continue;
        }
        const res = canonicalizeAllowHost(raw);
        if (!res.ok) {
          diagnostics.push(
            makeErrorDiagnostic("CONFIG_INVALID_ALLOW_HOST", "Invalid allow-host value"),
          );
          continue;
        }
        allowHostsSet.add(res.hostPort);
      }
    }
  }

  const ignoreRulesSet = new Set<string>();
  if (options?.ignoreRules !== undefined) {
    if (!Array.isArray(options.ignoreRules)) {
      diagnostics.push(
        makeErrorDiagnostic(
          "CONFIG_INVALID_IGNORE_RULE",
          "Invalid ignore-rule option; expected array",
        ),
      );
    } else {
      for (let i = 0; i < options.ignoreRules.length; i += 1) {
        const raw: unknown = options.ignoreRules[i];
        if (typeof raw !== "string" || !VALID_RULE_IDS.has(raw)) {
          diagnostics.push(
            makeErrorDiagnostic("CONFIG_INVALID_IGNORE_RULE", "Invalid ignore-rule ID"),
          );
          continue;
        }
        ignoreRulesSet.add(raw);
      }
    }
  }

  const ignorePathsRes = validateIgnorePaths(options?.ignorePaths);
  for (let i = 0; i < ignorePathsRes.diagnostics.length; i += 1) {
    diagnostics.push(ignorePathsRes.diagnostics[i]!);
  }

  const toolVersion =
    typeof options?.toolVersion === "string" && options.toolVersion.length > 0
      ? options.toolVersion
      : DEFAULT_TOOL_VERSION;

  const rawScope = options?.offlineScope ?? DEFAULT_OFFLINE_SCOPE;
  const offlineScope: OfflineScopeReport = Object.freeze({
    npmV3: rawScope.npmV3,
    pnpmV9: rawScope.pnpmV9,
    provenanceAndCve: rawScope.provenanceAndCve,
  });

  return {
    toolVersion,
    failOn,
    allowHostsList: Object.freeze([...allowHostsSet].sort(compareCodePoint)),
    allowHostsSet,
    ignorePathsList: ignorePathsRes.list,
    ignoreRulesList: Object.freeze([...ignoreRulesSet].sort(compareCodePoint)),
    ignoreRulesSet,
    offlineScope,
    diagnostics,
  };
}

function isBlockingSeverity(severity: Severity, failOn: FailOnLevel): boolean {
  switch (failOn) {
    case "none":
      return false;
    case "critical":
      return severity === "critical";
    case "high":
      return severity === "critical" || severity === "high";
    case "medium":
      return severity === "critical" || severity === "high" || severity === "medium";
  }
}

function isAllowedHostTarget(target: string, allowHostsSet: ReadonlySet<string>): boolean {
  if (allowHostsSet.size === 0) return false;
  const canonical = canonicalizeAllowHost(target);
  return canonical.ok && canonical.hostPort === target && allowHostsSet.has(canonical.hostPort);
}

function compareDedupCandidates(a: CandidateFinding, b: CandidateFinding): number {
  const aSecondary = SECONDARY_DEDUP_RULES.has(a.ruleId) ? 1 : 0;
  const bSecondary = SECONDARY_DEDUP_RULES.has(b.ruleId) ? 1 : 0;
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    aSecondary - bSecondary ||
    compareCodePoint(a.ruleId, b.ruleId) ||
    compareCodePoint(a.subject, b.subject) ||
    compareCodePoint(a.entryKey, b.entryKey) ||
    compareCodePoint(a.message, b.message) ||
    compareCodePoint(a.before ?? "", b.before ?? "") ||
    compareCodePoint(a.after ?? "", b.after ?? "") ||
    compareCodePoint(a.action, b.action)
  );
}

function compareFindings(a: Finding, b: Finding): number {
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    compareCodePoint(a.file, b.file) ||
    compareCodePoint(a.ruleId, b.ruleId) ||
    compareCodePoint(a.subject, b.subject) ||
    compareCodePoint(a.entryKey, b.entryKey) ||
    compareCodePoint(a.message, b.message) ||
    compareCodePoint(a.before ?? "", b.before ?? "") ||
    compareCodePoint(a.after ?? "", b.after ?? "") ||
    compareCodePoint(a.action, b.action)
  );
}

function compareNullablePresence(a: string | null, b: string | null): -1 | 0 | 1 {
  if (a === null) return b === null ? 0 : -1;
  return b === null ? 1 : 0;
}

function compareDiagnostics(a: Diagnostic, b: Diagnostic): number {
  return (
    DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] ||
    compareCodePoint(a.code, b.code) ||
    compareCodePoint(a.file ?? "", b.file ?? "") ||
    compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") ||
    compareCodePoint(a.message, b.message) ||
    compareNullablePresence(a.file, b.file) ||
    compareNullablePresence(a.entryKey, b.entryKey)
  );
}

function compareScannedFiles(a: ScannedFile, b: ScannedFile): number {
  return (
    compareCodePoint(a.path, b.path) ||
    compareCodePoint(a.role, b.role) ||
    compareCodePoint(a.changeKind, b.changeKind) ||
    compareCodePoint(a.format, b.format)
  );
}

function dedupAndSortDiagnostics(input: readonly Diagnostic[]): readonly Diagnostic[] {
  const seen = new Set<string>();
  const out: Diagnostic[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const d = input[i]!;
    const key = JSON.stringify([d.level, d.code, d.file, d.entryKey, d.message]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(
      Object.freeze({
        level: d.level,
        code: d.code,
        file: d.file,
        entryKey: d.entryKey,
        message: d.message,
      }),
    );
  }
  out.sort(compareDiagnostics);
  return Object.freeze(out);
}

function dedupAndSortFiles(input: readonly ScannedFile[]): readonly ScannedFile[] {
  const seen = new Set<string>();
  const out: ScannedFile[] = [];
  for (let i = 0; i < input.length; i += 1) {
    const f = input[i]!;
    const key = JSON.stringify([f.path, f.role, f.changeKind, f.format]);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(
      Object.freeze({
        path: f.path,
        role: f.role,
        format: f.format,
        changeKind: f.changeKind,
      }),
    );
  }
  out.sort(compareScannedFiles);
  return Object.freeze(out);
}

type ReportMeta = {
  readonly baseCommit: string | null;
  readonly headCommit: string | null;
  readonly ignoredFileCount: number;
};

function evaluateChangeSetInternal(
  changeSet: ChangeSet,
  validated: ValidatedScanOptions,
  meta: ReportMeta,
): ScanReport {
  // 1. Evaluate all rules
  const candidates = evaluateAllRules(changeSet);

  // 2. Explicit suppressions BEFORE deduplication (diagnostics are NEVER suppressed)
  const surviving: CandidateFinding[] = [];
  let suppressedFindingCount = 0;

  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i]!;
    const suppressedByRule = validated.ignoreRulesSet.has(c.ruleId);
    const suppressedByHost =
      ALLOW_HOST_ELIGIBLE_RULES.has(c.ruleId) &&
      c.allowHostTarget !== undefined &&
      isAllowedHostTarget(c.allowHostTarget, validated.allowHostsSet);

    if (suppressedByRule || suppressedByHost) {
      suppressedFindingCount += 1;
      continue;
    }
    surviving.push(c);
  }

  // 3. Monotonic per-change deduplication keyed by (file, changeKey)
  const groups = new Map<string, CandidateFinding[]>();
  for (let i = 0; i < surviving.length; i += 1) {
    const c = surviving[i]!;
    const groupKey = JSON.stringify([c.file, c.changeKey]);
    const list = groups.get(groupKey);
    if (list === undefined) {
      groups.set(groupKey, [c]);
    } else {
      list.push(c);
    }
  }

  const findings: Finding[] = [];
  for (const group of groups.values()) {
    group.sort(compareDedupCandidates);
    const primary = group[0]!;
    const otherRuleIdSet = new Set<string>();
    for (let i = 1; i < group.length; i += 1) {
      const ruleId = group[i]!.ruleId;
      if (ruleId !== primary.ruleId) {
        otherRuleIdSet.add(ruleId);
      }
    }
    const otherRuleIds = [...otherRuleIdSet].sort(compareCodePoint);
    const message =
      otherRuleIds.length > 0
        ? `${primary.message} [merged: ${otherRuleIds.join(", ")}]`
        : primary.message;

    // Emit clean 9-field Finding (never include changeKey or allowHostTarget)
    findings.push(
      Object.freeze({
        ruleId: primary.ruleId,
        severity: primary.severity,
        file: primary.file,
        subject: primary.subject,
        entryKey: primary.entryKey,
        before: primary.before,
        after: primary.after,
        message,
        action: primary.action,
      }),
    );
  }

  // 4. Total deterministic sort & threshold counters
  findings.sort(compareFindings);
  const frozenFindings = Object.freeze(findings);

  const bySeverityMutable: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    info: 0,
  };
  let blockingCount = 0;
  let warningCount = 0;

  for (let i = 0; i < frozenFindings.length; i += 1) {
    const f = frozenFindings[i]!;
    bySeverityMutable[f.severity] += 1;
    if (isBlockingSeverity(f.severity, validated.failOn)) {
      blockingCount += 1;
    } else if (f.severity !== "info") {
      warningCount += 1;
    }
  }

  const combinedDiagnostics: Diagnostic[] = [];
  for (let i = 0; i < changeSet.diagnostics.length; i += 1) {
    combinedDiagnostics.push(changeSet.diagnostics[i]!);
  }
  for (let i = 0; i < validated.diagnostics.length; i += 1) {
    combinedDiagnostics.push(validated.diagnostics[i]!);
  }
  const frozenDiagnostics = dedupAndSortDiagnostics(combinedDiagnostics);

  let diagnosticErrorCount = 0;
  for (let i = 0; i < frozenDiagnostics.length; i += 1) {
    if (frozenDiagnostics[i]!.level === "error") {
      diagnosticErrorCount += 1;
    }
  }

  const frozenFiles = dedupAndSortFiles(changeSet.files);
  let ignoredFilesInList = 0;
  for (let i = 0; i < frozenFiles.length; i += 1) {
    if (frozenFiles[i]!.changeKind === "ignored") {
      ignoredFilesInList += 1;
    }
  }
  const ignoredFileCount = Math.max(ignoredFilesInList, meta.ignoredFileCount);

  // 5. Final decision & incomplete precedence
  const status: ScanStatus = diagnosticErrorCount > 0 ? "incomplete" : "complete";
  const decision: ScanDecision =
    status === "incomplete" ? "error" : blockingCount > 0 ? "block" : "pass";

  const suppressions: SuppressionsReport = Object.freeze({
    allowHosts: validated.allowHostsList,
    ignorePaths: validated.ignorePathsList,
    ignoreRules: validated.ignoreRulesList,
    suppressedFindingCount,
    ignoredFileCount,
  });

  const summary = Object.freeze({
    blockingCount,
    warningCount,
    diagnosticErrorCount,
    bySeverity: Object.freeze(bySeverityMutable),
  });

  return Object.freeze({
    toolVersion: validated.toolVersion,
    baseCommit: meta.baseCommit,
    headCommit: meta.headCommit,
    status,
    decision,
    failOn: validated.failOn,
    summary,
    files: frozenFiles,
    findings: frozenFindings,
    diagnostics: frozenDiagnostics,
    suppressions,
    offlineScope: validated.offlineScope,
  });
}

export function evaluateChangeSet(changeSet: ChangeSet, options?: ScanOptions): ScanReport {
  const validated = validateScanOptions(options);
  return evaluateChangeSetInternal(changeSet, validated, {
    baseCommit: null,
    headCommit: null,
    ignoredFileCount: 0,
  });
}

function isUnsafeTargetPath(targetPath: string): boolean {
  return targetPath.length === 0 || targetPath.includes("\\") || targetPath.includes("\x00");
}

function isValidLockfileFormat(format: unknown): format is "npm-v3" | "pnpm-v9" {
  return format === "npm-v3" || format === "pnpm-v9";
}

function isValidPolicyFormat(
  format: unknown,
): format is "npmrc" | "pnpm-workspace" | "package-json" {
  return format === "npmrc" || format === "pnpm-workspace" || format === "package-json";
}

function toSafeRole(role: unknown): FileRole {
  return role === "lockfile" || role === "policy" ? role : "lockfile";
}

function toSafeFileFormat(format: unknown): FileFormat {
  if (
    format === "npm-v3" ||
    format === "pnpm-v9" ||
    format === "pnpm-workspace" ||
    format === "package-json" ||
    format === "npmrc"
  ) {
    return format;
  }
  return "unknown";
}

function toSafeChangeKind(changeKind: unknown): FileChangeKind {
  if (
    changeKind === "diff" ||
    changeKind === "baseline" ||
    changeKind === "deleted" ||
    changeKind === "ignored"
  ) {
    return changeKind;
  }
  return "diff";
}

type TargetSpec = {
  readonly canonicalBasename: string;
  readonly role: FileRole;
  readonly format: Exclude<FileFormat, "unknown">;
};

type DiagnosticErrorIndex = {
  readonly codes: Set<string>;
  readonly files: Set<string>;
  readonly codeFiles: Set<string>;
};

function addDiagnosticToIndex(index: DiagnosticErrorIndex, d: Diagnostic): void {
  if (d.level !== "error") return;
  index.codes.add(d.code);
  if (d.file !== null) {
    index.files.add(d.file);
    index.codeFiles.add(JSON.stringify([d.code, d.file]));
  }
}

function pushDiagnostic(
  diagnostics: Diagnostic[],
  index: DiagnosticErrorIndex,
  d: Diagnostic,
): void {
  diagnostics.push(d);
  addDiagnosticToIndex(index, d);
}

function hasErrorCode(index: DiagnosticErrorIndex, code: string): boolean {
  return index.codes.has(code);
}

function hasErrorForFile(index: DiagnosticErrorIndex, file: string): boolean {
  return index.files.has(file);
}

function hasErrorCodeForFile(
  index: DiagnosticErrorIndex,
  code: string,
  file: string,
): boolean {
  return index.codeFiles.has(JSON.stringify([code, file]));
}

function resolveTargetSpec(p: string): {
  readonly spec: TargetSpec | undefined;
  readonly checkBasename: string;
} {
  const slashBasename = p.split("/").pop() ?? "";
  let spec = CANONICAL_TARGET_SPECS.get(foldCaseForCollision(slashBasename));
  let checkBasename = slashBasename;
  if (spec === undefined && p.includes("\\")) {
    const winBasename = p.split(/[\\/]/).pop() ?? "";
    const winSpec = CANONICAL_TARGET_SPECS.get(foldCaseForCollision(winBasename));
    if (winSpec !== undefined) {
      spec = winSpec;
      checkBasename = winBasename;
    }
  }
  return { spec, checkBasename };
}

function resolveDeterministicFallbackMeta(
  spec: TargetSpec | undefined,
  targetList: readonly GitTargetFile[],
  manifestList: readonly ScannedFile[],
): { readonly role: FileRole; readonly changeKind: Exclude<FileChangeKind, "ignored"> } {
  let role: FileRole = "lockfile";
  if (spec !== undefined) {
    role = spec.role;
  } else {
    const roles = new Set<FileRole>();
    for (let i = 0; i < targetList.length; i += 1) {
      const r = targetList[i]!.role;
      if (r === "lockfile" || r === "policy") roles.add(r);
    }
    for (let i = 0; i < manifestList.length; i += 1) {
      const r = manifestList[i]!.role;
      if (r === "lockfile" || r === "policy") roles.add(r);
    }
    if (roles.size === 1) {
      for (const r of roles) role = r;
    }
  }

  const changeKinds = new Set<Exclude<FileChangeKind, "ignored">>();
  for (let i = 0; i < targetList.length; i += 1) {
    const k = targetList[i]!.changeKind;
    if (k === "diff" || k === "baseline" || k === "deleted") changeKinds.add(k);
  }
  for (let i = 0; i < manifestList.length; i += 1) {
    const k = manifestList[i]!.changeKind;
    if (k === "diff" || k === "baseline" || k === "deleted") changeKinds.add(k);
  }
  let changeKind: Exclude<FileChangeKind, "ignored"> = "diff";
  if (changeKinds.size === 1) {
    for (const k of changeKinds) changeKind = k;
  }

  return { role, changeKind };
}

export function runScan(input: ScanTargetsInput, options?: ScanOptions): ScanReport {
  const validated = validateScanOptions(options);
  const diagnostics: Diagnostic[] = [];
  const errorIndex: DiagnosticErrorIndex = {
    codes: new Set<string>(),
    files: new Set<string>(),
    codeFiles: new Set<string>(),
  };
  if (input.diagnostics !== undefined) {
    for (let i = 0; i < input.diagnostics.length; i += 1) {
      pushDiagnostic(diagnostics, errorIndex, input.diagnostics[i]!);
    }
  }

  if (input.uninspectedFileCount !== undefined) {
    const invalidCount =
      !Number.isSafeInteger(input.uninspectedFileCount) || input.uninspectedFileCount < 0;
    if (
      (invalidCount || input.uninspectedFileCount > 0) &&
      !hasErrorCode(errorIndex, "LIMIT_AGGREGATE_EXCEEDED")
    ) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "LIMIT_AGGREGATE_EXCEEDED",
          "Target file scan incomplete; remaining file(s) not inspected",
        ),
      );
    }
  }

  const inputFiles = input.files ?? [];
  const manifestRecordsByPath = new Map<string, ScannedFile[]>();
  const manifestSeenByPath = new Map<string, Set<string>>();
  const conflictingPaths = new Set<string>();

  // Step A: group unique manifest records per exact path in deterministic order.
  for (let i = 0; i < inputFiles.length; i += 1) {
    const f = inputFiles[i]!;
    let seen = manifestSeenByPath.get(f.path);
    let list = manifestRecordsByPath.get(f.path);
    if (seen === undefined || list === undefined) {
      seen = new Set<string>();
      list = [];
      manifestSeenByPath.set(f.path, seen);
      manifestRecordsByPath.set(f.path, list);
    }
    const sig = JSON.stringify([f.role, f.format, f.changeKind]);
    if (!seen.has(sig)) {
      seen.add(sig);
      list.push(f);
    }
  }

  for (const [p, list] of manifestRecordsByPath) {
    if (list.length > 1) {
      list.sort(
        (a, b) =>
          compareCodePoint(a.role, b.role) ||
          compareCodePoint(a.format, b.format) ||
          compareCodePoint(a.changeKind, b.changeKind),
      );
      conflictingPaths.add(p);
    }
  }

  // Step B: group ALL target entries per exact path, flagging duplicates and manifest conflicts.
  const targetsByPathAll = new Map<string, GitTargetFile[]>();
  const duplicateTargetPaths = new Set<string>();
  const targetByPath = new Map<string, GitTargetFile>();

  for (let i = 0; i < input.targets.length; i += 1) {
    const t = input.targets[i]!;
    let list = targetsByPathAll.get(t.path);
    if (list === undefined) {
      list = [];
      targetsByPathAll.set(t.path, list);
    }
    list.push(t);
  }

  for (const [targetPath, list] of targetsByPathAll) {
    if (list.length === 1) {
      targetByPath.set(targetPath, list[0]!);
    } else {
      duplicateTargetPaths.add(targetPath);
    }
  }

  for (const [targetPath, t] of targetByPath) {
    const manifestList = manifestRecordsByPath.get(targetPath);
    if (manifestList === undefined) continue;
    for (let i = 0; i < manifestList.length; i += 1) {
      const f = manifestList[i]!;
      const incompatible =
        f.changeKind === "ignored" ||
        f.role !== t.role ||
        (f.format !== "unknown" && f.format !== t.format) ||
        f.changeKind !== t.changeKind;
      if (incompatible) {
        conflictingPaths.add(targetPath);
        break;
      }
    }
  }

  // Step C: build complete sorted path universe & ignore-candidate flags.
  const allPaths = [
    ...new Set([
      ...targetByPath.keys(),
      ...manifestRecordsByPath.keys(),
      ...duplicateTargetPaths,
    ]),
  ].sort(compareCodePoint);

  const ignoreCandidateByPath = new Map<string, boolean>();
  for (let i = 0; i < allPaths.length; i += 1) {
    const p = allPaths[i]!;
    if (
      isUnsafeTargetPath(p) ||
      duplicateTargetPaths.has(p) ||
      conflictingPaths.has(p) ||
      hasErrorForFile(errorIndex, p)
    ) {
      ignoreCandidateByPath.set(p, false);
    } else if (targetByPath.has(p)) {
      ignoreCandidateByPath.set(
        p,
        validated.ignorePathsList.some((glob) => matchPosixGlob(p, glob)),
      );
    } else {
      const f = manifestRecordsByPath.get(p)![0]!;
      ignoreCandidateByPath.set(
        p,
        f.changeKind === "ignored" ||
          validated.ignorePathsList.some((glob) => matchPosixGlob(p, glob)),
      );
    }
  }

  // Step D: build folded collision groups across ALL paths (matching git.ts parity).
  const foldedGroups = new Map<string, { readonly paths: Set<string>; hasNonIgnored: boolean }>();
  for (let i = 0; i < allPaths.length; i += 1) {
    const p = allPaths[i]!;
    const folded = foldCaseForCollision(p);
    const isIgnoredCandidate = ignoreCandidateByPath.get(p) === true;
    let group = foldedGroups.get(folded);
    if (group === undefined) {
      group = { paths: new Set<string>(), hasNonIgnored: false };
      foldedGroups.set(folded, group);
    }
    group.paths.add(p);
    if (!isIgnoredCandidate) {
      group.hasNonIgnored = true;
    }
  }

  // Step E: process sorted allPaths in a single deterministic loop.
  const reconciledFiles: ScannedFile[] = [];
  const budget = new BudgetTracker();
  let lockfilesCapped = false;
  let policyFilesCapped = false;
  let bytesBudgetExceeded = false;
  let lockfileCapFile: string | null = null;
  let policyCapFile: string | null = null;
  let byteCapFile: string | null = null;
  let uninspectedLockfiles = 0;
  let uninspectedPolicies = 0;
  let uninspectedByteBudgetFiles = 0;

  const lockDeltas: NormalizedLockDelta[] = [];
  const policyDeltas: PolicyDelta[] = [];

  for (let i = 0; i < allPaths.length; i += 1) {
    const p = allPaths[i]!;
    const group = foldedGroups.get(foldCaseForCollision(p))!;
    const isIgnoredCandidate = ignoreCandidateByPath.get(p) === true;

    if (isIgnoredCandidate && !group.hasNonIgnored) {
      const source = targetByPath.get(p) ?? manifestRecordsByPath.get(p)![0]!;
      reconciledFiles.push({
        path: p,
        role: toSafeRole(source.role),
        format: toSafeFileFormat(source.format),
        changeKind: "ignored",
      });
      continue;
    }

    const isUnsafe = isUnsafeTargetPath(p);
    if (isUnsafe && !hasErrorCodeForFile(errorIndex, "GIT_UNSAFE_PATH", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "GIT_UNSAFE_PATH",
          "Target path is empty or contains unsafe characters",
          p,
        ),
      );
    }

    const isDuplicate = duplicateTargetPaths.has(p);
    if (isDuplicate && !hasErrorCodeForFile(errorIndex, "SCAN_DUPLICATE_TARGET", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic("SCAN_DUPLICATE_TARGET", "Duplicate target path detected", p),
      );
    }

    const isConflict = conflictingPaths.has(p);
    if (isConflict && !hasErrorCodeForFile(errorIndex, "SCAN_CONFLICTING_FILE_RECORD", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "SCAN_CONFLICTING_FILE_RECORD",
          "Conflicting file metadata records for path",
          p,
        ),
      );
    }

    const isColliding = group.paths.size > 1;
    if (isColliding && !hasErrorCodeForFile(errorIndex, "GIT_AMBIGUOUS_PATH_CASING", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "GIT_AMBIGUOUS_PATH_CASING",
          "Target path has colliding case-insensitive path",
          p,
        ),
      );
    }

    const { spec, checkBasename } = resolveTargetSpec(p);
    const isNonCanonical = spec !== undefined && checkBasename !== spec.canonicalBasename;
    if (isNonCanonical && !hasErrorCodeForFile(errorIndex, "GIT_AMBIGUOUS_PATH_CASING", p)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "GIT_AMBIGUOUS_PATH_CASING",
          "Target path has non-canonical casing",
          p,
        ),
      );
    }

    if (isUnsafe || isDuplicate || isConflict || isColliding || isNonCanonical) {
      const fallback = resolveDeterministicFallbackMeta(
        spec,
        targetsByPathAll.get(p) ?? [],
        manifestRecordsByPath.get(p) ?? [],
      );
      reconciledFiles.push({
        path: p,
        role: fallback.role,
        format: "unknown",
        changeKind: fallback.changeKind,
      });
      continue;
    }

    const t = targetByPath.get(p);
    if (t === undefined) {
      // Manifest-only entry
      const f = manifestRecordsByPath.get(p)![0]!;
      if (hasErrorForFile(errorIndex, p)) {
        const fallback = resolveDeterministicFallbackMeta(
          spec,
          [],
          manifestRecordsByPath.get(p) ?? [],
        );
        const safeFormat = toSafeFileFormat(f.format);
        const compatibleFormat =
          (spec !== undefined && safeFormat !== spec.format) ||
          (fallback.role === "lockfile"
            ? safeFormat !== "unknown" && !isValidLockfileFormat(safeFormat)
            : safeFormat !== "unknown" && !isValidPolicyFormat(safeFormat))
            ? "unknown"
            : safeFormat;
        reconciledFiles.push({
          path: f.path,
          role: fallback.role,
          format: compatibleFormat,
          changeKind: fallback.changeKind,
        });
        continue;
      }

      if (spec !== undefined && (f.role !== spec.role || f.format !== spec.format)) {
        pushDiagnostic(
          diagnostics,
          errorIndex,
          makeErrorDiagnostic(
            "SCAN_INVALID_TARGET",
            "Manifest file role or format does not match recognized target filename",
            p,
          ),
        );
        reconciledFiles.push({
          path: p,
          role: spec.role,
          format: "unknown",
          changeKind: toSafeChangeKind(f.changeKind),
        });
        continue;
      }

      if (f.role === "lockfile" && f.changeKind === "deleted" && isValidLockfileFormat(f.format)) {
        if (lockfilesCapped) {
          uninspectedLockfiles += 1;
          continue;
        }
        const cap = budget.consumeLockfile();
        if (!cap.ok) {
          lockfilesCapped = true;
          lockfileCapFile = p;
          uninspectedLockfiles += 1;
          continue;
        }
        reconciledFiles.push(f);
        continue;
      }

      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "SCAN_MISSING_TARGET_CONTENT",
          "Manifest file entry is missing target content for inspection",
          p,
        ),
      );
      reconciledFiles.push({
        path: f.path,
        role: toSafeRole(f.role),
        format: "unknown",
        changeKind: toSafeChangeKind(f.changeKind),
      });
      continue;
    }

    // Target entry
    if (spec !== undefined && (t.role !== spec.role || t.format !== spec.format)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "SCAN_INVALID_TARGET",
          "Target role or format does not match recognized target filename",
          t.path,
        ),
      );
      reconciledFiles.push({
        path: t.path,
        role: spec.role,
        format: "unknown",
        changeKind: toSafeChangeKind(t.changeKind),
      });
      continue;
    }

    if (t.role === "lockfile") {
      if (lockfilesCapped) {
        uninspectedLockfiles += 1;
        continue;
      }
      const cap = budget.consumeLockfile();
      if (!cap.ok) {
        lockfilesCapped = true;
        lockfileCapFile = t.path;
        uninspectedLockfiles += 1;
        continue;
      }
    } else if (t.role === "policy") {
      if (policyFilesCapped) {
        uninspectedPolicies += 1;
        continue;
      }
      const cap = budget.consumePolicyFile();
      if (!cap.ok) {
        policyFilesCapped = true;
        policyCapFile = t.path;
        uninspectedPolicies += 1;
        continue;
      }
    } else {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "SCAN_INVALID_TARGET",
          "Invalid target role specification",
          t.path,
        ),
      );
      reconciledFiles.push({
        path: t.path,
        role: toSafeRole(t.role),
        format: "unknown",
        changeKind: toSafeChangeKind(t.changeKind),
      });
      continue;
    }

    const baseIsValidType = t.baseText === null || typeof t.baseText === "string";
    const headIsValidType = t.headText === null || typeof t.headText === "string";
    if (!baseIsValidType || !headIsValidType) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "SCAN_INVALID_TARGET",
          "Target blob content must be a string or null",
          t.path,
        ),
      );
      reconciledFiles.push({
        path: t.path,
        role: t.role,
        format: "unknown",
        changeKind: toSafeChangeKind(t.changeKind),
      });
      continue;
    }

    if (t.role === "lockfile") {
      if (!isValidLockfileFormat(t.format)) {
        pushDiagnostic(
          diagnostics,
          errorIndex,
          makeErrorDiagnostic(
            "SCAN_INVALID_TARGET",
            "Lockfile target has unsupported or mismatched format",
            t.path,
          ),
        );
        reconciledFiles.push({
          path: t.path,
          role: "lockfile",
          format: "unknown",
          changeKind: toSafeChangeKind(t.changeKind),
        });
        continue;
      }

      if (t.changeKind === "deleted") {
        if (t.headText !== null) {
          pushDiagnostic(
            diagnostics,
            errorIndex,
            makeErrorDiagnostic(
              "SCAN_INVALID_TARGET",
              "Deleted lockfile target must have null head content",
              t.path,
            ),
          );
          reconciledFiles.push({
            path: t.path,
            role: "lockfile",
            format: "unknown",
            changeKind: "deleted",
          });
          continue;
        }
        reconciledFiles.push({
          path: t.path,
          role: "lockfile",
          format: t.format,
          changeKind: "deleted",
        });
        continue;
      }

      const validBaseline =
        t.changeKind === "baseline" && t.headText !== null && t.baseText === null;
      const validDiff =
        t.changeKind === "diff" && t.baseText !== null && t.headText !== null;
      if (!validBaseline && !validDiff) {
        pushDiagnostic(
          diagnostics,
          errorIndex,
          makeErrorDiagnostic(
            "SCAN_INVALID_TARGET",
            "Lockfile target is missing required base or head content",
            t.path,
          ),
        );
        reconciledFiles.push({
          path: t.path,
          role: "lockfile",
          format: "unknown",
          changeKind: toSafeChangeKind(t.changeKind),
        });
        continue;
      }

      if (bytesBudgetExceeded) {
        uninspectedByteBudgetFiles += 1;
        continue;
      }
      const baseBytes = t.baseText !== null ? Buffer.byteLength(t.baseText, "utf8") : 0;
      const headBytes = t.headText !== null ? Buffer.byteLength(t.headText, "utf8") : 0;
      if (
        !checkFileSize(baseBytes, MAX_FILE_BYTES).ok ||
        !checkFileSize(headBytes, MAX_FILE_BYTES).ok
      ) {
        pushDiagnostic(
          diagnostics,
          errorIndex,
          makeErrorDiagnostic(
            "LIMIT_FILE_TOO_LARGE",
            "Target blob exceeds maximum file size",
            t.path,
          ),
        );
        reconciledFiles.push({
          path: t.path,
          role: "lockfile",
          format: t.format,
          changeKind: t.changeKind,
        });
        continue;
      }
      if (!budget.consumeBytes(baseBytes + headBytes).ok) {
        bytesBudgetExceeded = true;
        byteCapFile ??= t.path;
        uninspectedByteBudgetFiles += 1;
        continue;
      }

      reconciledFiles.push({
        path: t.path,
        role: "lockfile",
        format: t.format,
        changeKind: t.changeKind,
      });

      const delta =
        t.format === "npm-v3"
          ? normalizeNpmPair(t.path, t.baseText, t.headText, options?.parseOptions)
          : normalizePnpmPair(t.path, t.baseText, t.headText, options?.parseOptions);
      lockDeltas.push(delta);
      continue;
    }

    // t.role === "policy"
    if (!isValidPolicyFormat(t.format)) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "SCAN_INVALID_TARGET",
          "Policy target has unsupported or mismatched format",
          t.path,
        ),
      );
      reconciledFiles.push({
        path: t.path,
        role: "policy",
        format: "unknown",
        changeKind: toSafeChangeKind(t.changeKind),
      });
      continue;
    }

    const validBaseline =
      t.changeKind === "baseline" && t.headText !== null && t.baseText === null;
    const validDiff =
      t.changeKind === "diff" && t.baseText !== null && t.headText !== null;
    const validDeleted =
      t.changeKind === "deleted" && t.baseText !== null && t.headText === null;
    if (!validBaseline && !validDiff && !validDeleted) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "SCAN_INVALID_TARGET",
          "Policy target is missing required base or head content",
          t.path,
        ),
      );
      reconciledFiles.push({
        path: t.path,
        role: "policy",
        format: t.format,
        changeKind: toSafeChangeKind(t.changeKind),
      });
      continue;
    }

    if (bytesBudgetExceeded) {
      uninspectedByteBudgetFiles += 1;
      continue;
    }
    const baseBytes = t.baseText !== null ? Buffer.byteLength(t.baseText, "utf8") : 0;
    const headBytes = t.headText !== null ? Buffer.byteLength(t.headText, "utf8") : 0;
    if (
      !checkFileSize(baseBytes, MAX_FILE_BYTES).ok ||
      !checkFileSize(headBytes, MAX_FILE_BYTES).ok
    ) {
      pushDiagnostic(
        diagnostics,
        errorIndex,
        makeErrorDiagnostic(
          "LIMIT_FILE_TOO_LARGE",
          "Target blob exceeds maximum file size",
          t.path,
        ),
      );
      reconciledFiles.push({
        path: t.path,
        role: "policy",
        format: t.format,
        changeKind: t.changeKind,
      });
      continue;
    }
    if (!budget.consumeBytes(baseBytes + headBytes).ok) {
      bytesBudgetExceeded = true;
      byteCapFile ??= t.path;
      uninspectedByteBudgetFiles += 1;
      continue;
    }

    reconciledFiles.push({
      path: t.path,
      role: "policy",
      format: t.format,
      changeKind: t.changeKind,
    });

    const policyDelta = normalizePolicyPair(
      t.path,
      t.format,
      t.baseText,
      t.headText,
      options?.parseOptions,
    );
    policyDeltas.push(policyDelta);
  }

  // Step F: emit aggregate limit diagnostics.
  if (lockfilesCapped) {
    pushDiagnostic(
      diagnostics,
      errorIndex,
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate lockfile limit of ${MAX_LOCKFILES} exceeded; ${uninspectedLockfiles} remaining lockfile(s) not inspected`,
        lockfileCapFile,
      ),
    );
  }
  if (policyFilesCapped) {
    pushDiagnostic(
      diagnostics,
      errorIndex,
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate policy file limit of ${MAX_POLICY_FILES} exceeded; ${uninspectedPolicies} remaining policy file(s) not inspected`,
        policyCapFile,
      ),
    );
  }
  if (bytesBudgetExceeded) {
    pushDiagnostic(
      diagnostics,
      errorIndex,
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate byte budget of ${MAX_TOTAL_BYTES} bytes exceeded; ${uninspectedByteBudgetFiles} remaining target file(s) not inspected`,
        byteCapFile,
      ),
    );
  }

  const changeSet = buildChangeSet({
    lockDeltas,
    policyDeltas,
    files: reconciledFiles,
    diagnostics,
  });

  // Step G: compute ignoredFileCount strictly from reconciled unique files inventory.
  const ignoredFileCount = changeSet.files.filter((f) => f.changeKind === "ignored").length;

  return evaluateChangeSetInternal(changeSet, validated, {
    baseCommit: input.baseCommit ?? null,
    headCommit: input.headCommit ?? null,
    ignoredFileCount,
  });
}

export async function scanGitCommits(input: ScanGitCommitsInput): Promise<ScanReport> {
  const ignorePathsRes = validateIgnorePaths(input.ignorePaths);

  const discoverInput: DiscoverTargetsInput = {
    baseCommit: input.baseCommit,
    headCommit: input.headCommit,
    cwd: input.cwd,
    ignorePaths: ignorePathsRes.list,
    ...(input.timeoutMs !== undefined ? { timeoutMs: input.timeoutMs } : {}),
    ...(input.parentEnv !== undefined ? { parentEnv: input.parentEnv } : {}),
    ...(input.commandRunner !== undefined ? { commandRunner: input.commandRunner } : {}),
  };

  const discovered = await discoverAndReadTargets(discoverInput);

  const scanOptions: ScanOptions = {
    ...(input.toolVersion !== undefined ? { toolVersion: input.toolVersion } : {}),
    ...(input.failOn !== undefined ? { failOn: input.failOn } : {}),
    ...(input.allowHosts !== undefined ? { allowHosts: input.allowHosts } : {}),
    ...(input.ignorePaths !== undefined ? { ignorePaths: input.ignorePaths } : {}),
    ...(input.ignoreRules !== undefined ? { ignoreRules: input.ignoreRules } : {}),
    ...(input.parseOptions !== undefined ? { parseOptions: input.parseOptions } : {}),
    ...(input.offlineScope !== undefined ? { offlineScope: input.offlineScope } : {}),
  };

  return runScan(
    {
      targets: discovered.targets,
      files: discovered.files,
      diagnostics: discovered.diagnostics,
      ignoredFileCount: discovered.ignoredFileCount,
      uninspectedFileCount: discovered.uninspectedFileCount,
      baseCommit: input.baseCommit,
      headCommit: input.headCommit,
    },
    scanOptions,
  );
}
