import { randomBytes } from "node:crypto";
import {
  closeSync,
  constants as fsConstants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  realpathSync,
  writeSync,
  type Stats,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  isActionHexSha40,
  resolveActionRefs,
  type GitCommandRunner,
} from "./adapters/git.js";
import { isSafeObject, parseSafeJson } from "./adapters/parse.js";
import { canonicalizeAllowHost, compareCodePoint } from "./core/canonical.js";
import {
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_FILE_BYTES,
  MAX_SCALAR_BYTES,
  checkScalarBytes,
} from "./core/limits.js";
import {
  DIAGNOSTIC_LEVEL_RANK,
  type Diagnostic,
  type FailOnLevel,
  type ScanDecision,
  type ScanReport,
  type ScanStatus,
  type SuppressionsReport,
} from "./core/model.js";
import {
  DEFAULT_OFFLINE_SCOPE,
  DEFAULT_TOOL_VERSION,
  exitCodeForDecision,
  scanGitCommits,
} from "./core/scan.js";
import { formatAnnotations } from "./reporters/annotations.js";
import { formatMarkdownReport, MAX_MARKDOWN_BYTES } from "./reporters/markdown.js";
import { VALID_RULE_IDS } from "./rules/index.js";

export type ActionOutputName =
  | "status"
  | "decision"
  | "blocking-count"
  | "warning-count"
  | "diagnostic-count";

export type ActionRunOptions = {
  readonly cwd?: string | undefined;
  readonly env?: NodeJS.ProcessEnv | undefined;
  readonly stdout?: ((chunk: string) => void) | undefined;
  readonly stderr?: ((chunk: string) => void) | undefined;
  readonly commandRunner?: GitCommandRunner | undefined;
  readonly timeoutMs?: number | undefined;
};

const ACTION_OUTPUT_NAMES: readonly ActionOutputName[] = Object.freeze([
  "status",
  "decision",
  "blocking-count",
  "warning-count",
  "diagnostic-count",
]);

const VALID_FAIL_ON_LEVELS: ReadonlySet<string> = new Set([
  "critical",
  "high",
  "medium",
  "none",
]);

const VALID_STATUSES: ReadonlySet<string> = new Set(["complete", "incomplete"]);
const VALID_DECISIONS: ReadonlySet<string> = new Set(["pass", "block", "error"]);

const NON_NEGATIVE_INT_RE = /^(?:0|[1-9][0-9]*)$/;
const INPUT_CONTROL_CHAR_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const STRICT_CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const WINDOWS_DRIVE_PREFIX_RE = /^[A-Za-z]:/;
const LIST_SEP_RE = /[\r\n,]+/;
const ASCII_EDGE_WS_RE = /^[ \t]+|[ \t]+$/g;

const READ_CHUNK_BYTES = 64 * 1024;
const O_NOFOLLOW_FLAG = fsConstants.O_NOFOLLOW ?? 0;
const FATAL_UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const EVENT_PARSE_OPTIONS = Object.freeze({
  maxFileBytes: MAX_FILE_BYTES,
  maxDepth: MAX_DEPTH,
  maxEntries: MAX_ENTRIES,
  maxScalarBytes: MAX_SCALAR_BYTES,
});

const EMPTY_SUPPRESSIONS: SuppressionsReport = Object.freeze({
  allowHosts: Object.freeze([]),
  ignorePaths: Object.freeze([]),
  ignoreRules: Object.freeze([]),
  suppressedFindingCount: 0,
  ignoredFileCount: 0,
});

function makeErrorDiagnostic(code: string, message: string): Diagnostic {
  return Object.freeze({
    level: "error",
    code,
    file: null,
    entryKey: null,
    message,
  });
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

function countErrorDiagnostics(diagnostics: readonly Diagnostic[]): number {
  let count = 0;
  for (let i = 0; i < diagnostics.length; i += 1) {
    if (diagnostics[i]!.level === "error") {
      count += 1;
    }
  }
  return count;
}

function buildIncompleteReport(params: {
  readonly diagnostics: readonly Diagnostic[];
  readonly baseCommit?: string | null | undefined;
  readonly headCommit?: string | null | undefined;
  readonly failOn?: FailOnLevel | undefined;
  readonly suppressions?: SuppressionsReport | undefined;
}): ScanReport {
  const diagnostics = dedupAndSortDiagnostics(params.diagnostics);
  return Object.freeze({
    toolVersion: DEFAULT_TOOL_VERSION,
    baseCommit: params.baseCommit ?? null,
    headCommit: params.headCommit ?? null,
    status: "incomplete" as ScanStatus,
    decision: "error" as ScanDecision,
    failOn: params.failOn ?? "high",
    summary: Object.freeze({
      blockingCount: 0,
      warningCount: 0,
      diagnosticErrorCount: countErrorDiagnostics(diagnostics),
      bySeverity: Object.freeze({
        critical: 0,
        high: 0,
        medium: 0,
        info: 0,
      }),
    }),
    files: Object.freeze([]),
    findings: Object.freeze([]),
    diagnostics,
    suppressions: params.suppressions ?? EMPTY_SUPPRESSIONS,
    offlineScope: DEFAULT_OFFLINE_SCOPE,
  });
}

function withErrorDiagnostic(report: ScanReport, diagnostic: Diagnostic): ScanReport {
  const diagnostics = dedupAndSortDiagnostics([...report.diagnostics, diagnostic]);
  return Object.freeze({
    ...report,
    status: "incomplete" as ScanStatus,
    decision: "error" as ScanDecision,
    summary: Object.freeze({
      ...report.summary,
      diagnosticErrorCount: countErrorDiagnostics(diagnostics),
    }),
    diagnostics,
  });
}

export function parseActionListInput(
  raw: string | undefined,
): { readonly ok: true; readonly values: readonly string[] } | { readonly ok: false } {
  if (raw === undefined) {
    return { ok: true, values: Object.freeze([]) };
  }
  if (typeof raw !== "string") {
    return { ok: false };
  }
  if (!checkScalarBytes(raw, MAX_SCALAR_BYTES).ok) {
    return { ok: false };
  }
  if (INPUT_CONTROL_CHAR_RE.test(raw)) {
    return { ok: false };
  }

  const parts = raw.split(LIST_SEP_RE);
  const values: string[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const trimmed = parts[i]!.replace(ASCII_EDGE_WS_RE, "");
    if (trimmed.length > 0) {
      values.push(trimmed);
    }
  }
  return { ok: true, values: Object.freeze(values) };
}

function isValidIgnorePathGlob(glob: string): boolean {
  if (glob.length === 0) return false;
  if (STRICT_CONTROL_CHAR_RE.test(glob)) return false;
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

type ValidatedActionInputs = {
  readonly failOn: FailOnLevel;
  readonly allowHosts: readonly string[];
  readonly ignorePaths: readonly string[];
  readonly ignoreRules: readonly string[];
  readonly suppressions: SuppressionsReport;
  readonly diagnostics: readonly Diagnostic[];
};

function validateActionInputs(env: NodeJS.ProcessEnv): ValidatedActionInputs {
  const diagnostics: Diagnostic[] = [];

  let failOn: FailOnLevel = "high";
  const rawFailOn = env["INPUT_FAIL-ON"];
  if (rawFailOn !== undefined) {
    if (
      typeof rawFailOn !== "string" ||
      !checkScalarBytes(rawFailOn, MAX_SCALAR_BYTES).ok ||
      INPUT_CONTROL_CHAR_RE.test(rawFailOn)
    ) {
      diagnostics.push(
        makeErrorDiagnostic("CONFIG_INVALID_FAIL_ON", "Invalid fail-on threshold value"),
      );
    } else {
      const trimmed = rawFailOn.replace(ASCII_EDGE_WS_RE, "");
      if (trimmed.length === 0) {
        failOn = "high";
      } else if (VALID_FAIL_ON_LEVELS.has(trimmed)) {
        failOn = trimmed as FailOnLevel;
      } else {
        diagnostics.push(
          makeErrorDiagnostic("CONFIG_INVALID_FAIL_ON", "Invalid fail-on threshold value"),
        );
      }
    }
  }

  const allowHostsSet = new Set<string>();
  const allowHostsParsed = parseActionListInput(env["INPUT_ALLOW-HOSTS"]);
  if (!allowHostsParsed.ok) {
    diagnostics.push(
      makeErrorDiagnostic("CONFIG_INVALID_ALLOW_HOST", "Invalid allow-host value"),
    );
  } else {
    for (let i = 0; i < allowHostsParsed.values.length; i += 1) {
      const canonical = canonicalizeAllowHost(allowHostsParsed.values[i]!);
      if (!canonical.ok) {
        diagnostics.push(
          makeErrorDiagnostic("CONFIG_INVALID_ALLOW_HOST", "Invalid allow-host value"),
        );
        continue;
      }
      allowHostsSet.add(canonical.hostPort);
    }
  }

  const ignorePathsSet = new Set<string>();
  const ignorePathsParsed = parseActionListInput(env["INPUT_IGNORE-PATHS"]);
  if (!ignorePathsParsed.ok) {
    diagnostics.push(
      makeErrorDiagnostic("CONFIG_INVALID_IGNORE_PATH", "Invalid ignore-path glob pattern"),
    );
  } else {
    for (let i = 0; i < ignorePathsParsed.values.length; i += 1) {
      const glob = ignorePathsParsed.values[i]!;
      if (!isValidIgnorePathGlob(glob)) {
        diagnostics.push(
          makeErrorDiagnostic("CONFIG_INVALID_IGNORE_PATH", "Invalid ignore-path glob pattern"),
        );
        continue;
      }
      ignorePathsSet.add(glob);
    }
  }

  const ignoreRulesSet = new Set<string>();
  const ignoreRulesParsed = parseActionListInput(env["INPUT_IGNORE-RULES"]);
  if (!ignoreRulesParsed.ok) {
    diagnostics.push(
      makeErrorDiagnostic("CONFIG_INVALID_IGNORE_RULE", "Invalid ignore-rule ID"),
    );
  } else {
    for (let i = 0; i < ignoreRulesParsed.values.length; i += 1) {
      const ruleId = ignoreRulesParsed.values[i]!;
      if (!VALID_RULE_IDS.has(ruleId)) {
        diagnostics.push(
          makeErrorDiagnostic("CONFIG_INVALID_IGNORE_RULE", "Invalid ignore-rule ID"),
        );
        continue;
      }
      ignoreRulesSet.add(ruleId);
    }
  }

  const allowHosts = Object.freeze([...allowHostsSet].sort(compareCodePoint));
  const ignorePaths = Object.freeze([...ignorePathsSet].sort(compareCodePoint));
  const ignoreRules = Object.freeze([...ignoreRulesSet].sort(compareCodePoint));

  return {
    failOn,
    allowHosts,
    ignorePaths,
    ignoreRules,
    suppressions: Object.freeze({
      allowHosts,
      ignorePaths,
      ignoreRules,
      suppressedFindingCount: 0,
      ignoredFileCount: 0,
    }),
    diagnostics,
  };
}

function sameFileIdentity(a: Stats, b: Stats): boolean {
  if (a.ino === 0 || b.ino === 0) return true;
  return a.dev === b.dev && a.ino === b.ino;
}

function readEventFileHardened(eventPath: string): string | null {
  if (eventPath.length === 0 || eventPath.includes("\0")) {
    return null;
  }

  let fd: number | null = null;
  try {
    const lst = lstatSync(eventPath);
    if (lst.isSymbolicLink() || !lst.isFile()) {
      return null;
    }

    fd = openSync(eventPath, fsConstants.O_RDONLY | O_NOFOLLOW_FLAG);
    const fst = fstatSync(fd);
    if (!fst.isFile() || !sameFileIdentity(lst, fst) || fst.size > MAX_FILE_BYTES) {
      return null;
    }

    const chunk = Buffer.allocUnsafe(READ_CHUNK_BYTES);
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    while (true) {
      const bytesRead = readSync(fd, chunk, 0, chunk.byteLength, null);
      if (bytesRead === 0) break;
      totalBytes += bytesRead;
      if (totalBytes > MAX_FILE_BYTES) {
        return null;
      }
      chunks.push(Buffer.from(chunk.subarray(0, bytesRead)));
    }

    const buffer = chunks.length === 0 ? Buffer.alloc(0) : Buffer.concat(chunks, totalBytes);
    if (buffer.includes(0x00)) {
      return null;
    }
    return FATAL_UTF8_DECODER.decode(buffer);
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // Ignore close failure on read handle.
      }
    }
  }
}

type EventValidationResult =
  | { readonly ok: true; readonly baseSha: string; readonly headSha: string }
  | { readonly ok: false; readonly diagnostic: Diagnostic };

function validatePullRequestEvent(env: NodeJS.ProcessEnv): EventValidationResult {
  const invalid = (): EventValidationResult => ({
    ok: false,
    diagnostic: makeErrorDiagnostic(
      "ACTION_INVALID_EVENT",
      "Invalid or missing pull_request event metadata",
    ),
  });

  if (env["GITHUB_EVENT_NAME"] !== "pull_request") {
    return invalid();
  }

  const eventPath = env["GITHUB_EVENT_PATH"];
  if (typeof eventPath !== "string" || eventPath.length === 0 || eventPath.includes("\0")) {
    return invalid();
  }

  const eventText = readEventFileHardened(eventPath);
  if (eventText === null) {
    return invalid();
  }

  const parsed = parseSafeJson(eventText, "github-event.json", EVENT_PARSE_OPTIONS);
  if (!parsed.ok || !isSafeObject(parsed.value)) {
    return invalid();
  }

  const pullRequest = parsed.value["pull_request"];
  if (!isSafeObject(pullRequest)) {
    return invalid();
  }

  const base = pullRequest["base"];
  const head = pullRequest["head"];
  if (!isSafeObject(base) || !isSafeObject(head)) {
    return invalid();
  }

  const baseSha = base["sha"];
  const headSha = head["sha"];
  if (typeof baseSha !== "string" || typeof headSha !== "string") {
    return invalid();
  }

  if (!isActionHexSha40(baseSha) || !isActionHexSha40(headSha)) {
    return invalid();
  }

  return { ok: true, baseSha, headSha };
}

function openAppendFileHardened(filePath: string): number | null {
  if (filePath.length === 0 || filePath.includes("\0")) {
    return null;
  }

  let fd: number | null = null;
  try {
    let lst: Stats | null = null;
    try {
      lst = lstatSync(filePath);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code !== "ENOENT") {
        return null;
      }
    }

    if (lst !== null && (lst.isSymbolicLink() || !lst.isFile())) {
      return null;
    }

    fd = openSync(
      filePath,
      fsConstants.O_WRONLY | fsConstants.O_APPEND | fsConstants.O_CREAT | O_NOFOLLOW_FLAG,
      0o600,
    );
    const fst = fstatSync(fd);
    if (!fst.isFile() || (lst !== null && !sameFileIdentity(lst, fst))) {
      try {
        closeSync(fd);
      } catch {
        // Ignore close failure on rejected descriptor.
      }
      return null;
    }
    return fd;
  } catch {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // Ignore close failure on failed open path.
      }
    }
    return null;
  }
}

function writeAndCloseHardened(fd: number, content: string): boolean {
  let wroteAll = false;
  let closeOk = true;
  try {
    const buf = Buffer.from(content, "utf8");
    let offset = 0;
    while (offset < buf.byteLength) {
      const written = writeSync(fd, buf, offset, buf.byteLength - offset);
      if (written <= 0) {
        return false;
      }
      offset += written;
    }
    wroteAll = true;
  } catch {
    return false;
  } finally {
    try {
      closeSync(fd);
    } catch {
      closeOk = false;
    }
  }
  return wroteAll && closeOk;
}

function appendFileHardened(filePath: string, content: string): boolean {
  const fd = openAppendFileHardened(filePath);
  if (fd === null) {
    return false;
  }
  return writeAndCloseHardened(fd, content);
}

function isValidOutputValue(name: ActionOutputName, value: unknown): value is string {
  if (typeof value !== "string") return false;
  switch (name) {
    case "status":
      return VALID_STATUSES.has(value);
    case "decision":
      return VALID_DECISIONS.has(value);
    case "blocking-count":
    case "warning-count":
    case "diagnostic-count":
      return NON_NEGATIVE_INT_RE.test(value);
  }
}

function delimiterCollides(
  delimiter: string,
  outputs: Readonly<Record<ActionOutputName, string>>,
): boolean {
  for (let i = 0; i < ACTION_OUTPUT_NAMES.length; i += 1) {
    if (outputs[ACTION_OUTPUT_NAMES[i]!].includes(delimiter)) {
      return true;
    }
  }
  return false;
}

export function formatGithubOutputBlock(
  outputs: Readonly<Record<ActionOutputName, string>>,
  delimiter?: string,
): string {
  for (let i = 0; i < ACTION_OUTPUT_NAMES.length; i += 1) {
    const name = ACTION_OUTPUT_NAMES[i]!;
    if (!isValidOutputValue(name, outputs[name])) {
      throw new RangeError(`Invalid GitHub Action output value for ${name}`);
    }
  }

  let chosenDelimiter: string;
  if (delimiter !== undefined) {
    if (
      typeof delimiter !== "string" ||
      delimiter.length === 0 ||
      delimiter.includes("\r") ||
      delimiter.includes("\n") ||
      delimiter.includes("\0") ||
      delimiterCollides(delimiter, outputs)
    ) {
      throw new RangeError("Invalid GitHub Action output delimiter");
    }
    chosenDelimiter = delimiter;
  } else {
    do {
      chosenDelimiter = `ghadelimiter_${randomBytes(16).toString("hex")}`;
    } while (delimiterCollides(chosenDelimiter, outputs));
  }

  let block = "";
  for (let i = 0; i < ACTION_OUTPUT_NAMES.length; i += 1) {
    const name = ACTION_OUTPUT_NAMES[i]!;
    block += `${name}<<${chosenDelimiter}\n${outputs[name]}\n${chosenDelimiter}\n`;
  }
  return block;
}

function formatStatusLine(report: ScanReport): string {
  return `lockdiff-guard: ${report.decision} (status=${report.status}, blocking=${report.summary.blockingCount}, warnings=${report.summary.warningCount}, diagnostics=${report.summary.diagnosticErrorCount})\n`;
}

const OUTPUT_FAILURE_SUMMARY_ADDENDUM =
  "\n---\n\n> **Action Output Error (`ACTION_OUTPUT_WRITE_FAILED`):** Failed to write GitHub Action outputs. Final decision overridden to `error` (`incomplete`, exit code `2`).\n";

function emitSinks(
  initialReport: ScanReport,
  env: NodeJS.ProcessEnv,
  writeStdout: (chunk: string) => void,
): 0 | 1 | 2 {
  let report = initialReport;
  const summaryPath = env["GITHUB_STEP_SUMMARY"];
  const outputPath = env["GITHUB_OUTPUT"];
  const hasSummaryPath = typeof summaryPath === "string" && summaryPath.length > 0;
  const hasOutputPath = typeof outputPath === "string" && outputPath.length > 0;
  let outputFd: number | null = null;
  let summaryWrittenBytes = 0;

  try {
    // Step 1: Pre-open hardened $GITHUB_OUTPUT handle before rendering/writing summary
    if (hasOutputPath) {
      outputFd = openAppendFileHardened(outputPath);
      if (outputFd === null) {
        report = withErrorDiagnostic(
          report,
          makeErrorDiagnostic(
            "ACTION_OUTPUT_WRITE_FAILED",
            "Failed to write GitHub Action outputs",
          ),
        );
      }
    }

    // Step 2: $GITHUB_STEP_SUMMARY using current decision (already reflects output open failure)
    if (hasSummaryPath) {
      const markdown = formatMarkdownReport(report, { maxBytes: MAX_MARKDOWN_BYTES });
      const summaryBytes = Buffer.byteLength(markdown, "utf8");
      if (summaryBytes >= MAX_MARKDOWN_BYTES || !appendFileHardened(summaryPath, markdown)) {
        report = withErrorDiagnostic(
          report,
          makeErrorDiagnostic(
            "ACTION_SUMMARY_WRITE_FAILED",
            "Failed to write GitHub step summary",
          ),
        );
      } else {
        summaryWrittenBytes = summaryBytes;
      }
    }

    // Step 3: Write & close pre-opened $GITHUB_OUTPUT handle (exact 5 whitelisted scalar outputs)
    if (outputFd !== null) {
      const outputs: Readonly<Record<ActionOutputName, string>> = Object.freeze({
        status: report.status,
        decision: report.decision,
        "blocking-count": String(report.summary.blockingCount),
        "warning-count": String(report.summary.warningCount),
        "diagnostic-count": String(report.summary.diagnosticErrorCount),
      });
      const block = formatGithubOutputBlock(outputs);
      const fd = outputFd;
      outputFd = null;
      if (!writeAndCloseHardened(fd, block)) {
        report = withErrorDiagnostic(
          report,
          makeErrorDiagnostic(
            "ACTION_OUTPUT_WRITE_FAILED",
            "Failed to write GitHub Action outputs",
          ),
        );
        if (
          hasSummaryPath &&
          summaryWrittenBytes > 0 &&
          summaryWrittenBytes + Buffer.byteLength(OUTPUT_FAILURE_SUMMARY_ADDENDUM, "utf8") <
            MAX_MARKDOWN_BYTES
        ) {
          appendFileHardened(summaryPath, OUTPUT_FAILURE_SUMMARY_ADDENDUM);
        }
      }
    }
  } finally {
    if (outputFd !== null) {
      try {
        closeSync(outputFd);
      } catch {
        // Ignore close failure on leaked-handle cleanup.
      }
    }
  }

  // Step 4: Workflow annotations + single trusted scalar status line
  const annotations = formatAnnotations(report);
  if (annotations.length > 0) {
    writeStdout(annotations);
  }
  writeStdout(formatStatusLine(report));

  // Step 5: Exit code derived from final report decision
  return exitCodeForDecision(report.decision);
}

export async function runAction(options?: ActionRunOptions): Promise<0 | 1 | 2> {
  const writeStdout =
    options?.stdout ??
    ((chunk: string): void => {
      process.stdout.write(chunk);
    });

  const env = options?.env ?? process.env;
  let failOn: FailOnLevel = "high";
  let suppressions: SuppressionsReport = EMPTY_SUPPRESSIONS;
  let report: ScanReport;
  try {
    const eventRes = validatePullRequestEvent(env);
    if (!eventRes.ok) {
      report = buildIncompleteReport({ diagnostics: [eventRes.diagnostic] });
    } else {
      const inputs = validateActionInputs(env);
      failOn = inputs.failOn;
      suppressions = inputs.suppressions;
      if (inputs.diagnostics.length > 0) {
        report = buildIncompleteReport({
          diagnostics: inputs.diagnostics,
          failOn,
          suppressions,
        });
      } else {
        const cwd = options?.cwd ?? process.cwd();
        const refRes = await resolveActionRefs({
          eventBaseSha: eventRes.baseSha,
          eventHeadSha: eventRes.headSha,
          cwd,
          parentEnv: env,
          ...(options?.commandRunner !== undefined ? { commandRunner: options.commandRunner } : {}),
          ...(options?.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
        });

        if (!refRes.ok) {
          report = buildIncompleteReport({
            diagnostics: refRes.diagnostics,
            baseCommit: refRes.baseCommit,
            headCommit: refRes.headCommit,
            failOn,
            suppressions,
          });
        } else {
          report = await scanGitCommits({
            baseCommit: refRes.baseCommit,
            headCommit: refRes.headCommit,
            cwd,
            failOn,
            allowHosts: inputs.allowHosts,
            ignorePaths: inputs.ignorePaths,
            ignoreRules: inputs.ignoreRules,
            toolVersion: DEFAULT_TOOL_VERSION,
            parentEnv: env,
            ...(options?.commandRunner !== undefined ? { commandRunner: options.commandRunner } : {}),
            ...(options?.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
          });
        }
      }
    }
  } catch {
    report = buildIncompleteReport({
      diagnostics: [
        makeErrorDiagnostic(
          "ACTION_INTERNAL_ERROR",
          "Unexpected internal error during Action execution",
        ),
      ],
      failOn,
      suppressions,
    });
  }

  try {
    return emitSinks(report, env, writeStdout);
  } catch {
    try {
      writeStdout(
        "::error title=lockdiff-guard%3A ACTION_INTERNAL_ERROR::Unexpected internal error during Action execution\n",
      );
      writeStdout(
        "lockdiff-guard: error (status=incomplete, blocking=0, warnings=0, diagnostics=1)\n",
      );
    } catch {
      // Never reject from Action entrypoint.
    }
    return 2;
  }
}

function isMainEntrypoint(moduleUrl: string): boolean {
  const invoked = process.argv[1];
  if (typeof invoked !== "string" || invoked.length === 0) {
    return false;
  }
  const modulePath = fileURLToPath(moduleUrl);
  const resolvedInvoked = path.resolve(invoked);
  try {
    const realModule = realpathSync(modulePath);
    const realInvoked = realpathSync(resolvedInvoked);
    if (process.platform === "win32") {
      return realModule.toLowerCase() === realInvoked.toLowerCase();
    }
    return realModule === realInvoked;
  } catch {
    return pathToFileURL(resolvedInvoked).href === moduleUrl;
  }
}

if (isMainEntrypoint(import.meta.url)) {
  void runAction().then((code) => {
    process.exitCode = code;
  });
}
