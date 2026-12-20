import { compareCodePoint } from "./canonical.js";
import {
  DIAGNOSTIC_LEVEL_RANK,
  type AmbiguousGroup,
  type BinMap,
  type ChangeSet,
  type Diagnostic,
  type Evidence,
  type LocalPathClassification,
  type LockChangeSet,
  type ModifiedPackagePair,
  type NormalizedLockDelta,
  type NormalizedPackageEntry,
  type NormalizedPnpmSnapshotEntry,
  type PatchedDependencyEntry,
  type PnpmPatchedAdded,
  type PolicyDelta,
  type ScannedFile,
  type SriSet,
} from "./model.js";

export type BuildChangeSetInput = {
  readonly lockDeltas: readonly NormalizedLockDelta[];
  readonly policyDeltas: readonly PolicyDelta[];
  readonly files: readonly ScannedFile[];
  readonly diagnostics?: readonly Diagnostic[] | undefined;
};

const UNKNOWN_EVIDENCE_MESSAGE = "Unknown evidence encountered during diff analysis";
const AMBIGUOUS_SWAP_MESSAGE =
  "Ambiguous security attribute or integrity change detected across multiple package entries";
const LINE_KEY_RE = /^line:\d+$/;
const NPMRC_AMBIG_IGNORE_RE = /^Ambiguous casing for ignore-scripts key on line \d+$/;
const NPMRC_AMBIG_REGISTRY_RE = /^Ambiguous casing for registry key on line \d+$/;
const NPMRC_KEY_INTERP_RE = /^Environment interpolation is not allowed in \.npmrc key on line \d+$/;
const NPMRC_WHOLE_FILE_PATTERNS: Readonly<Record<string, RegExp>> = Object.freeze({
  LIMIT_SCALAR_TOO_LARGE: /^Line \d+ exceeds maximum allowed byte size$/,
  NPMRC_UNSUPPORTED_SECTION: /^Unsupported INI section header on line \d+$/,
  NPMRC_SYNTAX_ERROR: /^Malformed quoted key on line \d+$/,
});
const NPMRC_SCOPED_PATTERNS: Readonly<Record<string, RegExp>> = Object.freeze({
  NPMRC_INVALID_VALUE: /^Missing value for scoped registry on line \d+$/,
  NPMRC_INVALID_KEY: /^Invalid scoped registry key on line \d+$/,
  NPMRC_DUPLICATE_KEY: /^Duplicate scoped registry key on line \d+$/,
  NPMRC_ENV_INTERPOLATION: /^Environment interpolation is not allowed in scoped registry value on line \d+$/,
  NPMRC_INVALID_REGISTRY_URL: /^Invalid URL for scoped registry on line \d+$/,
});
const MAX_MATCH_WORK = 250_000;
const MAX_REWEIGHT_ITERS = 12;
const MAX_EXACT_DFS_TYPES = 16;
const MAX_PENALTY_WEIGHT = 1_000_000_000;

function appendAll<T>(target: T[], source: readonly T[]): void {
  for (let i = 0; i < source.length; i += 1) {
    target.push(source[i]!);
  }
}

function encodeTupleParts(parts: readonly string[]): string {
  return parts.map((p) => `${p.length}:${p}`).join("|");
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

function fileEntryCodeKey(file: string, entryKey: string | null, code: string): string {
  return encodeTupleParts([file, entryKey === null ? "n" : `k:${entryKey}`, code]);
}

function fileCodeKey(file: string, code: string): string {
  return encodeTupleParts([file, code]);
}

function npmrcHintKey(file: string, code: string, hint: string): string {
  return encodeTupleParts([file, code, hint]);
}

function isNpmrcWholeFileLineCode(code: string): boolean {
  return (
    code === "LIMIT_SCALAR_TOO_LARGE" ||
    code === "NPMRC_UNSUPPORTED_SECTION" ||
    code === "NPMRC_SYNTAX_ERROR"
  );
}

class DiagnosticIndex {
  private readonly byFileEntryCode = new Set<string>();
  private readonly byFileLineCode = new Set<string>();
  private readonly npmrcLineHints = new Set<string>();
  private readonly pnpmOverridesEntryFiles = new Set<string>();

  add(d: Diagnostic): void {
    if (d.level !== "error" || d.file === null) return;
    this.byFileEntryCode.add(fileEntryCodeKey(d.file, d.entryKey, d.code));
    if (
      d.code === "PNPM_INVALID_OVERRIDES" &&
      d.entryKey !== null &&
      d.message === "pnpm overrides entries must be non-empty strings"
    ) {
      this.pnpmOverridesEntryFiles.add(d.file);
    }
    if (d.entryKey !== null && LINE_KEY_RE.test(d.entryKey)) {
      const wholeRe = Object.hasOwn(NPMRC_WHOLE_FILE_PATTERNS, d.code)
        ? NPMRC_WHOLE_FILE_PATTERNS[d.code]
        : undefined;
      if (wholeRe !== undefined && wholeRe.test(d.message)) {
        this.byFileLineCode.add(fileCodeKey(d.file, d.code));
      }
      if (d.code === "NPMRC_AMBIGUOUS_KEY_CASING") {
        if (NPMRC_AMBIG_IGNORE_RE.test(d.message)) {
          this.npmrcLineHints.add(npmrcHintKey(d.file, d.code, "ignore-scripts"));
        } else if (NPMRC_AMBIG_REGISTRY_RE.test(d.message)) {
          this.npmrcLineHints.add(npmrcHintKey(d.file, d.code, "registry"));
        }
      } else if (d.code === "NPMRC_ENV_INTERPOLATION" && NPMRC_KEY_INTERP_RE.test(d.message)) {
        this.npmrcLineHints.add(npmrcHintKey(d.file, d.code, ".npmrc key"));
      }
      const scopedRe = Object.hasOwn(NPMRC_SCOPED_PATTERNS, d.code)
        ? NPMRC_SCOPED_PATTERNS[d.code]
        : undefined;
      if (scopedRe !== undefined && scopedRe.test(d.message)) {
        this.npmrcLineHints.add(npmrcHintKey(d.file, d.code, "scoped registry"));
      }
    }
  }

  hasFileEntryCode(file: string, entryKey: string | null, code: string): boolean {
    return this.byFileEntryCode.has(fileEntryCodeKey(file, entryKey, code));
  }

  hasFileLineCode(file: string, code: string): boolean {
    return this.byFileLineCode.has(fileCodeKey(file, code));
  }

  hasNpmrcLineHint(file: string, code: string, hint: string): boolean {
    return this.npmrcLineHints.has(npmrcHintKey(file, code, hint));
  }

  hasPnpmOverridesEntryError(file: string): boolean {
    return this.pnpmOverridesEntryFiles.has(file);
  }
}

function normalizeUnknownCode(code: string | undefined): string {
  return code ?? "DIFF_UNKNOWN_EVIDENCE";
}

function emitUnknownOnce(
  diagnostics: Diagnostic[],
  emittedExact: Set<string>,
  file: string,
  entryKey: string | null,
  code: string,
): void {
  const exactKey = fileEntryCodeKey(file, entryKey, code);
  if (emittedExact.has(exactKey)) return;
  emittedExact.add(exactKey);
  diagnostics.push({
    level: "error",
    code,
    file,
    entryKey,
    message: UNKNOWN_EVIDENCE_MESSAGE,
  });
}

function emitUnknownPackageIfMissing(
  diagnostics: Diagnostic[],
  existingIndex: DiagnosticIndex,
  emittedExact: Set<string>,
  file: string,
  locator: string,
  code: string,
): void {
  if (existingIndex.hasFileEntryCode(file, locator, code)) return;
  emitUnknownOnce(diagnostics, emittedExact, file, locator, code);
}

function emitUnknownEntryExactIfMissing(
  diagnostics: Diagnostic[],
  existingIndex: DiagnosticIndex,
  emittedExact: Set<string>,
  file: string,
  entryKey: string | null,
  rawCode: string | undefined,
): void {
  const code = normalizeUnknownCode(rawCode);
  if (existingIndex.hasFileEntryCode(file, entryKey, code)) return;
  emitUnknownOnce(diagnostics, emittedExact, file, entryKey, code);
}

function emitUnknownLockOverridesIfMissing(
  diagnostics: Diagnostic[],
  existingIndex: DiagnosticIndex,
  emittedExact: Set<string>,
  file: string,
  rawCode: string | undefined,
): void {
  const code = normalizeUnknownCode(rawCode);
  if (existingIndex.hasFileEntryCode(file, null, code)) return;
  if (code === "PNPM_INVALID_OVERRIDES" && existingIndex.hasPnpmOverridesEntryError(file)) return;
  emitUnknownOnce(diagnostics, emittedExact, file, null, code);
}

function emitUnknownNpmrcFieldIfMissing(
  diagnostics: Diagnostic[],
  existingIndex: DiagnosticIndex,
  emittedExact: Set<string>,
  file: string,
  fieldKey: "ignore-scripts" | "registry" | "scopedRegistries",
  rawCode: string | undefined,
): void {
  const code = normalizeUnknownCode(rawCode);
  if (existingIndex.hasFileEntryCode(file, fieldKey, code)) return;
  if (existingIndex.hasFileEntryCode(file, null, code)) return;
  if (fieldKey === "scopedRegistries") {
    if (isNpmrcWholeFileLineCode(code) && existingIndex.hasFileLineCode(file, code)) return;
    if (
      code === "NPMRC_ENV_INTERPOLATION" &&
      existingIndex.hasNpmrcLineHint(file, code, ".npmrc key")
    ) {
      return;
    }
    if (existingIndex.hasNpmrcLineHint(file, code, "scoped registry")) return;
  } else {
    if (isNpmrcWholeFileLineCode(code) && existingIndex.hasFileLineCode(file, code)) return;
    if (
      code === "NPMRC_AMBIGUOUS_KEY_CASING" &&
      existingIndex.hasNpmrcLineHint(file, code, fieldKey)
    ) {
      return;
    }
    if (
      code === "NPMRC_ENV_INTERPOLATION" &&
      existingIndex.hasNpmrcLineHint(file, code, ".npmrc key")
    ) {
      return;
    }
  }
  emitUnknownOnce(diagnostics, emittedExact, file, fieldKey, code);
}

function emitUnknownPolicyFieldIfMissing(
  diagnostics: Diagnostic[],
  existingIndex: DiagnosticIndex,
  emittedExact: Set<string>,
  file: string,
  fieldKey: string,
  rawCode: string | undefined,
  isPnpmSubfield = false,
): void {
  const code = normalizeUnknownCode(rawCode);
  if (existingIndex.hasFileEntryCode(file, fieldKey, code)) return;
  if (existingIndex.hasFileEntryCode(file, null, code)) return;
  if (isPnpmSubfield && existingIndex.hasFileEntryCode(file, "pnpm", code)) return;
  emitUnknownOnce(diagnostics, emittedExact, file, fieldKey, code);
}

function hasUnknownInPackage(entry: NormalizedPackageEntry): boolean {
  if (
    entry.effectiveName.status === "unknown" ||
    entry.explicitName.status === "unknown" ||
    entry.derivedName.status === "unknown" ||
    entry.version.status === "unknown" ||
    entry.sourceKind.status === "unknown" ||
    entry.resolvedUrl.status === "unknown" ||
    entry.localPath.status === "unknown" ||
    entry.integrity.status === "unknown" ||
    entry.hasInstallScript.status === "unknown" ||
    entry.prepare.status === "unknown" ||
    entry.bin.status === "unknown" ||
    entry.hasBin.status === "unknown" ||
    entry.inBundle.status === "unknown" ||
    entry.patched.status === "unknown" ||
    entry.isLink.status === "unknown" ||
    entry.gitHosted.status === "unknown"
  ) {
    return true;
  }
  return entry.localPath.status === "present" && entry.localPath.value.kind === "unknown";
}

function collectUnknownCodesInPackage(entry: NormalizedPackageEntry): string[] {
  const codes = new Set<string>();
  const fields: readonly Evidence<unknown>[] = [
    entry.effectiveName,
    entry.explicitName,
    entry.derivedName,
    entry.version,
    entry.sourceKind,
    entry.resolvedUrl,
    entry.localPath,
    entry.integrity,
    entry.hasInstallScript,
    entry.prepare,
    entry.bin,
    entry.hasBin,
    entry.inBundle,
    entry.patched,
    entry.isLink,
    entry.gitHosted,
  ];
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i]!;
    if (field.status === "unknown") {
      codes.add(normalizeUnknownCode(field.code));
    }
  }
  if (entry.localPath.status === "present" && entry.localPath.value.kind === "unknown") {
    codes.add(normalizeUnknownCode(entry.localPath.value.code));
  }
  if (codes.size === 0) return [];
  return [...codes].sort(compareCodePoint);
}

function collectUnknownCodesInSnapshot(entry: NormalizedPnpmSnapshotEntry): string[] {
  const codes = new Set<string>();
  if (entry.patched.status === "unknown") {
    codes.add(normalizeUnknownCode(entry.patched.code));
  }
  if (entry.optional.status === "unknown") {
    codes.add(normalizeUnknownCode(entry.optional.code));
  }
  if (codes.size === 0) return [];
  return [...codes].sort(compareCodePoint);
}

function propagateLockPatchedDepsUnknown(
  diagnostics: Diagnostic[],
  existingIndex: DiagnosticIndex,
  emittedExact: Set<string>,
  file: string,
  ev: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>,
): void {
  if (ev.status === "unknown") {
    emitUnknownEntryExactIfMissing(diagnostics, existingIndex, emittedExact, file, null, ev.code);
    return;
  }
  if (ev.status !== "present") return;
  const keys = Object.keys(ev.value).sort(compareCodePoint);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    const entry = Object.hasOwn(ev.value, key) ? ev.value[key] : undefined;
    if (entry === undefined) continue;
    if (entry.path.status === "unknown") {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        file,
        key,
        entry.path.code,
      );
    }
    if (entry.hash.status === "unknown") {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        file,
        key,
        entry.hash.code,
      );
    }
  }
}

function propagatePolicyPatchedDepsUnknown(
  diagnostics: Diagnostic[],
  existingIndex: DiagnosticIndex,
  emittedExact: Set<string>,
  file: string,
  fieldKey: string,
  ev: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>,
  isPnpmSubfield: boolean,
): void {
  if (ev.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      file,
      fieldKey,
      ev.code,
      isPnpmSubfield,
    );
    return;
  }
  if (ev.status !== "present") return;
  const keys = Object.keys(ev.value).sort(compareCodePoint);
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    const entry = Object.hasOwn(ev.value, key) ? ev.value[key] : undefined;
    if (entry === undefined) continue;
    if (entry.path.status === "unknown") {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        file,
        key,
        entry.path.code,
      );
    }
    if (entry.hash.status === "unknown") {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        file,
        key,
        entry.hash.code,
      );
    }
  }
}

function propagatePolicySideUnknown(
  diagnostics: Diagnostic[],
  existingIndex: DiagnosticIndex,
  emittedExact: Set<string>,
  policy: PolicyDelta,
  side: "base" | "head",
): void {
  if (policy.format === "npmrc") {
    const snap = policy[side];
    if (snap.ignoreScripts.status === "unknown") {
      emitUnknownNpmrcFieldIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        policy.file,
        "ignore-scripts",
        snap.ignoreScripts.code,
      );
    }
    if (snap.defaultRegistry.status === "unknown") {
      emitUnknownNpmrcFieldIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        policy.file,
        "registry",
        snap.defaultRegistry.code,
      );
    }
    if (snap.scopedRegistries.status === "unknown") {
      emitUnknownNpmrcFieldIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        policy.file,
        "scopedRegistries",
        snap.scopedRegistries.code,
      );
    }
    return;
  }

  if (policy.format === "pnpm-workspace") {
    const snap = policy[side];
    const fields: readonly (readonly [string, Evidence<unknown>])[] = [
      ["allowBuilds", snap.allowBuilds],
      ["onlyBuiltDependencies", snap.onlyBuiltDependencies],
      ["ignoredBuiltDependencies", snap.ignoredBuiltDependencies],
      ["dangerouslyAllowAllBuilds", snap.dangerouslyAllowAllBuilds],
      ["trustPolicy", snap.trustPolicy],
      ["trustPolicyExclude", snap.trustPolicyExclude],
      ["minimumReleaseAge", snap.minimumReleaseAge],
      ["overrides", snap.overrides],
    ];
    for (let i = 0; i < fields.length; i += 1) {
      const [key, ev] = fields[i]!;
      if (ev.status === "unknown") {
        emitUnknownPolicyFieldIfMissing(
          diagnostics,
          existingIndex,
          emittedExact,
          policy.file,
          key,
          ev.code,
        );
      }
    }
    propagatePolicyPatchedDepsUnknown(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "patchedDependencies",
      snap.patchedDependencies,
      false,
    );
    return;
  }

  const snap = policy[side];
  if (snap.allowScripts.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "allowScripts",
      snap.allowScripts.code,
    );
  }
  if (snap.overrides.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "overrides",
      snap.overrides.code,
    );
  }
  if (snap.pnpmOnlyBuiltDependencies.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "pnpm.onlyBuiltDependencies",
      snap.pnpmOnlyBuiltDependencies.code,
      true,
    );
  }
  if (snap.pnpmNeverBuiltDependencies.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "pnpm.neverBuiltDependencies",
      snap.pnpmNeverBuiltDependencies.code,
      true,
    );
  }
  if (snap.pnpmOverrides.status === "unknown") {
    emitUnknownPolicyFieldIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      policy.file,
      "pnpm.overrides",
      snap.pnpmOverrides.code,
      true,
    );
  }
  propagatePolicyPatchedDepsUnknown(
    diagnostics,
    existingIndex,
    emittedExact,
    policy.file,
    "pnpm.patchedDependencies",
    snap.pnpmPatchedDependencies,
    true,
  );
}

function encodeEffectiveBool(ev: Evidence<boolean>): string {
  if (ev.status === "absent") return "false";
  if (ev.status === "present") return ev.value ? "true" : "false";
  return ev.status;
}

const EMPTY_CMDS: readonly string[] = [];

type WorkCounter = { count: number };

function chargeWork(work: WorkCounter, units: number): boolean {
  work.count += units;
  return work.count <= MAX_MATCH_WORK;
}

function extractSortedBinCmds(ev: Evidence<BinMap>): readonly string[] {
  if (ev.status !== "present") return EMPTY_CMDS;
  const rawKeys = Object.keys(ev.value);
  if (rawKeys.length === 0) return EMPTY_CMDS;
  const keys: string[] = [];
  for (let i = 0; i < rawKeys.length; i += 1) {
    const k = rawKeys[i]!;
    if (Object.hasOwn(ev.value, k) && ev.value[k] !== undefined) keys.push(k);
  }
  if (keys.length === 0) return EMPTY_CMDS;
  if (keys.length > 1) keys.sort(compareCodePoint);
  return keys;
}

function encodeEffectiveBin(ev: Evidence<BinMap>, binCmds: readonly string[]): string {
  if (ev.status === "absent") return "none";
  if (ev.status === "present") {
    if (binCmds.length === 0) return "none";
    const flat: string[] = [];
    for (let i = 0; i < binCmds.length; i += 1) {
      const k = binCmds[i]!;
      flat.push(k, ev.value[k]!);
    }
    return `present:${encodeTupleParts(flat)}`;
  }
  return ev.status;
}

function hasEffectiveBin(entry: NormalizedPackageEntry, binCmds: readonly string[]): boolean {
  return (entry.hasBin.status === "present" && entry.hasBin.value === true) || binCmds.length > 0;
}

function encodeEffectiveAlias(entry: NormalizedPackageEntry): string {
  if (entry.explicitName.status === "present" && entry.derivedName.status === "present") {
    return entry.explicitName.value === entry.derivedName.value
      ? "none"
      : `alias:${entry.explicitName.value}`;
  }
  if (entry.explicitName.status === "absent") return "none";
  if (entry.explicitName.status === "present") return `present:${entry.explicitName.value}`;
  return entry.explicitName.status;
}

function encodeLocalPathEvidence(ev: Evidence<LocalPathClassification>): string {
  if (ev.status !== "present") return ev.status;
  if (ev.value.kind === "within_repo") return `within:${ev.value.normalizedPath}`;
  if (ev.value.kind === "unsafe_escape") return `unsafe:${ev.value.reason}`;
  return "unknown";
}

function classifyIntegrity(ev: Evidence<SriSet>): string {
  if (ev.status !== "present") return ev.status;
  if (ev.value.length === 0) return "empty";
  let hasSha512 = false;
  let hasOtherStrong = false;
  let hasSha1 = false;
  for (let i = 0; i < ev.value.length; i += 1) {
    const alg = ev.value[i]!.alg;
    if (alg === "sha512") hasSha512 = true;
    else if (alg === "sha384" || alg === "sha256") hasOtherStrong = true;
    else if (alg === "sha1") hasSha1 = true;
  }
  if (hasSha512) return "has_sha512";
  if (hasOtherStrong) return "other_strong";
  if (hasSha1) return "sha1_only";
  return "empty";
}

function integrityClassRank(cls: string): number {
  if (cls === "has_sha512") return 3;
  if (cls === "other_strong") return 2;
  if (cls === "sha1_only") return 1;
  if (cls === "empty" || cls === "absent") return 0;
  return -1;
}

function encodeExactSriSet(ev: Evidence<SriSet>): string {
  if (ev.status !== "present") return ev.status;
  const sorted = ev.value
    .slice()
    .sort((a, b) => compareCodePoint(a.alg, b.alg) || compareCodePoint(a.digest, b.digest));
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const entry = sorted[i]!;
    const prev = sorted[i - 1];
    if (prev !== undefined && prev.alg === entry.alg && prev.digest === entry.digest) continue;
    parts.push(`${entry.alg}:${entry.digest}`);
  }
  return `present:${encodeTupleParts(parts)}`;
}

function encodeStrongSriKey(ev: Evidence<SriSet>): string {
  if (ev.status !== "present") return ev.status;
  let hasSha512 = false;
  for (let i = 0; i < ev.value.length; i += 1) {
    if (ev.value[i]!.alg === "sha512") {
      hasSha512 = true;
      break;
    }
  }
  if (!hasSha512) {
    return `exact:${encodeExactSriSet(ev)}`;
  }
  const strong = ev.value
    .filter((e) => e.alg === "sha512" || e.alg === "sha384" || e.alg === "sha256")
    .sort((a, b) => compareCodePoint(a.alg, b.alg) || compareCodePoint(a.digest, b.digest));
  const parts: string[] = [];
  for (let i = 0; i < strong.length; i += 1) {
    const cur = strong[i]!;
    const prev = strong[i - 1];
    if (prev !== undefined && prev.alg === cur.alg && prev.digest === cur.digest) continue;
    parts.push(`${cur.alg}:${cur.digest}`);
  }
  return `strong:${encodeTupleParts(parts)}`;
}

function checkSriCompatible(r: PreparedEntry, a: PreparedEntry, work: WorkCounter): boolean {
  if (r.exactSri === a.exactSri) return true;
  if (r.entry.integrity.status !== "present" || a.entry.integrity.status !== "present") {
    return false;
  }
  if (!r.hasSha512 || r.strongSriKey !== a.strongSriKey) return false;
  if (a.sha1Set === null || a.sha1Set.size <= r.sha1Digests.length) return false;
  if (r.sha1Digests.length === 0) return true;
  if (!chargeWork(work, r.sha1Digests.length)) return false;
  for (let i = 0; i < r.sha1Digests.length; i += 1) {
    if (!a.sha1Set.has(r.sha1Digests[i]!)) return false;
  }
  return true;
}

function isNonRegistryTarball(entry: NormalizedPackageEntry): boolean {
  if (entry.sourceKind.status !== "present") return false;
  if (entry.sourceKind.value === "tarball") return true;
  return (
    entry.sourceKind.value === "registry" &&
    entry.resolvedUrl.status === "present" &&
    !entry.resolvedUrl.value.isStandardRegistryTarball
  );
}

type PreparedEntry = {
  readonly entry: NormalizedPackageEntry;
  readonly versionKey: string;
  readonly sourceKind: string;
  readonly urlScheme: string;
  readonly hostPort: string;
  readonly canonicalRepo: string;
  readonly isStandardRegistryTarball: string;
  readonly registryPkgCheck: string;
  readonly pathQuery: string;
  readonly localPath: string;
  readonly integrityClass: string;
  readonly integrityRank: number;
  readonly exactSri: string;
  readonly strongSriKey: string;
  readonly hasSha512: boolean;
  readonly sha1Digests: readonly string[];
  readonly sha1Set: ReadonlySet<string> | null;
  readonly hasInstallScript: string;
  readonly prepare: string;
  readonly binCmds: readonly string[];
  readonly binKey: string;
  readonly hasBin: string;
  readonly inBundle: string;
  readonly patched: string;
  readonly isLink: string;
  readonly gitHosted: string;
  readonly aliasState: string;
  readonly baseSecurityTuple: string;
  readonly exactFullKey: string;
  readonly sameSourceKey: string;
  readonly switchInvariantKey: string;
};

function prepareEntry(entry: NormalizedPackageEntry): PreparedEntry {
  const versionKey =
    entry.version.status === "present" ? `v:${entry.version.value}` : entry.version.status;
  const sourceKind =
    entry.sourceKind.status === "present"
      ? `present:${entry.sourceKind.value}`
      : entry.sourceKind.status;
  const urlScheme =
    entry.resolvedUrl.status === "present"
      ? `present:${entry.resolvedUrl.value.scheme}`
      : entry.resolvedUrl.status;
  const hostPort =
    entry.resolvedUrl.status === "present"
      ? `present:${entry.resolvedUrl.value.hostPort}`
      : entry.resolvedUrl.status;
  const canonicalRepo =
    entry.resolvedUrl.status === "present"
      ? `present:${entry.resolvedUrl.value.gitRepoKey ?? "null"}`
      : entry.resolvedUrl.status;
  const isStandardRegistryTarball =
    entry.resolvedUrl.status === "present"
      ? `present:${String(entry.resolvedUrl.value.isStandardRegistryTarball)}`
      : entry.resolvedUrl.status;
  const registryPkgCheck =
    entry.resolvedUrl.status === "present" && entry.resolvedUrl.value.registryPkg !== null
      ? entry.effectiveName.status === "present" &&
        entry.resolvedUrl.value.registryPkg === entry.effectiveName.value
        ? "match"
        : `mismatch:${entry.resolvedUrl.value.registryPkg}`
      : "none";
  const pathQuery =
    entry.resolvedUrl.status === "present"
      ? `present:${entry.resolvedUrl.value.pathQuery}`
      : entry.resolvedUrl.status;
  const localPath = encodeLocalPathEvidence(entry.localPath);
  const integrityClass = classifyIntegrity(entry.integrity);
  const integrityRank = integrityClassRank(integrityClass);
  const exactSri = encodeExactSriSet(entry.integrity);
  const strongSriKey = encodeStrongSriKey(entry.integrity);
  const hasSha512 = integrityClass === "has_sha512";
  let sha1Set: Set<string> | null = null;
  let sha1Digests: readonly string[] = EMPTY_CMDS;
  if (entry.integrity.status === "present") {
    for (let i = 0; i < entry.integrity.value.length; i += 1) {
      const sri = entry.integrity.value[i]!;
      if (sri.alg === "sha1") {
        if (sha1Set === null) sha1Set = new Set<string>();
        sha1Set.add(sri.digest);
      }
    }
    if (sha1Set !== null && sha1Set.size > 0) {
      sha1Digests = [...sha1Set];
    }
  }
  const hasInstallScript = encodeEffectiveBool(entry.hasInstallScript);
  const prepare = encodeEffectiveBool(entry.prepare);
  const binCmds = extractSortedBinCmds(entry.bin);
  const binKey = encodeEffectiveBin(entry.bin, binCmds);
  const hasBin = encodeEffectiveBool(entry.hasBin);
  const inBundle = encodeEffectiveBool(entry.inBundle);
  const patched = encodeEffectiveBool(entry.patched);
  const isLink = encodeEffectiveBool(entry.isLink);
  const gitHosted = encodeEffectiveBool(entry.gitHosted);
  const aliasState = encodeEffectiveAlias(entry);

  const baseSecurityTuple = encodeTupleParts([
    hasInstallScript,
    prepare,
    sourceKind,
    urlScheme,
    hostPort,
    canonicalRepo,
    isStandardRegistryTarball,
    registryPkgCheck,
    binKey,
    hasBin,
    integrityClass,
    inBundle,
    patched,
    isLink,
    gitHosted,
    localPath,
    aliasState,
  ]);
  const exactFullKey = encodeTupleParts([versionKey, baseSecurityTuple, pathQuery, exactSri]);
  const sameSourceKey = encodeTupleParts([
    sourceKind,
    urlScheme,
    hostPort,
    canonicalRepo,
    isStandardRegistryTarball,
    registryPkgCheck,
    localPath,
    inBundle,
    patched,
    isLink,
    gitHosted,
    aliasState,
  ]);
  const switchInvariantKey = encodeTupleParts([inBundle, patched, isLink, aliasState]);

  return {
    entry,
    versionKey,
    sourceKind,
    urlScheme,
    hostPort,
    canonicalRepo,
    isStandardRegistryTarball,
    registryPkgCheck,
    pathQuery,
    localPath,
    integrityClass,
    integrityRank,
    exactSri,
    strongSriKey,
    hasSha512,
    sha1Digests,
    sha1Set,
    hasInstallScript,
    prepare,
    binCmds,
    binKey,
    hasBin,
    inBundle,
    patched,
    isLink,
    gitHosted,
    aliasState,
    baseSecurityTuple,
    exactFullKey,
    sameSourceKey,
    switchInvariantKey,
  };
}

type Step1Budget = {
  surplusInstall: number;
  surplusPrepare: number;
  surplusTarball: number;
  surplusGit: number;
  surplusDirectory: number;
  surplusBinary: number;
  surplusBin: number;
  readonly surplusBinCmd: Map<string, number>;
  readonly newHosts: ReadonlySet<string>;
  readonly sharedVersions: ReadonlySet<string>;
};

function isIntegrityNonDegraded(r: PreparedEntry, a: PreparedEntry): boolean {
  if (r.integrityRank === -1 || a.integrityRank === -1) {
    return r.integrityClass === a.integrityClass;
  }
  return a.integrityRank >= r.integrityRank;
}

type BinTransitionResult =
  | { readonly ok: true; readonly binFromNone: boolean; readonly addedCmdCount: number }
  | { readonly ok: false };

function computeZeroSurplusCmds(
  binCmds: readonly string[],
  surplusBinCmd: ReadonlyMap<string, number>,
): readonly string[] {
  if (binCmds.length === 0) return EMPTY_CMDS;
  let list: string[] | null = null;
  for (let i = 0; i < binCmds.length; i += 1) {
    const cmd = binCmds[i]!;
    if ((surplusBinCmd.get(cmd) ?? 0) <= 0) {
      if (list === null) list = [];
      list.push(cmd);
    }
  }
  return list ?? EMPTY_CMDS;
}

function checkBinTransition(
  r: PreparedEntry,
  a: PreparedEntry,
  aZeroSurplusCmds: readonly string[],
  budget: Step1Budget,
  work: WorkCounter,
): BinTransitionResult {
  if (r.binKey === a.binKey) {
    return { ok: true, binFromNone: false, addedCmdCount: 0 };
  }
  const rEmpty = r.entry.bin.status === "absent" || (r.entry.bin.status === "present" && r.binCmds.length === 0);
  if (rEmpty && a.entry.bin.status === "present" && a.binCmds.length > 0) {
    if (budget.surplusBin > 0 && aZeroSurplusCmds.length === 0) {
      return { ok: true, binFromNone: true, addedCmdCount: a.binCmds.length };
    }
    return { ok: false };
  }
  if (r.entry.bin.status !== "present" || a.entry.bin.status !== "present") {
    return { ok: false };
  }
  if (a.binCmds.length < r.binCmds.length) return { ok: false };
  if (!chargeWork(work, r.binCmds.length)) return { ok: false };
  const rBin = r.entry.bin.value;
  const aBin = a.entry.bin.value;
  for (let i = 0; i < r.binCmds.length; i += 1) {
    const cmd = r.binCmds[i]!;
    if (!Object.hasOwn(aBin, cmd) || aBin[cmd] !== rBin[cmd]) {
      return { ok: false };
    }
  }
  if (!chargeWork(work, aZeroSurplusCmds.length)) return { ok: false };
  for (let i = 0; i < aZeroSurplusCmds.length; i += 1) {
    if (!Object.hasOwn(rBin, aZeroSurplusCmds[i]!)) {
      return { ok: false };
    }
  }
  return { ok: true, binFromNone: false, addedCmdCount: a.binCmds.length - r.binCmds.length };
}

type FlagCosts = {
  readonly install: 0 | 1;
  readonly prepare: 0 | 1;
  readonly bin: 0 | 1;
  readonly addedCmdCount: number;
};

function evaluateFlagCosts(
  r: PreparedEntry,
  a: PreparedEntry,
  aZeroSurplusCmds: readonly string[],
  budget: Step1Budget,
  work: WorkCounter,
): FlagCosts | null {
  let installCost: 0 | 1 = 0;
  if (r.hasInstallScript !== a.hasInstallScript) {
    if (r.hasInstallScript === "false" && a.hasInstallScript === "true" && budget.surplusInstall > 0) {
      installCost = 1;
    } else {
      return null;
    }
  }

  let prepareCost: 0 | 1 = 0;
  if (r.prepare !== a.prepare) {
    if (r.prepare === "false" && a.prepare === "true" && budget.surplusPrepare > 0) {
      prepareCost = 1;
    } else {
      return null;
    }
  }

  const binRes = checkBinTransition(r, a, aZeroSurplusCmds, budget, work);
  if (!binRes.ok) return null;

  let hasBinAdded = false;
  if (r.hasBin !== a.hasBin) {
    if (r.hasBin === "false" && a.hasBin === "true") {
      hasBinAdded = true;
    } else {
      return null;
    }
  }

  const binCost: 0 | 1 = binRes.binFromNone || hasBinAdded ? 1 : 0;
  if (binCost > budget.surplusBin) return null;

  return {
    install: installCost,
    prepare: prepareCost,
    bin: binCost,
    addedCmdCount: binRes.addedCmdCount,
  };
}

function consumeFlagCosts(
  budget: Step1Budget,
  r: PreparedEntry,
  a: PreparedEntry,
  costs: FlagCosts,
): void {
  budget.surplusInstall -= costs.install;
  budget.surplusPrepare -= costs.prepare;
  budget.surplusBin -= costs.bin;
  if (costs.addedCmdCount > 0) {
    const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
    for (let i = 0; i < a.binCmds.length; i += 1) {
      const cmd = a.binCmds[i]!;
      if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
      budget.surplusBinCmd.set(cmd, (budget.surplusBinCmd.get(cmd) ?? 0) - 1);
    }
  }
}

function isVersionPairingAllowed(
  r: PreparedEntry,
  a: PreparedEntry,
  sharedVersions: ReadonlySet<string>,
): boolean {
  if (r.versionKey === a.versionKey) return true;
  return !sharedVersions.has(r.versionKey) && !sharedVersions.has(a.versionKey);
}

type SourceSwitchKind = "none" | "ld010" | "tarball" | "git" | "directory" | "binary";

function classifySourceSwitch(
  r: PreparedEntry,
  a: PreparedEntry,
  budget: Step1Budget,
): SourceSwitchKind {
  if (!isVersionPairingAllowed(r, a, budget.sharedVersions)) return "none";
  if (r.switchInvariantKey !== a.switchInvariantKey) return "none";

  // LD010: new npm HTTPS standard registry host with matching package name & non-degraded integrity
  if (
    r.sourceKind === "present:registry" &&
    a.sourceKind === "present:registry" &&
    a.entry.resolvedUrl.status === "present" &&
    a.entry.resolvedUrl.value.scheme === "https" &&
    a.entry.resolvedUrl.value.isStandardRegistryTarball &&
    a.registryPkgCheck === "match" &&
    r.hostPort !== a.hostPort &&
    budget.newHosts.has(a.entry.resolvedUrl.value.hostPort) &&
    r.canonicalRepo === a.canonicalRepo &&
    r.localPath === a.localPath &&
    r.gitHosted === a.gitHosted &&
    isIntegrityNonDegraded(r, a)
  ) {
    return "ld010";
  }

  // LD011 / LD019(c): registry -> HTTPS non-registry tarball with non-downgraded strong integrity
  if (
    r.sourceKind === "present:registry" &&
    (a.sourceKind === "present:tarball" ||
      (a.sourceKind === "present:registry" &&
        r.isStandardRegistryTarball === "present:true" &&
        a.isStandardRegistryTarball === "present:false")) &&
    a.entry.resolvedUrl.status === "present" &&
    a.entry.resolvedUrl.value.scheme === "https" &&
    r.localPath === a.localPath &&
    budget.surplusTarball > 0 &&
    isIntegrityNonDegraded(r, a)
  ) {
    return "tarball";
  }

  // LD012: registry -> git (absent integrity allowed; present integrity must not downgrade)
  if (
    r.sourceKind === "present:registry" &&
    a.sourceKind === "present:git" &&
    budget.surplusGit > 0 &&
    (a.entry.integrity.status === "absent" || isIntegrityNonDegraded(r, a))
  ) {
    return "git";
  }

  // LD023: external -> within_repo directory (absent integrity allowed; present integrity must not downgrade)
  if (
    (r.sourceKind === "present:registry" ||
      r.sourceKind === "present:tarball" ||
      r.sourceKind === "present:git") &&
    a.sourceKind === "present:directory" &&
    a.entry.localPath.status === "present" &&
    a.entry.localPath.value.kind === "within_repo" &&
    budget.surplusDirectory > 0 &&
    (a.entry.integrity.status === "absent" || isIntegrityNonDegraded(r, a))
  ) {
    return "directory";
  }

  // LD032: non-binary -> binary (integrity must not downgrade)
  if (
    r.sourceKind !== "present:binary" &&
    a.sourceKind === "present:binary" &&
    budget.surplusBinary > 0 &&
    isIntegrityNonDegraded(r, a)
  ) {
    return "binary";
  }

  return "none";
}

type EdgeMeta = {
  readonly costs: FlagCosts;
  readonly switchKind: SourceSwitchKind;
  readonly scalarCost: number;
};

function evaluateSameSourceEdge(
  r: PreparedEntry,
  a: PreparedEntry,
  aZeroSurplusCmds: readonly string[],
  budget: Step1Budget,
  work: WorkCounter,
): EdgeMeta | null {
  if (!isVersionPairingAllowed(r, a, budget.sharedVersions)) return null;
  if (r.sameSourceKey !== a.sameSourceKey) return null;
  if (r.versionKey === a.versionKey) {
    if (r.pathQuery !== a.pathQuery) return null;
    if (!checkSriCompatible(r, a, work)) return null;
  } else if (!isIntegrityNonDegraded(r, a)) {
    return null;
  }
  const costs = evaluateFlagCosts(r, a, aZeroSurplusCmds, budget, work);
  if (costs === null) return null;
  const scalarCost = (costs.install + costs.prepare + costs.bin + costs.addedCmdCount) * 2;
  return { costs, switchKind: "none", scalarCost };
}

function evaluateSourceSwitchEdge(
  r: PreparedEntry,
  a: PreparedEntry,
  aZeroSurplusCmds: readonly string[],
  budget: Step1Budget,
  work: WorkCounter,
): EdgeMeta | null {
  const switchKind = classifySourceSwitch(r, a, budget);
  if (switchKind === "none") return null;
  const costs = evaluateFlagCosts(r, a, aZeroSurplusCmds, budget, work);
  if (costs === null) return null;
  const switchBudgetCost = switchKind === "ld010" ? 0 : 1;
  const scalarCost =
    (costs.install + costs.prepare + costs.bin + costs.addedCmdCount + switchBudgetCost) * 2 + 1;
  return { costs, switchKind, scalarCost };
}

function evaluateResidualEdge(
  r: PreparedEntry,
  a: PreparedEntry,
  aZeroSurplusCmds: readonly string[],
  budget: Step1Budget,
  work: WorkCounter,
): EdgeMeta | null {
  return (
    evaluateSameSourceEdge(r, a, aZeroSurplusCmds, budget, work) ??
    evaluateSourceSwitchEdge(r, a, aZeroSurplusCmds, budget, work)
  );
}

function consumeEdgeBudget(
  budget: Step1Budget,
  r: PreparedEntry,
  a: PreparedEntry,
  meta: EdgeMeta,
): void {
  consumeFlagCosts(budget, r, a, meta.costs);
  if (meta.switchKind === "tarball") budget.surplusTarball -= 1;
  else if (meta.switchKind === "git") budget.surplusGit -= 1;
  else if (meta.switchKind === "directory") budget.surplusDirectory -= 1;
  else if (meta.switchKind === "binary") budget.surplusBinary -= 1;
}

function pushToBucket(map: Map<string, number[]>, key: string, idx: number): void {
  const list = map.get(key);
  if (list === undefined) map.set(key, [idx]);
  else list.push(idx);
}

function takeFirstAvailableIndex(list: number[] | undefined, used: boolean[]): number {
  if (list === undefined) return -1;
  while (list.length > 0) {
    const idx = list.pop()!;
    if (used[idx] !== true) return idx;
  }
  return -1;
}

function countBinCommands(entries: readonly PreparedEntry[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (let i = 0; i < entries.length; i += 1) {
    const binCmds = entries[i]!.binCmds;
    for (let k = 0; k < binCmds.length; k += 1) {
      const cmd = binCmds[k]!;
      counts.set(cmd, (counts.get(cmd) ?? 0) + 1);
    }
  }
  return counts;
}

type TypeNode = {
  readonly entry: PreparedEntry;
  readonly count: number;
};

type RemTypeNode = {
  readonly entry: PreparedEntry;
  readonly baseCap: number;
};

function collapseByExactKey(entries: readonly PreparedEntry[]): TypeNode[] {
  const map = new Map<string, { entry: PreparedEntry; count: number }>();
  for (let i = 0; i < entries.length; i += 1) {
    const p = entries[i]!;
    const existing = map.get(p.exactFullKey);
    if (existing === undefined) {
      map.set(p.exactFullKey, { entry: p, count: 1 });
    } else {
      existing.count += 1;
    }
  }
  const keys = [...map.keys()].sort(compareCodePoint);
  const out: TypeNode[] = [];
  for (let i = 0; i < keys.length; i += 1) {
    out.push(map.get(keys[i]!)!);
  }
  return out;
}

function collapseRemTypesWithResidual(
  allRemPrep: readonly PreparedEntry[],
  remRes: readonly PreparedEntry[],
): RemTypeNode[] {
  const resCounts = new Map<string, number>();
  for (let i = 0; i < remRes.length; i += 1) {
    const key = remRes[i]!.exactFullKey;
    resCounts.set(key, (resCounts.get(key) ?? 0) + 1);
  }
  const map = new Map<string, PreparedEntry>();
  for (let i = 0; i < allRemPrep.length; i += 1) {
    const p = allRemPrep[i]!;
    if (!map.has(p.exactFullKey)) map.set(p.exactFullKey, p);
  }
  const keys = [...map.keys()].sort(compareCodePoint);
  const out: RemTypeNode[] = [];
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!;
    out.push({ entry: map.get(key)!, baseCap: resCounts.get(key) ?? 0 });
  }
  return out;
}

type AssignedFlow = {
  readonly r: PreparedEntry;
  readonly a: PreparedEntry;
  readonly meta: EdgeMeta;
  readonly flow: number;
};

type ResidualEdge = {
  readonly rIdx: number;
  readonly aIdx: number;
  readonly meta: EdgeMeta;
};

type FlowEdge = {
  readonly to: number;
  readonly rev: number;
  cap: number;
  readonly cost: number;
  readonly origEdge: ResidualEdge | null;
};

class MinHeap {
  private readonly nodes: number[] = [];
  private readonly dists: number[] = [];

  get size(): number {
    return this.nodes.length;
  }

  push(node: number, dist: number): void {
    let idx = this.nodes.length;
    this.nodes.push(node);
    this.dists.push(dist);
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.dists[parent]! <= this.dists[idx]!) break;
      const tmpN = this.nodes[parent]!;
      const tmpD = this.dists[parent]!;
      this.nodes[parent] = this.nodes[idx]!;
      this.dists[parent] = this.dists[idx]!;
      this.nodes[idx] = tmpN;
      this.dists[idx] = tmpD;
      idx = parent;
    }
  }

  pop(): { readonly node: number; readonly dist: number } {
    const node = this.nodes[0]!;
    const dist = this.dists[0]!;
    const lastN = this.nodes.pop()!;
    const lastD = this.dists.pop()!;
    if (this.nodes.length > 0) {
      this.nodes[0] = lastN;
      this.dists[0] = lastD;
      let idx = 0;
      const len = this.nodes.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && this.dists[left]! < this.dists[smallest]!) smallest = left;
        if (right < len && this.dists[right]! < this.dists[smallest]!) smallest = right;
        if (smallest === idx) break;
        const tmpN = this.nodes[idx]!;
        const tmpD = this.dists[idx]!;
        this.nodes[idx] = this.nodes[smallest]!;
        this.dists[idx] = this.dists[smallest]!;
        this.nodes[smallest] = tmpN;
        this.dists[smallest] = tmpD;
        idx = smallest;
      }
    }
    return { node, dist };
  }
}

function addFlowEdge(
  adj: FlowEdge[][],
  from: number,
  to: number,
  cap: number,
  cost: number,
  origEdge: ResidualEdge | null,
): void {
  const fwd: FlowEdge = { to, rev: adj[to]!.length, cap, cost, origEdge };
  const rev: FlowEdge = { to: from, rev: adj[from]!.length, cap: 0, cost: -cost, origEdge: null };
  adj[from]!.push(fwd);
  adj[to]!.push(rev);
}

type DimWeights = {
  install: number;
  prepare: number;
  bin: number;
  tarball: number;
  git: number;
  directory: number;
  binary: number;
  readonly cmdExtra: Map<string, number>;
};

function createInitialWeights(): DimWeights {
  return {
    install: 2,
    prepare: 2,
    bin: 2,
    tarball: 2,
    git: 2,
    directory: 2,
    binary: 2,
    cmdExtra: new Map<string, number>(),
  };
}

function computeWeightedEdgeCost(
  r: PreparedEntry,
  a: PreparedEntry,
  meta: EdgeMeta,
  weights: DimWeights,
  work: WorkCounter,
): number {
  let cost =
    meta.costs.install * weights.install +
    meta.costs.prepare * weights.prepare +
    meta.costs.bin * weights.bin +
    meta.costs.addedCmdCount * 2;
  if (meta.switchKind === "tarball") cost += weights.tarball;
  else if (meta.switchKind === "git") cost += weights.git;
  else if (meta.switchKind === "directory") cost += weights.directory;
  else if (meta.switchKind === "binary") cost += weights.binary;
  if (meta.switchKind !== "none") cost += 1;

  if (meta.costs.addedCmdCount > 0 && weights.cmdExtra.size > 0 && a.entry.bin.status === "present") {
    const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
    const aBin = a.entry.bin.value;
    if (a.binCmds.length <= weights.cmdExtra.size) {
      if (!chargeWork(work, a.binCmds.length)) return -1;
      for (let i = 0; i < a.binCmds.length; i += 1) {
        const cmd = a.binCmds[i]!;
        if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
        cost += weights.cmdExtra.get(cmd) ?? 0;
      }
    } else {
      if (!chargeWork(work, weights.cmdExtra.size)) return -1;
      for (const [cmd, extra] of weights.cmdExtra) {
        if (Object.hasOwn(aBin, cmd) && aBin[cmd] !== undefined) {
          if (rBin === null || r.binCmds.length === 0 || !Object.hasOwn(rBin, cmd)) {
            cost += extra;
          }
        }
      }
    }
  }
  return cost;
}

type BudgetInspection = {
  readonly ok: boolean;
  readonly workExceeded: boolean;
  readonly install: number;
  readonly prepare: number;
  readonly bin: number;
  readonly tarball: number;
  readonly git: number;
  readonly directory: number;
  readonly binary: number;
  readonly cmds: readonly (readonly [string, number])[];
};

function inspectAssignedBudget(
  assigned: readonly AssignedFlow[],
  budget: Step1Budget,
  work: WorkCounter,
): BudgetInspection {
  let usedInstall = 0;
  let usedPrepare = 0;
  let usedBin = 0;
  let usedTarball = 0;
  let usedGit = 0;
  let usedDirectory = 0;
  let usedBinary = 0;
  const usedCmd = new Map<string, number>();

  for (let i = 0; i < assigned.length; i += 1) {
    const { r, a, meta, flow } = assigned[i]!;
    if (flow <= 0) continue;
    usedInstall += meta.costs.install * flow;
    usedPrepare += meta.costs.prepare * flow;
    usedBin += meta.costs.bin * flow;
    if (meta.switchKind === "tarball") usedTarball += flow;
    else if (meta.switchKind === "git") usedGit += flow;
    else if (meta.switchKind === "directory") usedDirectory += flow;
    else if (meta.switchKind === "binary") usedBinary += flow;

    if (meta.costs.addedCmdCount > 0) {
      if (!chargeWork(work, a.binCmds.length)) {
        return {
          ok: false,
          workExceeded: true,
          install: 0,
          prepare: 0,
          bin: 0,
          tarball: 0,
          git: 0,
          directory: 0,
          binary: 0,
          cmds: [],
        };
      }
      const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
      for (let c = 0; c < a.binCmds.length; c += 1) {
        const cmd = a.binCmds[c]!;
        if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
        usedCmd.set(cmd, (usedCmd.get(cmd) ?? 0) + flow);
      }
    }
  }

  const install = Math.max(0, usedInstall - budget.surplusInstall);
  const prepare = Math.max(0, usedPrepare - budget.surplusPrepare);
  const bin = Math.max(0, usedBin - budget.surplusBin);
  const tarball = Math.max(0, usedTarball - budget.surplusTarball);
  const git = Math.max(0, usedGit - budget.surplusGit);
  const directory = Math.max(0, usedDirectory - budget.surplusDirectory);
  const binary = Math.max(0, usedBinary - budget.surplusBinary);
  const cmds: (readonly [string, number])[] = [];
  for (const [cmd, used] of usedCmd) {
    const excess = used - (budget.surplusBinCmd.get(cmd) ?? 0);
    if (excess > 0) cmds.push([cmd, excess]);
  }
  const ok =
    install === 0 &&
    prepare === 0 &&
    bin === 0 &&
    tarball === 0 &&
    git === 0 &&
    directory === 0 &&
    binary === 0 &&
    cmds.length === 0;
  return { ok, workExceeded: false, install, prepare, bin, tarball, git, directory, binary, cmds };
}

function bumpWeight(current: number, excess: number, step: number): number {
  return Math.min(MAX_PENALTY_WEIGHT, current + excess * step);
}

function applyWeightPenalties(
  weights: DimWeights,
  violations: BudgetInspection,
  iter: number,
  maxBaseEdgeCost: number,
): void {
  const step = Math.max(4, Math.ceil(maxBaseEdgeCost / 2)) * (1 << Math.min(iter, 4));
  if (violations.install > 0) weights.install = bumpWeight(weights.install, violations.install, step);
  if (violations.prepare > 0) weights.prepare = bumpWeight(weights.prepare, violations.prepare, step);
  if (violations.bin > 0) weights.bin = bumpWeight(weights.bin, violations.bin, step);
  if (violations.tarball > 0) weights.tarball = bumpWeight(weights.tarball, violations.tarball, step);
  if (violations.git > 0) weights.git = bumpWeight(weights.git, violations.git, step);
  if (violations.directory > 0) {
    weights.directory = bumpWeight(weights.directory, violations.directory, step);
  }
  if (violations.binary > 0) weights.binary = bumpWeight(weights.binary, violations.binary, step);
  for (let i = 0; i < violations.cmds.length; i += 1) {
    const [cmd, excess] = violations.cmds[i]!;
    weights.cmdExtra.set(cmd, bumpWeight(weights.cmdExtra.get(cmd) ?? 0, excess, step));
  }
}

function cloneBudget(budget: Step1Budget): Step1Budget {
  return {
    surplusInstall: budget.surplusInstall,
    surplusPrepare: budget.surplusPrepare,
    surplusTarball: budget.surplusTarball,
    surplusGit: budget.surplusGit,
    surplusDirectory: budget.surplusDirectory,
    surplusBinary: budget.surplusBinary,
    surplusBin: budget.surplusBin,
    surplusBinCmd: new Map(budget.surplusBinCmd),
    newHosts: budget.newHosts,
    sharedVersions: budget.sharedVersions,
  };
}

function subtractFlowsFromBudget(
  budget: Step1Budget,
  flows: readonly AssignedFlow[],
  work: WorkCounter,
): Step1Budget | null {
  if (!chargeWork(work, budget.surplusBinCmd.size + flows.length)) return null;
  const remBudget = cloneBudget(budget);
  for (let i = 0; i < flows.length; i += 1) {
    const { r, a, meta, flow } = flows[i]!;
    if (flow <= 0) continue;
    remBudget.surplusInstall -= meta.costs.install * flow;
    remBudget.surplusPrepare -= meta.costs.prepare * flow;
    remBudget.surplusBin -= meta.costs.bin * flow;
    if (meta.switchKind === "tarball") remBudget.surplusTarball -= flow;
    else if (meta.switchKind === "git") remBudget.surplusGit -= flow;
    else if (meta.switchKind === "directory") remBudget.surplusDirectory -= flow;
    else if (meta.switchKind === "binary") remBudget.surplusBinary -= flow;

    if (
      remBudget.surplusInstall < 0 ||
      remBudget.surplusPrepare < 0 ||
      remBudget.surplusBin < 0 ||
      remBudget.surplusTarball < 0 ||
      remBudget.surplusGit < 0 ||
      remBudget.surplusDirectory < 0 ||
      remBudget.surplusBinary < 0
    ) {
      return null;
    }

    if (meta.costs.addedCmdCount > 0) {
      const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
      for (let c = 0; c < a.binCmds.length; c += 1) {
        if (!chargeWork(work, 1)) return null;
        const cmd = a.binCmds[c]!;
        if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
        const next = (remBudget.surplusBinCmd.get(cmd) ?? 0) - flow;
        if (next < 0) return null;
        remBudget.surplusBinCmd.set(cmd, next);
      }
    }
  }
  return remBudget;
}

function maxFlowForEdge(
  r: PreparedEntry,
  a: PreparedEntry,
  meta: EdgeMeta,
  availCap: number,
  remBudget: Step1Budget,
  work: WorkCounter,
): number {
  let limit = availCap;
  if (limit <= 0) return 0;
  if (meta.costs.install === 1 && remBudget.surplusInstall < limit) {
    limit = remBudget.surplusInstall;
  }
  if (meta.costs.prepare === 1 && remBudget.surplusPrepare < limit) {
    limit = remBudget.surplusPrepare;
  }
  if (meta.costs.bin === 1 && remBudget.surplusBin < limit) {
    limit = remBudget.surplusBin;
  }
  if (meta.switchKind === "tarball" && remBudget.surplusTarball < limit) {
    limit = remBudget.surplusTarball;
  } else if (meta.switchKind === "git" && remBudget.surplusGit < limit) {
    limit = remBudget.surplusGit;
  } else if (meta.switchKind === "directory" && remBudget.surplusDirectory < limit) {
    limit = remBudget.surplusDirectory;
  } else if (meta.switchKind === "binary" && remBudget.surplusBinary < limit) {
    limit = remBudget.surplusBinary;
  }
  if (limit <= 0) return 0;

  if (meta.costs.addedCmdCount > 0) {
    const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
    for (let c = 0; c < a.binCmds.length; c += 1) {
      if (!chargeWork(work, 1)) return -1;
      const cmd = a.binCmds[c]!;
      if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
      const avail = remBudget.surplusBinCmd.get(cmd) ?? 0;
      if (avail < limit) limit = avail;
      if (limit <= 0) return 0;
    }
  }
  return limit;
}

function solveResidualExactDfs(
  remTypes: readonly RemTypeNode[],
  addTypes: readonly TypeNode[],
  addInEdges: readonly (readonly ResidualEdge[])[],
  activeAddIndices: readonly number[],
  initialRemCap: readonly number[],
  initialAddCap: readonly number[],
  initialClones: number,
  budget: Step1Budget,
  work: WorkCounter,
): boolean {
  if (!chargeWork(work, budget.surplusBinCmd.size + initialRemCap.length + activeAddIndices.length)) {
    return false;
  }
  const remCap = initialRemCap.slice();
  const addCap = initialAddCap.slice();
  const remBudget = cloneBudget(budget);
  let clonesLeft = initialClones;
  let remainingAddUnits = 0;
  for (let idx = 0; idx < activeAddIndices.length; idx += 1) {
    remainingAddUnits += addCap[activeAddIndices[idx]!]!;
  }

  const dfs = (): boolean => {
    if (remainingAddUnits === 0) return clonesLeft === 0;
    if (work.count > MAX_MATCH_WORK) return false;

    let bestA = -1;
    let bestDeg = Infinity;
    let bestNeed = Infinity;

    for (let idx = 0; idx < activeAddIndices.length; idx += 1) {
      const j = activeAddIndices[idx]!;
      const need = addCap[j]!;
      if (need <= 0) continue;
      if (!chargeWork(work, 1)) return false;

      const edges = addInEdges[j]!;
      const a = addTypes[j]!.entry;
      let feasibleCount = 0;
      let totalSupply = 0;
      let allInstall = true;
      let allPrepare = true;
      let allBin = true;
      let allTarball = true;
      let allGit = true;
      let allDirectory = true;
      let allBinary = true;

      for (let e = 0; e < edges.length; e += 1) {
        if (!chargeWork(work, 1)) return false;
        const edge = edges[e]!;
        const availCap = remCap[edge.rIdx]! + clonesLeft;
        if (availCap <= 0) continue;
        const fit = maxFlowForEdge(
          remTypes[edge.rIdx]!.entry,
          a,
          edge.meta,
          availCap,
          remBudget,
          work,
        );
        if (fit < 0) return false;
        if (fit === 0) continue;
        feasibleCount += 1;
        totalSupply += fit;
        allInstall = allInstall && edge.meta.costs.install === 1;
        allPrepare = allPrepare && edge.meta.costs.prepare === 1;
        allBin = allBin && edge.meta.costs.bin === 1;
        allTarball = allTarball && edge.meta.switchKind === "tarball";
        allGit = allGit && edge.meta.switchKind === "git";
        allDirectory = allDirectory && edge.meta.switchKind === "directory";
        allBinary = allBinary && edge.meta.switchKind === "binary";
      }

      if (feasibleCount === 0 || totalSupply < need) return false;
      if (
        (allInstall && remBudget.surplusInstall < need) ||
        (allPrepare && remBudget.surplusPrepare < need) ||
        (allBin && remBudget.surplusBin < need) ||
        (allTarball && remBudget.surplusTarball < need) ||
        (allGit && remBudget.surplusGit < need) ||
        (allDirectory && remBudget.surplusDirectory < need) ||
        (allBinary && remBudget.surplusBinary < need)
      ) {
        return false;
      }

      if (feasibleCount < bestDeg || (feasibleCount === bestDeg && need < bestNeed)) {
        bestDeg = feasibleCount;
        bestNeed = need;
        bestA = j;
      }
    }

    if (bestA === -1) return false;

    const a = addTypes[bestA]!.entry;
    const allEdges = addInEdges[bestA]!;
    const candEdges: ResidualEdge[] = [];
    for (let e = 0; e < allEdges.length; e += 1) {
      if (!chargeWork(work, 1)) return false;
      const edge = allEdges[e]!;
      const availCap = remCap[edge.rIdx]! + clonesLeft;
      if (availCap <= 0) continue;
      const fit = maxFlowForEdge(
        remTypes[edge.rIdx]!.entry,
        a,
        edge.meta,
        availCap,
        remBudget,
        work,
      );
      if (fit < 0) return false;
      if (fit > 0) candEdges.push(edge);
    }

    const assignType = (edgeIdx: number, needForType: number): boolean => {
      if (work.count > MAX_MATCH_WORK) return false;
      if (needForType === 0) return dfs();
      if (edgeIdx >= candEdges.length) return false;

      const edge = candEdges[edgeIdx]!;
      const r = remTypes[edge.rIdx]!.entry;
      const availCap = remCap[edge.rIdx]! + clonesLeft;
      const maxFit = maxFlowForEdge(r, a, edge.meta, availCap, remBudget, work);
      if (maxFit < 0) return false;
      const maxTake = Math.min(needForType, maxFit);

      let suffixCap = 0;
      for (let s = edgeIdx + 1; s < candEdges.length && suffixCap < needForType; s += 1) {
        if (!chargeWork(work, 1)) return false;
        const sEdge = candEdges[s]!;
        const sFit = maxFlowForEdge(
          remTypes[sEdge.rIdx]!.entry,
          a,
          sEdge.meta,
          remCap[sEdge.rIdx]! + clonesLeft,
          remBudget,
          work,
        );
        if (sFit < 0) return false;
        suffixCap += sFit;
      }

      const minK = Math.max(0, needForType - suffixCap);
      if (minK > maxTake) return false;

      for (let k = maxTake; k >= minK; k -= 1) {
        if (!chargeWork(work, 1)) return false;
        if (k === 0) {
          if (assignType(edgeIdx + 1, needForType)) return true;
          if (work.count > MAX_MATCH_WORK) return false;
          continue;
        }

        const primaryUsed = Math.min(k, remCap[edge.rIdx]!);
        const clonesUsed = k - primaryUsed;
        remCap[edge.rIdx] = remCap[edge.rIdx]! - primaryUsed;
        clonesLeft -= clonesUsed;
        addCap[bestA] = addCap[bestA]! - k;
        remainingAddUnits -= k;
        remBudget.surplusInstall -= edge.meta.costs.install * k;
        remBudget.surplusPrepare -= edge.meta.costs.prepare * k;
        remBudget.surplusBin -= edge.meta.costs.bin * k;
        if (edge.meta.switchKind === "tarball") remBudget.surplusTarball -= k;
        else if (edge.meta.switchKind === "git") remBudget.surplusGit -= k;
        else if (edge.meta.switchKind === "directory") remBudget.surplusDirectory -= k;
        else if (edge.meta.switchKind === "binary") remBudget.surplusBinary -= k;

        const decCmds: string[] = [];
        let overflowed = false;
        if (edge.meta.costs.addedCmdCount > 0) {
          const rBin = r.entry.bin.status === "present" ? r.entry.bin.value : null;
          for (let c = 0; c < a.binCmds.length; c += 1) {
            if (!chargeWork(work, 1)) {
              overflowed = true;
              break;
            }
            const cmd = a.binCmds[c]!;
            if (rBin !== null && r.binCmds.length > 0 && Object.hasOwn(rBin, cmd)) continue;
            remBudget.surplusBinCmd.set(cmd, (remBudget.surplusBinCmd.get(cmd) ?? 0) - k);
            decCmds.push(cmd);
          }
        }

        const ok = !overflowed && assignType(edgeIdx + 1, needForType - k);

        for (let c = 0; c < decCmds.length; c += 1) {
          work.count += 1;
          const cmd = decCmds[c]!;
          remBudget.surplusBinCmd.set(cmd, (remBudget.surplusBinCmd.get(cmd) ?? 0) + k);
        }
        if (edge.meta.switchKind === "tarball") remBudget.surplusTarball += k;
        else if (edge.meta.switchKind === "git") remBudget.surplusGit += k;
        else if (edge.meta.switchKind === "directory") remBudget.surplusDirectory += k;
        else if (edge.meta.switchKind === "binary") remBudget.surplusBinary += k;
        remBudget.surplusBin += edge.meta.costs.bin * k;
        remBudget.surplusPrepare += edge.meta.costs.prepare * k;
        remBudget.surplusInstall += edge.meta.costs.install * k;
        remainingAddUnits += k;
        addCap[bestA] = addCap[bestA]! + k;
        clonesLeft += clonesUsed;
        remCap[edge.rIdx] = remCap[edge.rIdx]! + primaryUsed;

        if (ok) return true;
        if (overflowed || work.count > MAX_MATCH_WORK) return false;
      }

      return false;
    };

    return assignType(0, bestNeed);
  };

  return dfs();
}

function candidateSwitchSourceKinds(a: PreparedEntry, budget: Step1Budget): readonly string[] {
  const list: string[] = [];
  if (a.sourceKind === "present:registry") {
    if (a.entry.resolvedUrl.status !== "present" || a.entry.resolvedUrl.value.scheme !== "https") {
      return list;
    }
    const isLd010 =
      a.entry.resolvedUrl.value.isStandardRegistryTarball &&
      a.registryPkgCheck === "match" &&
      budget.newHosts.has(a.entry.resolvedUrl.value.hostPort);
    const isLd019c = !a.entry.resolvedUrl.value.isStandardRegistryTarball && budget.surplusTarball > 0;
    if (isLd010 || isLd019c) list.push("present:registry");
  } else if (a.sourceKind === "present:tarball") {
    if (
      budget.surplusTarball > 0 &&
      a.entry.resolvedUrl.status === "present" &&
      a.entry.resolvedUrl.value.scheme === "https"
    ) {
      list.push("present:registry");
    }
  } else if (a.sourceKind === "present:git") {
    if (budget.surplusGit > 0) list.push("present:registry");
  } else if (a.sourceKind === "present:directory") {
    if (
      budget.surplusDirectory > 0 &&
      a.entry.localPath.status === "present" &&
      a.entry.localPath.value.kind === "within_repo"
    ) {
      list.push("present:registry", "present:tarball", "present:git");
    }
  } else if (a.sourceKind === "present:binary") {
    if (budget.surplusBinary > 0) {
      list.push(
        "present:registry",
        "present:tarball",
        "present:git",
        "present:directory",
        "unsupported",
        "absent",
      );
    }
  }
  return list;
}

function runMinCostMaxFlow(
  adj: FlowEdge[][],
  source: number,
  sink: number,
  requiredFlow: number,
  work: WorkCounter,
): boolean {
  const totalNodes = adj.length;
  const potentials = new Float64Array(totalNodes);
  const dist = new Float64Array(totalNodes);
  const parentNode = new Int32Array(totalNodes);
  const parentEdge = new Int32Array(totalNodes);
  let pushedFlow = 0;

  while (pushedFlow < requiredFlow) {
    dist.fill(Infinity);
    parentNode.fill(-1);
    parentEdge.fill(-1);
    dist[source] = 0;

    const heap = new MinHeap();
    heap.push(source, 0);

    while (heap.size > 0) {
      const cur = heap.pop();
      if (!chargeWork(work, 1)) return false;
      if (cur.dist !== dist[cur.node]!) continue;
      const edges = adj[cur.node]!;
      for (let e = 0; e < edges.length; e += 1) {
        const edge = edges[e]!;
        if (edge.cap <= 0) continue;
        const nextDist = cur.dist + edge.cost + potentials[cur.node]! - potentials[edge.to]!;
        if (nextDist < dist[edge.to]!) {
          dist[edge.to] = nextDist;
          parentNode[edge.to] = cur.node;
          parentEdge[edge.to] = e;
          heap.push(edge.to, nextDist);
        }
      }
    }

    if (!Number.isFinite(dist[sink]!)) return false;
    for (let v = 0; v < totalNodes; v += 1) {
      if (Number.isFinite(dist[v]!)) potentials[v] = potentials[v]! + dist[v]!;
    }

    let aug = requiredFlow - pushedFlow;
    for (let v = sink; v !== source; v = parentNode[v]!) {
      const edge = adj[parentNode[v]!]![parentEdge[v]!]!;
      if (edge.cap < aug) aug = edge.cap;
    }
    for (let v = sink; v !== source; v = parentNode[v]!) {
      const u = parentNode[v]!;
      const eIdx = parentEdge[v]!;
      const edge = adj[u]![eIdx]!;
      edge.cap -= aug;
      adj[v]![edge.rev]!.cap += aug;
    }
    pushedFlow += aug;
  }

  return true;
}

function solveNonUniformResidual(
  allRemPrep: readonly PreparedEntry[],
  remRes: readonly PreparedEntry[],
  addRes: readonly PreparedEntry[],
  budget: Step1Budget,
): boolean {
  const maxClones = Math.max(0, addRes.length - remRes.length);
  const remTypes: RemTypeNode[] =
    maxClones > 0
      ? collapseRemTypesWithResidual(allRemPrep, remRes)
      : collapseByExactKey(remRes).map((t) => ({ entry: t.entry, baseCap: t.count }));
  const addTypes = collapseByExactKey(addRes);

  const remBySameVerStrong = new Map<string, number[]>();
  const remByNonSharedSrc = new Map<string, number[]>();
  const remBySwitch = new Map<string, number[]>();

  for (let i = 0; i < remTypes.length; i += 1) {
    const r = remTypes[i]!.entry;
    pushToBucket(
      remBySameVerStrong,
      encodeTupleParts([r.versionKey, r.sameSourceKey, r.pathQuery, r.strongSriKey]),
      i,
    );
    if (!budget.sharedVersions.has(r.versionKey)) {
      pushToBucket(remByNonSharedSrc, r.sameSourceKey, i);
    }
    const verScope = budget.sharedVersions.has(r.versionKey) ? r.versionKey : "*";
    pushToBucket(
      remBySwitch,
      encodeTupleParts([verScope, r.sourceKind, r.switchInvariantKey]),
      i,
    );
  }

  const addInEdges: ResidualEdge[][] = Array.from({ length: addTypes.length }, () => []);
  const remOutEdges: ResidualEdge[][] = Array.from({ length: remTypes.length }, () => []);
  const seenStamp = new Int32Array(remTypes.length);
  const work: WorkCounter = { count: 0 };
  let maxBaseEdgeCost = 4;

  const considerBucket = (
    bucket: number[] | undefined,
    aIdx: number,
    a: PreparedEntry,
    aZeroSurplusCmds: readonly string[],
    stamp: number,
  ): boolean => {
    if (bucket === undefined) return true;
    for (let k = 0; k < bucket.length; k += 1) {
      const rIdx = bucket[k]!;
      if (seenStamp[rIdx] === stamp) continue;
      seenStamp[rIdx] = stamp;
      if (!chargeWork(work, 1)) return false;
      const meta = evaluateResidualEdge(remTypes[rIdx]!.entry, a, aZeroSurplusCmds, budget, work);
      if (work.count > MAX_MATCH_WORK) return false;
      if (meta !== null) {
        if (meta.scalarCost > maxBaseEdgeCost) maxBaseEdgeCost = meta.scalarCost;
        const edge: ResidualEdge = { rIdx, aIdx, meta };
        addInEdges[aIdx]!.push(edge);
        remOutEdges[rIdx]!.push(edge);
      }
    }
    return true;
  };

  for (let j = 0; j < addTypes.length; j += 1) {
    const a = addTypes[j]!.entry;
    const aZeroSurplusCmds = computeZeroSurplusCmds(a.binCmds, budget.surplusBinCmd);
    const stamp = j + 1;
    if (
      !considerBucket(
        remBySameVerStrong.get(
          encodeTupleParts([a.versionKey, a.sameSourceKey, a.pathQuery, a.strongSriKey]),
        ),
        j,
        a,
        aZeroSurplusCmds,
        stamp,
      )
    ) {
      return false;
    }
    if (!budget.sharedVersions.has(a.versionKey)) {
      if (!considerBucket(remByNonSharedSrc.get(a.sameSourceKey), j, a, aZeroSurplusCmds, stamp)) {
        return false;
      }
    }
    const verScope = budget.sharedVersions.has(a.versionKey) ? a.versionKey : "*";
    const srcKinds = candidateSwitchSourceKinds(a, budget);
    for (let s = 0; s < srcKinds.length; s += 1) {
      if (
        !considerBucket(
          remBySwitch.get(encodeTupleParts([verScope, srcKinds[s]!, a.switchInvariantKey])),
          j,
          a,
          aZeroSurplusCmds,
          stamp,
        )
      ) {
        return false;
      }
    }
    if (addInEdges[j]!.length === 0) return false;
  }

  // Non-uniform expansion (|addRes| > |remRes|): allow up to maxClones reuses of any original remType
  if (maxClones > 0) {
    const activeRem: number[] = [];
    for (let i = 0; i < remTypes.length; i += 1) {
      if (remOutEdges[i]!.length > 0) {
        activeRem.push(i);
      } else if (remTypes[i]!.baseCap > 0) {
        return false;
      }
    }

    const weights = createInitialWeights();
    for (let iter = 0; iter < MAX_REWEIGHT_ITERS; iter += 1) {
      const source = 0;
      const cloneHub = 1;
      const remOffset = 2;
      const addOffset = remOffset + activeRem.length;
      const sink = addOffset + addTypes.length;
      const adj: FlowEdge[][] = Array.from({ length: sink + 1 }, () => []);
      const remLocal = new Map<number, number>();

      addFlowEdge(adj, source, cloneHub, maxClones, 1, null);
      for (let i = 0; i < activeRem.length; i += 1) {
        const rIdx = activeRem[i]!;
        const rNode = remOffset + i;
        remLocal.set(rIdx, rNode);
        const baseCap = remTypes[rIdx]!.baseCap;
        if (baseCap > 0) {
          addFlowEdge(adj, source, rNode, baseCap, 0, null);
        }
        addFlowEdge(adj, cloneHub, rNode, maxClones, 0, null);
      }

      for (let j = 0; j < addTypes.length; j += 1) {
        const aNode = addOffset + j;
        const aCap = addTypes[j]!.count;
        addFlowEdge(adj, aNode, sink, aCap, 0, null);
        const edges = addInEdges[j]!;
        for (let e = 0; e < edges.length; e += 1) {
          const orig = edges[e]!;
          const rNode = remLocal.get(orig.rIdx);
          if (rNode === undefined) continue;
          if (!chargeWork(work, 1)) return false;
          const cap = Math.min(remTypes[orig.rIdx]!.baseCap + maxClones, aCap);
          const cost = computeWeightedEdgeCost(
            remTypes[orig.rIdx]!.entry,
            addTypes[orig.aIdx]!.entry,
            orig.meta,
            weights,
            work,
          );
          if (cost < 0) return false;
          addFlowEdge(adj, rNode, aNode, cap, cost, orig);
        }
      }

      if (!runMinCostMaxFlow(adj, source, sink, addRes.length, work)) return false;

      const assignedFlows: AssignedFlow[] = [];
      for (let i = 0; i < activeRem.length; i += 1) {
        const edges = adj[remOffset + i]!;
        for (let e = 0; e < edges.length; e += 1) {
          const edge = edges[e]!;
          if (edge.origEdge === null) continue;
          const usedFlow = adj[edge.to]![edge.rev]!.cap;
          if (usedFlow > 0) {
            assignedFlows.push({
              r: remTypes[edge.origEdge.rIdx]!.entry,
              a: addTypes[edge.origEdge.aIdx]!.entry,
              meta: edge.origEdge.meta,
              flow: usedFlow,
            });
          }
        }
      }

      const inspection = inspectAssignedBudget(assignedFlows, budget, work);
      if (inspection.workExceeded) return false;
      if (inspection.ok) return true;
      applyWeightPenalties(weights, inspection, iter, maxBaseEdgeCost);
    }

    if (addTypes.length <= MAX_EXACT_DFS_TYPES) {
      const allAddIndices: number[] = [];
      for (let j = 0; j < addTypes.length; j += 1) allAddIndices.push(j);
      return solveResidualExactDfs(
        remTypes,
        addTypes,
        addInEdges,
        allAddIndices,
        remTypes.map((t) => t.baseCap),
        addTypes.map((t) => t.count),
        maxClones,
        budget,
        work,
      );
    }
    return false;
  }

  // Degree-1 peeling (O(V + E)) for equal-cardinality / shrinking residuals
  const remCap = remTypes.map((t) => t.baseCap);
  const addCap = addTypes.map((t) => t.count);
  const inDeg = addInEdges.map((edges) => edges.length);
  const queue: number[] = [];
  for (let j = 0; j < addTypes.length; j += 1) {
    if (inDeg[j] === 1) queue.push(j);
  }

  const peeledFlows: AssignedFlow[] = [];
  let qHead = 0;
  while (qHead < queue.length) {
    if (!chargeWork(work, 1)) return false;
    const aIdx = queue[qHead]!;
    qHead += 1;
    const needed = addCap[aIdx]!;
    if (needed === 0) continue;

    let soleEdge: ResidualEdge | null = null;
    const edges = addInEdges[aIdx]!;
    for (let e = 0; e < edges.length; e += 1) {
      if (!chargeWork(work, 1)) return false;
      const candidate = edges[e]!;
      if (remCap[candidate.rIdx]! > 0) {
        soleEdge = candidate;
        break;
      }
    }
    if (soleEdge === null || remCap[soleEdge.rIdx]! < needed) return false;

    peeledFlows.push({
      r: remTypes[soleEdge.rIdx]!.entry,
      a: addTypes[aIdx]!.entry,
      meta: soleEdge.meta,
      flow: needed,
    });
    remCap[soleEdge.rIdx] = remCap[soleEdge.rIdx]! - needed;
    addCap[aIdx] = 0;

    if (remCap[soleEdge.rIdx] === 0) {
      const outEdges = remOutEdges[soleEdge.rIdx]!;
      for (let e = 0; e < outEdges.length; e += 1) {
        if (!chargeWork(work, 1)) return false;
        const nextA = outEdges[e]!.aIdx;
        if (addCap[nextA]! === 0) continue;
        inDeg[nextA] = inDeg[nextA]! - 1;
        if (inDeg[nextA] === 0) return false;
        if (inDeg[nextA] === 1) queue.push(nextA);
      }
    }
  }

  const remainingBudget =
    peeledFlows.length === 0 ? budget : subtractFlowsFromBudget(budget, peeledFlows, work);
  if (remainingBudget === null) return false;

  // Precompute connected components of remaining unsatisfied nodes once
  type Component = {
    readonly compRem: readonly number[];
    readonly compAdd: readonly number[];
  };
  const components: Component[] = [];
  const activeAddIndices: number[] = [];
  const remVisited = new Uint8Array(remTypes.length);
  const addVisited = new Uint8Array(addTypes.length);

  for (let startA = 0; startA < addTypes.length; startA += 1) {
    if (addCap[startA]! === 0) continue;
    activeAddIndices.push(startA);
    if (addVisited[startA] === 1) continue;

    const compRem: number[] = [];
    const compAdd: number[] = [];
    const bfsQueue: { readonly side: "r" | "a"; readonly idx: number }[] = [
      { side: "a", idx: startA },
    ];
    addVisited[startA] = 1;
    let bHead = 0;

    while (bHead < bfsQueue.length) {
      if (!chargeWork(work, 1)) return false;
      const cur = bfsQueue[bHead]!;
      bHead += 1;
      if (cur.side === "a") {
        compAdd.push(cur.idx);
        const edges = addInEdges[cur.idx]!;
        for (let e = 0; e < edges.length; e += 1) {
          if (!chargeWork(work, 1)) return false;
          const rIdx = edges[e]!.rIdx;
          if (remCap[rIdx]! > 0 && remVisited[rIdx] === 0) {
            remVisited[rIdx] = 1;
            bfsQueue.push({ side: "r", idx: rIdx });
          }
        }
      } else {
        compRem.push(cur.idx);
        const edges = remOutEdges[cur.idx]!;
        for (let e = 0; e < edges.length; e += 1) {
          if (!chargeWork(work, 1)) return false;
          const aIdx = edges[e]!.aIdx;
          if (addCap[aIdx]! > 0 && addVisited[aIdx] === 0) {
            addVisited[aIdx] = 1;
            bfsQueue.push({ side: "a", idx: aIdx });
          }
        }
      }
    }
    components.push({ compRem, compAdd });
  }

  if (components.length === 0) return true;

  const weights = createInitialWeights();
  for (let iter = 0; iter < MAX_REWEIGHT_ITERS; iter += 1) {
    const componentFlows: AssignedFlow[] = [];
    for (let c = 0; c < components.length; c += 1) {
      const { compRem, compAdd } = components[c]!;
      const remLocal = new Map<number, number>();
      const source = 0;
      const remOffset = 1;
      const addOffset = 1 + compRem.length;
      const sink = addOffset + compAdd.length;
      const adj: FlowEdge[][] = Array.from({ length: sink + 1 }, () => []);

      for (let i = 0; i < compRem.length; i += 1) {
        const rIdx = compRem[i]!;
        remLocal.set(rIdx, remOffset + i);
        addFlowEdge(adj, source, remOffset + i, remCap[rIdx]!, 0, null);
      }

      let requiredFlow = 0;
      for (let j = 0; j < compAdd.length; j += 1) {
        const aIdx = compAdd[j]!;
        const cap = addCap[aIdx]!;
        requiredFlow += cap;
        addFlowEdge(adj, addOffset + j, sink, cap, 0, null);
      }

      for (let j = 0; j < compAdd.length; j += 1) {
        const aIdx = compAdd[j]!;
        const aNode = addOffset + j;
        const edges = addInEdges[aIdx]!;
        for (let e = 0; e < edges.length; e += 1) {
          const orig = edges[e]!;
          const rNode = remLocal.get(orig.rIdx);
          if (rNode === undefined) continue;
          if (!chargeWork(work, 1)) return false;
          const cost = computeWeightedEdgeCost(
            remTypes[orig.rIdx]!.entry,
            addTypes[orig.aIdx]!.entry,
            orig.meta,
            weights,
            work,
          );
          if (cost < 0) return false;
          addFlowEdge(
            adj,
            rNode,
            aNode,
            Math.min(remCap[orig.rIdx]!, addCap[aIdx]!),
            cost,
            orig,
          );
        }
      }

      if (!runMinCostMaxFlow(adj, source, sink, requiredFlow, work)) return false;

      for (let i = 0; i < compRem.length; i += 1) {
        const edges = adj[remOffset + i]!;
        for (let e = 0; e < edges.length; e += 1) {
          const edge = edges[e]!;
          if (edge.origEdge === null) continue;
          const usedFlow = adj[edge.to]![edge.rev]!.cap;
          if (usedFlow > 0) {
            componentFlows.push({
              r: remTypes[edge.origEdge.rIdx]!.entry,
              a: addTypes[edge.origEdge.aIdx]!.entry,
              meta: edge.origEdge.meta,
              flow: usedFlow,
            });
          }
        }
      }
    }

    const inspection = inspectAssignedBudget(componentFlows, remainingBudget, work);
    if (inspection.workExceeded) return false;
    if (inspection.ok) return true;
    applyWeightPenalties(weights, inspection, iter, maxBaseEdgeCost);
  }

  if (activeAddIndices.length <= MAX_EXACT_DFS_TYPES) {
    return solveResidualExactDfs(
      remTypes,
      addTypes,
      addInEdges,
      activeAddIndices,
      remCap,
      addCap,
      0,
      remainingBudget,
      work,
    );
  }

  return false;
}

function checkAmbiguousGroupConserved(
  remGroup: readonly NormalizedPackageEntry[],
  addGroup: readonly NormalizedPackageEntry[],
): boolean {
  for (let i = 0; i < remGroup.length; i += 1) {
    if (hasUnknownInPackage(remGroup[i]!)) return false;
  }
  for (let i = 0; i < addGroup.length; i += 1) {
    if (hasUnknownInPackage(addGroup[i]!)) return false;
  }

  const remPrep: PreparedEntry[] = [];
  const addPrep: PreparedEntry[] = [];
  const remVersions = new Set<string>();
  const addVersions = new Set<string>();
  const remHosts = new Set<string>();

  let remInstall = 0;
  let addInstall = 0;
  let remPrepare = 0;
  let addPrepare = 0;
  let remTarball = 0;
  let addTarball = 0;
  let remGit = 0;
  let addGit = 0;
  let remDirectory = 0;
  let addDirectory = 0;
  let remBinary = 0;
  let addBinary = 0;
  let remBin = 0;
  let addBin = 0;

  let uniformBaseKey: string | null = null;
  let isUniformBase = remGroup.length > 0;

  for (let i = 0; i < remGroup.length; i += 1) {
    const p = prepareEntry(remGroup[i]!);
    remPrep.push(p);
    remVersions.add(p.versionKey);
    if (p.entry.resolvedUrl.status === "present") {
      remHosts.add(p.entry.resolvedUrl.value.hostPort);
    }
    if (p.hasInstallScript === "true") remInstall += 1;
    if (p.prepare === "true") remPrepare += 1;
    if (isNonRegistryTarball(p.entry)) remTarball += 1;
    if (p.sourceKind === "present:git") remGit += 1;
    if (p.sourceKind === "present:directory") remDirectory += 1;
    if (p.sourceKind === "present:binary") remBinary += 1;
    if (hasEffectiveBin(p.entry, p.binCmds)) remBin += 1;
    if (uniformBaseKey === null) uniformBaseKey = p.exactFullKey;
    else if (p.exactFullKey !== uniformBaseKey) isUniformBase = false;
  }

  const newHosts = new Set<string>();
  for (let i = 0; i < addGroup.length; i += 1) {
    const p = prepareEntry(addGroup[i]!);
    addPrep.push(p);
    addVersions.add(p.versionKey);
    if (
      p.entry.resolvedUrl.status === "present" &&
      !remHosts.has(p.entry.resolvedUrl.value.hostPort)
    ) {
      newHosts.add(p.entry.resolvedUrl.value.hostPort);
    }
    if (p.hasInstallScript === "true") addInstall += 1;
    if (p.prepare === "true") addPrepare += 1;
    if (isNonRegistryTarball(p.entry)) addTarball += 1;
    if (p.sourceKind === "present:git") addGit += 1;
    if (p.sourceKind === "present:directory") addDirectory += 1;
    if (p.sourceKind === "present:binary") addBinary += 1;
    if (hasEffectiveBin(p.entry, p.binCmds)) addBin += 1;
  }

  const sharedVersions = new Set<string>();
  for (const v of addVersions) {
    if (remVersions.has(v)) sharedVersions.add(v);
  }

  const remCmdCounts = countBinCommands(remPrep);
  const addCmdCounts = countBinCommands(addPrep);
  const surplusBinCmd = new Map<string, number>();
  for (const [cmd, addCount] of addCmdCounts) {
    surplusBinCmd.set(cmd, Math.max(0, addCount - (remCmdCounts.get(cmd) ?? 0)));
  }

  const remUsed: boolean[] = new Array<boolean>(remPrep.length).fill(false);
  const addUsed: boolean[] = new Array<boolean>(addPrep.length).fill(false);

  // Phase 1: 1-to-1 exact joint tuple cancellation on exactFullKey
  const remByExact = new Map<string, number[]>();
  for (let i = 0; i < remPrep.length; i += 1) {
    pushToBucket(remByExact, remPrep[i]!.exactFullKey, i);
  }
  for (let j = 0; j < addPrep.length; j += 1) {
    const matchIdx = takeFirstAvailableIndex(remByExact.get(addPrep[j]!.exactFullKey), remUsed);
    if (matchIdx !== -1) {
      remUsed[matchIdx] = true;
      addUsed[j] = true;
    }
  }

  // Phase 2: 1-to-1 cross-version identical baseSecurityTuple cancellation (non-shared versions only)
  const remByNonSharedTuple = new Map<string, number[]>();
  for (let i = 0; i < remPrep.length; i += 1) {
    if (remUsed[i] === true) continue;
    const r = remPrep[i]!;
    if (sharedVersions.has(r.versionKey)) continue;
    pushToBucket(remByNonSharedTuple, r.baseSecurityTuple, i);
  }
  for (let j = 0; j < addPrep.length; j += 1) {
    if (addUsed[j] === true) continue;
    const a = addPrep[j]!;
    if (sharedVersions.has(a.versionKey)) continue;
    const matchIdx = takeFirstAvailableIndex(
      remByNonSharedTuple.get(a.baseSecurityTuple),
      remUsed,
    );
    if (matchIdx !== -1) {
      remUsed[matchIdx] = true;
      addUsed[j] = true;
    }
  }

  const remRes: PreparedEntry[] = [];
  for (let i = 0; i < remPrep.length; i += 1) {
    if (remUsed[i] !== true) remRes.push(remPrep[i]!);
  }
  const addRes: PreparedEntry[] = [];
  for (let j = 0; j < addPrep.length; j += 1) {
    if (addUsed[j] !== true) addRes.push(addPrep[j]!);
  }
  if (addRes.length === 0) return true;

  const budget: Step1Budget = {
    surplusInstall: Math.max(0, addInstall - remInstall),
    surplusPrepare: Math.max(0, addPrepare - remPrepare),
    surplusTarball: Math.max(0, addTarball - remTarball),
    surplusGit: Math.max(0, addGit - remGit),
    surplusDirectory: Math.max(0, addDirectory - remDirectory),
    surplusBinary: Math.max(0, addBinary - remBinary),
    surplusBin: Math.max(0, addBin - remBin),
    surplusBinCmd,
    newHosts,
    sharedVersions,
  };

  // Uniform-base branch: handles [plain] -> [bin, bin] and un-hoist + Step-1 increases in O(N)
  if (isUniformBase && uniformBaseKey !== null && remPrep.length > 0) {
    const baseRef = remPrep[0]!;
    const work: WorkCounter = { count: 0 };
    for (let j = 0; j < addRes.length; j += 1) {
      const a = addRes[j]!;
      if (a.exactFullKey === uniformBaseKey) continue;
      const aZeroSurplusCmds = computeZeroSurplusCmds(a.binCmds, budget.surplusBinCmd);
      const meta = evaluateResidualEdge(baseRef, a, aZeroSurplusCmds, budget, work);
      if (meta === null || work.count > MAX_MATCH_WORK) return false;
      consumeEdgeBudget(budget, baseRef, a, meta);
    }
    return true;
  }

  return solveNonUniformResidual(remPrep, remRes, addRes, budget);
}

function groupByKey<T>(items: readonly T[], keyFn: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!;
    const key = keyFn(item);
    const list = map.get(key);
    if (list === undefined) {
      map.set(key, [item]);
    } else {
      list.push(item);
    }
  }
  return map;
}

function byLocator(a: NormalizedPackageEntry, b: NormalizedPackageEntry): number {
  return compareCodePoint(a.locator, b.locator);
}

function isPresentTrue(ev: Evidence<boolean>): boolean {
  return ev.status === "present" && ev.value === true;
}

function isAbsentOrPresentFalse(ev: Evidence<boolean>): boolean {
  return ev.status === "absent" || (ev.status === "present" && ev.value === false);
}

function findVersionSeparator(spec: string): number {
  if (spec.startsWith("@")) {
    const slashIdx = spec.indexOf("/");
    if (slashIdx <= 1) return -1;
    const atIdx = spec.indexOf("@", slashIdx + 1);
    return atIdx > slashIdx + 1 ? atIdx : -1;
  }
  const atIdx = spec.indexOf("@");
  return atIdx > 0 ? atIdx : -1;
}

function extractPeerSpecIdentity(headSpec: string): string {
  let prefix = "";
  let rest = headSpec;
  while (true) {
    const atIdx = findVersionSeparator(rest);
    if (atIdx <= 0) return prefix + rest;
    if (rest.startsWith("@npm:", atIdx)) {
      prefix += rest.slice(0, atIdx + 5);
      rest = rest.slice(atIdx + 5);
      continue;
    }
    return prefix + rest.slice(0, atIdx);
  }
}

function extractPeerContextSignature(entry: NormalizedPnpmSnapshotEntry): string {
  const suffix = entry.snapshotKey.startsWith(entry.basePackageKey)
    ? entry.snapshotKey.slice(entry.basePackageKey.length)
    : "";
  type PeerFrame = {
    readonly name: string | null;
    readonly children: string[];
    readonly isPatchHash: boolean;
  };
  const stack: PeerFrame[] = [{ name: null, children: [], isPatchHash: false }];
  let i = 0;

  while (i < suffix.length) {
    const ch = suffix[i];
    if (ch === "(") {
      let j = i + 1;
      while (j < suffix.length && suffix[j] !== "(" && suffix[j] !== ")") {
        j += 1;
      }
      const headSpec = suffix.slice(i + 1, j);
      const isPatchHash = headSpec.startsWith("patch_hash=");
      stack.push({
        name: isPatchHash ? null : extractPeerSpecIdentity(headSpec),
        children: [],
        isPatchHash,
      });
      i = j;
      continue;
    }
    if (ch === ")") {
      if (stack.length <= 1) break;
      const frame = stack.pop()!;
      const parent = stack[stack.length - 1]!;
      if (!frame.isPatchHash && frame.name !== null && frame.name.length > 0 && !parent.isPatchHash) {
        if (frame.children.length > 1) frame.children.sort(compareCodePoint);
        parent.children.push(encodeTupleParts([frame.name, ...frame.children]));
      }
      i += 1;
      continue;
    }
    i += 1;
  }

  const root = stack[0]!;
  root.children.sort(compareCodePoint);
  return encodeTupleParts([encodeEffectiveBool(entry.optional), ...root.children]);
}

/**
 * Aggregates newly patched pnpm snapshot contexts per `basePackageKey`,
 * canceling peer-version churn only within matching `(optional, nestedPeerIdentityTree)`.
 *
 * Note: `totalHeadContextCount` and `snapshotKeys` are delta-only — unchanged snapshots
 * omitted by Layer B and `patched: true -> true` metadata-only edits are excluded so the
 * report stays invariant to unrelated snapshot metadata changes.
 */
function aggregatePnpmPatchedAdded(delta: NormalizedLockDelta): PnpmPatchedAdded[] {
  if (delta.format !== "pnpm-v9") return [];

  type SubBucket = {
    addedNewKeys: string[];
    removedPatchedCount: number;
    flippedToPatchedKeys: string[];
  };

  type BaseBucket = Map<string, SubBucket>;

  const buckets = new Map<string, BaseBucket>();
  const getSubBucket = (basePackageKey: string, peerSig: string): SubBucket => {
    let baseBucket = buckets.get(basePackageKey);
    if (baseBucket === undefined) {
      baseBucket = new Map<string, SubBucket>();
      buckets.set(basePackageKey, baseBucket);
    }
    let sub = baseBucket.get(peerSig);
    if (sub === undefined) {
      sub = {
        addedNewKeys: [],
        removedPatchedCount: 0,
        flippedToPatchedKeys: [],
      };
      baseBucket.set(peerSig, sub);
    }
    return sub;
  };

  for (let i = 0; i < delta.snapshotAdded.length; i += 1) {
    const entry = delta.snapshotAdded[i]!;
    if (entry.patched.status === "unknown") continue;
    if (isPresentTrue(entry.patched)) {
      getSubBucket(entry.basePackageKey, extractPeerContextSignature(entry)).addedNewKeys.push(
        entry.snapshotKey,
      );
    }
  }

  for (let i = 0; i < delta.snapshotRemoved.length; i += 1) {
    const entry = delta.snapshotRemoved[i]!;
    if (entry.patched.status === "unknown") continue;
    if (isPresentTrue(entry.patched)) {
      getSubBucket(entry.basePackageKey, extractPeerContextSignature(entry)).removedPatchedCount +=
        1;
    }
  }

  for (let i = 0; i < delta.snapshotChangedPairs.length; i += 1) {
    const pair = delta.snapshotChangedPairs[i]!;
    if (pair.base.patched.status === "unknown" || pair.head.patched.status === "unknown") continue;
    if (isPresentTrue(pair.head.patched) && isAbsentOrPresentFalse(pair.base.patched)) {
      getSubBucket(
        pair.head.basePackageKey,
        extractPeerContextSignature(pair.head),
      ).flippedToPatchedKeys.push(pair.head.snapshotKey);
    }
  }

  const out: PnpmPatchedAdded[] = [];
  for (const basePackageKey of [...buckets.keys()].sort(compareCodePoint)) {
    const baseBucket = buckets.get(basePackageKey)!;
    let addedContextCount = 0;
    const deltaHeadPatchedKeys = new Set<string>();

    for (const sub of baseBucket.values()) {
      const netNew = Math.max(0, sub.addedNewKeys.length - sub.removedPatchedCount);
      const subAdded = netNew + sub.flippedToPatchedKeys.length;
      if (subAdded > 0) {
        addedContextCount += subAdded;
        for (let i = 0; i < sub.flippedToPatchedKeys.length; i += 1) {
          deltaHeadPatchedKeys.add(sub.flippedToPatchedKeys[i]!);
        }
        if (netNew > 0) {
          for (let i = 0; i < sub.addedNewKeys.length; i += 1) {
            deltaHeadPatchedKeys.add(sub.addedNewKeys[i]!);
          }
        }
      }
    }

    if (addedContextCount > 0) {
      const snapshotKeys = [...deltaHeadPatchedKeys].sort(compareCodePoint);
      out.push({
        basePackageKey,
        addedContextCount,
        totalHeadContextCount: snapshotKeys.length,
        snapshotKeys,
      });
    }
  }

  return out;
}

export function diffLockDelta(delta: NormalizedLockDelta): LockChangeSet {
  const diagnostics: Diagnostic[] = [];
  const existingIndex = new DiagnosticIndex();
  const emittedExact = new Set<string>();
  for (let i = 0; i < delta.diagnostics.length; i += 1) {
    const d = delta.diagnostics[i]!;
    diagnostics.push(d);
    existingIndex.add(d);
  }

  // Propagate unknown evidence across all package entries, snapshots, overrides, and patchedDependencies
  const propagatePkg = (entry: NormalizedPackageEntry): void => {
    const codes = collectUnknownCodesInPackage(entry);
    for (let i = 0; i < codes.length; i += 1) {
      emitUnknownPackageIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        delta.file,
        entry.locator,
        codes[i]!,
      );
    }
  };

  for (let i = 0; i < delta.changedPairs.length; i += 1) {
    const pair = delta.changedPairs[i]!;
    propagatePkg(pair.base);
    propagatePkg(pair.head);
  }
  for (let i = 0; i < delta.added.length; i += 1) {
    propagatePkg(delta.added[i]!);
  }
  for (let i = 0; i < delta.removed.length; i += 1) {
    propagatePkg(delta.removed[i]!);
  }

  const propagateSnap = (entry: NormalizedPnpmSnapshotEntry): void => {
    const codes = collectUnknownCodesInSnapshot(entry);
    for (let i = 0; i < codes.length; i += 1) {
      emitUnknownEntryExactIfMissing(
        diagnostics,
        existingIndex,
        emittedExact,
        delta.file,
        entry.snapshotKey,
        codes[i],
      );
    }
  };

  for (let i = 0; i < delta.snapshotChangedPairs.length; i += 1) {
    const pair = delta.snapshotChangedPairs[i]!;
    propagateSnap(pair.base);
    propagateSnap(pair.head);
  }
  for (let i = 0; i < delta.snapshotAdded.length; i += 1) {
    propagateSnap(delta.snapshotAdded[i]!);
  }
  for (let i = 0; i < delta.snapshotRemoved.length; i += 1) {
    propagateSnap(delta.snapshotRemoved[i]!);
  }

  if (delta.overridesBase.status === "unknown") {
    emitUnknownLockOverridesIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      delta.file,
      delta.overridesBase.code,
    );
  }
  if (delta.overridesHead.status === "unknown") {
    emitUnknownLockOverridesIfMissing(
      diagnostics,
      existingIndex,
      emittedExact,
      delta.file,
      delta.overridesHead.code,
    );
  }
  propagateLockPatchedDepsUnknown(
    diagnostics,
    existingIndex,
    emittedExact,
    delta.file,
    delta.patchedDependenciesBase,
  );
  propagateLockPatchedDepsUnknown(
    diagnostics,
    existingIndex,
    emittedExact,
    delta.file,
    delta.patchedDependenciesHead,
  );

  // Layer 1 — Exact match (both npm-v3 and pnpm-v9)
  const modified: ModifiedPackagePair[] = [];
  for (let i = 0; i < delta.changedPairs.length; i += 1) {
    const pair = delta.changedPairs[i]!;
    modified.push({
      matchLayer: "exact",
      base: pair.base,
      head: pair.head,
    });
  }

  const finalRemoved: NormalizedPackageEntry[] = [];
  const finalAdded: NormalizedPackageEntry[] = [];
  const remEligible: NormalizedPackageEntry[] = [];
  const addEligible: NormalizedPackageEntry[] = [];

  const sortedRemoved = delta.removed.slice().sort(byLocator);
  for (let i = 0; i < sortedRemoved.length; i += 1) {
    const entry = sortedRemoved[i]!;
    if (entry.effectiveName.status === "present") remEligible.push(entry);
    else finalRemoved.push(entry);
  }

  const sortedAdded = delta.added.slice().sort(byLocator);
  for (let i = 0; i < sortedAdded.length; i += 1) {
    const entry = sortedAdded[i]!;
    if (entry.effectiveName.status === "present") addEligible.push(entry);
    else finalAdded.push(entry);
  }

  let remPool = remEligible;
  let addPool = addEligible;

  // Layer 2 — Unique 1-to-1 (effectiveName, version) match (npm-v3 ONLY)
  if (delta.format === "npm-v3") {
    const matchedRem = new Set<NormalizedPackageEntry>();
    const matchedAdd = new Set<NormalizedPackageEntry>();

    const remWithVer = remPool.filter((e) => e.version.status === "present");
    const addWithVer = addPool.filter((e) => e.version.status === "present");

    const nameVerKey = (entry: NormalizedPackageEntry): string =>
      encodeTupleParts([
        entry.effectiveName.status === "present" ? entry.effectiveName.value : "",
        entry.version.status === "present" ? entry.version.value : "",
      ]);

    const remGroups = groupByKey(remWithVer, nameVerKey);
    const addGroups = groupByKey(addWithVer, nameVerKey);
    const keySet = new Set<string>();
    for (const k of remGroups.keys()) keySet.add(k);
    for (const k of addGroups.keys()) keySet.add(k);
    const allKeys = [...keySet].sort(compareCodePoint);

    for (let i = 0; i < allKeys.length; i += 1) {
      const key = allKeys[i]!;
      const remGroup = remGroups.get(key);
      const addGroup = addGroups.get(key);
      if (
        remGroup !== undefined &&
        addGroup !== undefined &&
        remGroup.length === 1 &&
        addGroup.length === 1
      ) {
        const base = remGroup[0]!;
        const head = addGroup[0]!;
        modified.push({ matchLayer: "name_version", base, head });
        matchedRem.add(base);
        matchedAdd.add(head);
      }
    }

    if (matchedRem.size > 0) {
      remPool = remPool.filter((e) => !matchedRem.has(e));
      addPool = addPool.filter((e) => !matchedAdd.has(e));
    }
  }

  // Layer 3 (npm-v3) / Layer 2 (pnpm-v9) — effectiveName grouping + multiset tuple conservation
  const remByName = groupByKey(remPool, (e) =>
    e.effectiveName.status === "present" ? e.effectiveName.value : "",
  );
  const addByName = groupByKey(addPool, (e) =>
    e.effectiveName.status === "present" ? e.effectiveName.value : "",
  );
  const nameSet = new Set<string>();
  for (const k of remByName.keys()) nameSet.add(k);
  for (const k of addByName.keys()) nameSet.add(k);
  const allNames = [...nameSet].sort(compareCodePoint);
  const ambiguousGroups: AmbiguousGroup[] = [];

  for (let i = 0; i < allNames.length; i += 1) {
    const effectiveName = allNames[i]!;
    const remGroup = (remByName.get(effectiveName) ?? []).sort(byLocator);
    const addGroup = (addByName.get(effectiveName) ?? []).sort(byLocator);

    if (addGroup.length === 0) {
      appendAll(finalRemoved, remGroup);
    } else if (remGroup.length === 0) {
      appendAll(finalAdded, addGroup);
    } else if (remGroup.length === 1 && addGroup.length === 1) {
      modified.push({
        matchLayer: "name_unique",
        base: remGroup[0]!,
        head: addGroup[0]!,
      });
    } else {
      const tupleConserved = checkAmbiguousGroupConserved(remGroup, addGroup);
      if (!tupleConserved) {
        diagnostics.push({
          level: "error",
          code: "DIFF_AMBIGUOUS_SECURITY_SWAP",
          file: delta.file,
          entryKey: effectiveName,
          message: AMBIGUOUS_SWAP_MESSAGE,
        });
      }
      ambiguousGroups.push({
        effectiveName,
        removed: remGroup,
        added: addGroup,
        tupleConserved,
      });
    }
  }

  const pnpmPatchedAdded = aggregatePnpmPatchedAdded(delta);

  modified.sort(
    (a, b) =>
      compareCodePoint(a.head.locator, b.head.locator) ||
      compareCodePoint(a.base.locator, b.base.locator) ||
      compareCodePoint(a.matchLayer, b.matchLayer),
  );
  finalAdded.sort(byLocator);
  finalRemoved.sort(byLocator);
  ambiguousGroups.sort((a, b) => compareCodePoint(a.effectiveName, b.effectiveName));
  diagnostics.sort(compareDiagnostics);

  return {
    file: delta.file,
    format: delta.format,
    changeKind: delta.changeKind,
    modified,
    added: finalAdded,
    removed: finalRemoved,
    ambiguousGroups,
    pnpmPatchedAdded,
    overridesBase: delta.overridesBase,
    overridesHead: delta.overridesHead,
    patchedDependenciesBase: delta.patchedDependenciesBase,
    patchedDependenciesHead: delta.patchedDependenciesHead,
    diagnostics,
  };
}

export function buildChangeSet(input: BuildChangeSetInput): ChangeSet {
  const locks = input.lockDeltas
    .map(diffLockDelta)
    .sort((a, b) => compareCodePoint(a.file, b.file) || compareCodePoint(a.format, b.format));

  const policies = input.policyDeltas
    .slice()
    .sort((a, b) => compareCodePoint(a.file, b.file) || compareCodePoint(a.format, b.format));

  const files = input.files
    .slice()
    .sort(
      (a, b) =>
        compareCodePoint(a.path, b.path) ||
        compareCodePoint(a.role, b.role) ||
        compareCodePoint(a.changeKind, b.changeKind),
    );

  const diagnostics: Diagnostic[] = [];
  if (input.diagnostics !== undefined) {
    appendAll(diagnostics, input.diagnostics);
  }
  for (let i = 0; i < locks.length; i += 1) {
    appendAll(diagnostics, locks[i]!.diagnostics);
  }
  for (let i = 0; i < policies.length; i += 1) {
    const policy = policies[i]!;
    const existingIndex = new DiagnosticIndex();
    const emittedExact = new Set<string>();
    for (let j = 0; j < policy.diagnostics.length; j += 1) {
      const d = policy.diagnostics[j]!;
      diagnostics.push(d);
      existingIndex.add(d);
    }
    propagatePolicySideUnknown(diagnostics, existingIndex, emittedExact, policy, "base");
    propagatePolicySideUnknown(diagnostics, existingIndex, emittedExact, policy, "head");
  }

  diagnostics.sort(compareDiagnostics);

  return {
    locks,
    policies,
    files,
    diagnostics,
  };
}
