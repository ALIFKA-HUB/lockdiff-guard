#!/usr/bin/env node
import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  resolveCliRefs,
  validateGitRef,
  type GitCommandRunner,
} from "./adapters/git.js";
import { canonicalizeAllowHost, compareCodePoint } from "./core/canonical.js";
import { MAX_SCALAR_BYTES, checkScalarBytes } from "./core/limits.js";
import type {
  Diagnostic,
  FailOnLevel,
  ScanReport,
  SuppressionsReport,
} from "./core/model.js";
import {
  DEFAULT_OFFLINE_SCOPE,
  DEFAULT_TOOL_VERSION,
  exitCodeForDecision,
  scanGitCommits,
} from "./core/scan.js";
import { formatJsonReport } from "./reporters/json.js";
import { formatMarkdownReport } from "./reporters/markdown.js";
import { compareDiagnosticsForOutput } from "./reporters/sanitize.js";
import { formatTerminalReport } from "./reporters/terminal.js";
import { VALID_RULE_IDS } from "./rules/index.js";

export type CliFormat = "text" | "markdown" | "json";

export type CliRunOptions = {
  readonly cwd?: string | undefined;
  readonly env?: NodeJS.ProcessEnv | undefined;
  readonly stdout?: ((chunk: string) => void) | undefined;
  readonly stderr?: ((chunk: string) => void) | undefined;
  readonly commandRunner?: GitCommandRunner | undefined;
  readonly timeoutMs?: number | undefined;
};

const VALID_FORMATS: ReadonlySet<string> = new Set(["text", "markdown", "json"]);
const VALID_FAIL_ON_LEVELS: ReadonlySet<string> = new Set([
  "critical",
  "high",
  "medium",
  "none",
]);

const VALUE_TAKING_NON_FORMAT_FLAGS: ReadonlySet<string> = new Set([
  "--base",
  "--head",
  "--fail-on",
  "--allow-host",
  "--ignore-path",
  "--ignore-rule",
]);

const SINGLE_VALUE_OPTIONS: ReadonlySet<string> = new Set([
  "base",
  "head",
  "format",
  "fail-on",
  "no-merge-base",
]);

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const WINDOWS_DRIVE_PREFIX_RE = /^[A-Za-z]:/;

const USAGE_TEXT = [
  "lockdiff-guard - Offline lockfile-diff security gatekeeper",
  "",
  "Usage:",
  "  lockdiff-guard --base <ref> [options]",
  "",
  "Options:",
  "  --base <ref>                  Base git ref to compare against (required)",
  "  --head <ref>                  Head git ref to scan (default: HEAD)",
  "  --no-merge-base               Diff base..head directly without merge-base",
  "  --format <text|markdown|json> Output format (default: text)",
  "  --fail-on <level>             critical|high|medium|none (default: high)",
  "  --allow-host <host[:port]>    Allow HTTPS host change (repeatable)",
  "  --ignore-path <glob>          Ignore POSIX path glob (repeatable)",
  "  --ignore-rule <LDxxx>         Suppress specific rule ID (repeatable)",
  "  --version                     Print tool version and exit",
  "  --help                        Print this usage guide and exit",
  "",
  "Exit codes:",
  "  0  pass (no blocking findings)",
  "  1  block (blocking findings detected)",
  "  2  error (invalid arguments, git error, or incomplete scan)",
  "",
].join("\n");

const STATIC_INVALID_ARGS_MSG =
  "Error: Invalid CLI arguments. Run with --help for usage.\n";
const STATIC_INVALID_FORMAT_MSG =
  "Error: Invalid --format value. Expected text, markdown, or json.\n";
const STATIC_INTERNAL_ERROR_MSG =
  "Error: Unexpected internal error during CLI execution.\n";

function makeErrorDiagnostic(code: string, message: string): Diagnostic {
  return Object.freeze({
    level: "error",
    code,
    file: null,
    entryKey: null,
    message,
  });
}

function dedupAndSortDiagnostics(
  input: readonly Diagnostic[],
): readonly Diagnostic[] {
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
  out.sort(compareDiagnosticsForOutput);
  return Object.freeze(out);
}

function emptySuppressions(): SuppressionsReport {
  return Object.freeze({
    allowHosts: Object.freeze([]),
    ignorePaths: Object.freeze([]),
    ignoreRules: Object.freeze([]),
    suppressedFindingCount: 0,
    ignoredFileCount: 0,
  });
}

function buildSuppressions(
  allowHosts: readonly string[],
  ignorePaths: readonly string[],
  ignoreRules: readonly string[],
): SuppressionsReport {
  return Object.freeze({
    allowHosts: Object.freeze([...new Set(allowHosts)].sort(compareCodePoint)),
    ignorePaths: Object.freeze([...new Set(ignorePaths)].sort(compareCodePoint)),
    ignoreRules: Object.freeze([...new Set(ignoreRules)].sort(compareCodePoint)),
    suppressedFindingCount: 0,
    ignoredFileCount: 0,
  });
}

function buildIncompleteReport(params: {
  readonly baseCommit: string | null;
  readonly headCommit: string | null;
  readonly failOn: FailOnLevel;
  readonly diagnostics: readonly Diagnostic[];
  readonly suppressions: SuppressionsReport;
}): ScanReport {
  const diagnostics = dedupAndSortDiagnostics(params.diagnostics);
  let diagnosticErrorCount = 0;
  for (let i = 0; i < diagnostics.length; i += 1) {
    if (diagnostics[i]!.level === "error") {
      diagnosticErrorCount += 1;
    }
  }

  return Object.freeze({
    toolVersion: DEFAULT_TOOL_VERSION,
    baseCommit: params.baseCommit,
    headCommit: params.headCommit,
    status: "incomplete",
    decision: "error",
    failOn: params.failOn,
    summary: Object.freeze({
      blockingCount: 0,
      warningCount: 0,
      diagnosticErrorCount,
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
    suppressions: params.suppressions,
    offlineScope: DEFAULT_OFFLINE_SCOPE,
  });
}

function renderReport(report: ScanReport, format: CliFormat): string {
  switch (format) {
    case "json":
      return formatJsonReport(report);
    case "markdown":
      return formatMarkdownReport(report);
    case "text":
      return formatTerminalReport(report);
  }
}

function isValidIgnorePathGlob(glob: string): boolean {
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

export function prescanJsonFormat(argv: readonly string[]): boolean {
  let formatCount = 0;
  let lastFormat: string | null = null;

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === "--") {
      break;
    }
    if (VALUE_TAKING_NON_FORMAT_FLAGS.has(token)) {
      if (i + 1 < argv.length && argv[i + 1] !== "--") {
        i += 1;
      }
      continue;
    }
    if (token === "--format") {
      if (i + 1 >= argv.length) {
        return false;
      }
      const value = argv[i + 1]!;
      i += 1;
      if (!VALID_FORMATS.has(value)) {
        return false;
      }
      formatCount += 1;
      lastFormat = value;
      continue;
    }
    if (token.startsWith("--format=")) {
      const value = token.slice("--format=".length);
      if (!VALID_FORMATS.has(value)) {
        return false;
      }
      formatCount += 1;
      lastFormat = value;
      continue;
    }
  }

  return formatCount === 1 && lastFormat === "json";
}

export function formatCliUsage(): string {
  return USAGE_TEXT;
}

function emitInvalidArgs(
  asJson: boolean,
  writeStdout: (chunk: string) => void,
  writeStderr: (chunk: string) => void,
): 2 {
  if (asJson) {
    const report = buildIncompleteReport({
      baseCommit: null,
      headCommit: null,
      failOn: "high",
      diagnostics: [makeErrorDiagnostic("CLI_INVALID_ARGS", "Invalid CLI arguments")],
      suppressions: emptySuppressions(),
    });
    writeStdout(formatJsonReport(report));
  } else {
    writeStderr(STATIC_INVALID_ARGS_MSG);
  }
  return 2;
}

export async function runCli(
  argv: readonly string[],
  options?: CliRunOptions,
): Promise<0 | 1 | 2> {
  const writeStdout =
    options?.stdout ??
    ((chunk: string) => {
      process.stdout.write(chunk);
    });
  const writeStderr =
    options?.stderr ??
    ((chunk: string) => {
      process.stderr.write(chunk);
    });
  const env = options?.env ?? process.env;

  let parsed: ReturnType<typeof parseArgs<{
    options: {
      base: { type: "string" };
      head: { type: "string" };
      "no-merge-base": { type: "boolean" };
      format: { type: "string" };
      "fail-on": { type: "string" };
      "allow-host": { type: "string"; multiple: true };
      "ignore-path": { type: "string"; multiple: true };
      "ignore-rule": { type: "string"; multiple: true };
      version: { type: "boolean" };
      help: { type: "boolean" };
    };
    strict: true;
    allowPositionals: false;
    tokens: true;
  }>>;

  try {
    parsed = parseArgs({
      args: [...argv],
      options: {
        base: { type: "string" },
        head: { type: "string" },
        "no-merge-base": { type: "boolean" },
        format: { type: "string" },
        "fail-on": { type: "string" },
        "allow-host": { type: "string", multiple: true },
        "ignore-path": { type: "string", multiple: true },
        "ignore-rule": { type: "string", multiple: true },
        version: { type: "boolean" },
        help: { type: "boolean" },
      },
      strict: true,
      allowPositionals: false,
      tokens: true,
    });
  } catch {
    return emitInvalidArgs(prescanJsonFormat(argv), writeStdout, writeStderr);
  }

  const optionCounts = new Map<string, number>();
  let totalOptionTokens = 0;
  for (let i = 0; i < parsed.tokens.length; i += 1) {
    const token = parsed.tokens[i]!;
    if (token.kind !== "option") continue;
    totalOptionTokens += 1;
    optionCounts.set(token.name, (optionCounts.get(token.name) ?? 0) + 1);
  }

  const helpCount = optionCounts.get("help") ?? 0;
  const versionCount = optionCounts.get("version") ?? 0;
  if (helpCount > 0 || versionCount > 0) {
    if (totalOptionTokens > 1) {
      return emitInvalidArgs(prescanJsonFormat(argv), writeStdout, writeStderr);
    }
    if (helpCount === 1) {
      writeStdout(formatCliUsage());
      return 0;
    }
    writeStdout(`${DEFAULT_TOOL_VERSION}\n`);
    return 0;
  }

  for (const name of SINGLE_VALUE_OPTIONS) {
    if ((optionCounts.get(name) ?? 0) > 1) {
      return emitInvalidArgs(prescanJsonFormat(argv), writeStdout, writeStderr);
    }
  }

  const rawFormat = parsed.values.format ?? "text";
  if (!VALID_FORMATS.has(rawFormat)) {
    writeStderr(STATIC_INVALID_FORMAT_MSG);
    return 2;
  }
  const selectedFormat = rawFormat as CliFormat;

  const validationDiagnostics: Diagnostic[] = [];

  const base = parsed.values.base;
  if (base === undefined || !validateGitRef(base)) {
    validationDiagnostics.push(
      makeErrorDiagnostic("GIT_INVALID_REF", "Invalid or missing --base git ref"),
    );
  }

  const head = parsed.values.head ?? "HEAD";
  if (!validateGitRef(head)) {
    validationDiagnostics.push(
      makeErrorDiagnostic("GIT_INVALID_REF", "Invalid --head git ref"),
    );
  }

  let failOn: FailOnLevel = "high";
  if (parsed.values["fail-on"] !== undefined) {
    const rawFailOn = parsed.values["fail-on"];
    if (VALID_FAIL_ON_LEVELS.has(rawFailOn)) {
      failOn = rawFailOn as FailOnLevel;
    } else {
      validationDiagnostics.push(
        makeErrorDiagnostic(
          "CONFIG_INVALID_FAIL_ON",
          "Invalid --fail-on threshold value",
        ),
      );
    }
  }

  const validAllowHosts: string[] = [];
  const rawAllowHosts = parsed.values["allow-host"] ?? [];
  for (let i = 0; i < rawAllowHosts.length; i += 1) {
    const res = canonicalizeAllowHost(rawAllowHosts[i]!);
    if (!res.ok) {
      validationDiagnostics.push(
        makeErrorDiagnostic(
          "CONFIG_INVALID_ALLOW_HOST",
          "Invalid --allow-host value",
        ),
      );
      continue;
    }
    validAllowHosts.push(res.hostPort);
  }

  const validIgnoreRules: string[] = [];
  const rawIgnoreRules = parsed.values["ignore-rule"] ?? [];
  for (let i = 0; i < rawIgnoreRules.length; i += 1) {
    const ruleId = rawIgnoreRules[i]!;
    if (!VALID_RULE_IDS.has(ruleId)) {
      validationDiagnostics.push(
        makeErrorDiagnostic(
          "CONFIG_INVALID_IGNORE_RULE",
          "Invalid --ignore-rule ID",
        ),
      );
      continue;
    }
    validIgnoreRules.push(ruleId);
  }

  const validIgnorePaths: string[] = [];
  const rawIgnorePaths = parsed.values["ignore-path"] ?? [];
  for (let i = 0; i < rawIgnorePaths.length; i += 1) {
    const glob = rawIgnorePaths[i]!;
    if (!isValidIgnorePathGlob(glob)) {
      validationDiagnostics.push(
        makeErrorDiagnostic(
          "CONFIG_INVALID_IGNORE_PATH",
          "Invalid --ignore-path glob pattern",
        ),
      );
      continue;
    }
    validIgnorePaths.push(glob);
  }

  const suppressions = buildSuppressions(
    validAllowHosts,
    validIgnorePaths,
    validIgnoreRules,
  );

  if (validationDiagnostics.length > 0) {
    if (selectedFormat === "json") {
      const report = buildIncompleteReport({
        baseCommit: null,
        headCommit: null,
        failOn,
        diagnostics: validationDiagnostics,
        suppressions,
      });
      writeStdout(formatJsonReport(report));
    } else {
      const sorted = dedupAndSortDiagnostics(validationDiagnostics);
      for (let i = 0; i < sorted.length; i += 1) {
        writeStderr(`Error: ${sorted[i]!.message}\n`);
      }
    }
    return 2;
  }

  try {
    const cwd = options?.cwd ?? process.cwd();
    const refRes = await resolveCliRefs({
      base: base!,
      head,
      noMergeBase: parsed.values["no-merge-base"] === true,
      cwd,
      parentEnv: env,
      ...(options?.commandRunner !== undefined
        ? { commandRunner: options.commandRunner }
        : {}),
      ...(options?.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });

    if (!refRes.ok) {
      const report = buildIncompleteReport({
        baseCommit: refRes.baseCommit,
        headCommit: refRes.headCommit,
        failOn,
        diagnostics: refRes.diagnostics,
        suppressions,
      });
      writeStdout(renderReport(report, selectedFormat));
      return 2;
    }

    const report = await scanGitCommits({
      baseCommit: refRes.baseCommit,
      headCommit: refRes.headCommit,
      cwd,
      failOn,
      allowHosts: suppressions.allowHosts,
      ignorePaths: suppressions.ignorePaths,
      ignoreRules: suppressions.ignoreRules,
      toolVersion: DEFAULT_TOOL_VERSION,
      parentEnv: env,
      ...(options?.commandRunner !== undefined
        ? { commandRunner: options.commandRunner }
        : {}),
      ...(options?.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    });

    writeStdout(renderReport(report, selectedFormat));
    return exitCodeForDecision(report.decision);
  } catch {
    if (selectedFormat === "json") {
      const report = buildIncompleteReport({
        baseCommit: null,
        headCommit: null,
        failOn,
        diagnostics: [
          makeErrorDiagnostic(
            "CLI_INTERNAL_ERROR",
            "Unexpected internal error during CLI execution",
          ),
        ],
        suppressions,
      });
      writeStdout(formatJsonReport(report));
    } else {
      writeStderr(STATIC_INTERNAL_ERROR_MSG);
    }
    return 2;
  }
}

function isMainEntrypoint(moduleUrl: string): boolean {
  const entryArg = process.argv[1];
  if (typeof entryArg !== "string" || entryArg.length === 0) {
    return false;
  }
  const resolvedEntry = path.resolve(entryArg);
  try {
    const realEntry = realpathSync(resolvedEntry);
    const realSelf = realpathSync(fileURLToPath(moduleUrl));
    return process.platform === "win32"
      ? realEntry.toLowerCase() === realSelf.toLowerCase()
      : realEntry === realSelf;
  } catch {
    return pathToFileURL(resolvedEntry).href === moduleUrl;
  }
}

if (isMainEntrypoint(import.meta.url)) {
  void runCli(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    () => {
      process.stderr.write(STATIC_INTERNAL_ERROR_MSG);
      process.exitCode = 2;
    },
  );
}
