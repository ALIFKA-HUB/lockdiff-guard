import { execFile } from "node:child_process";
import {
  accessSync,
  constants as fsConstants,
  lstatSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { compareCodePoint, matchPosixGlob } from "../core/canonical.js";
import {
  BudgetTracker,
  MAX_GIT_TIMEOUT_MS,
  MAX_LOCKFILES,
  MAX_POLICY_FILES,
  MAX_TOTAL_BYTES,
  checkFileSize,
} from "../core/limits.js";
import type {
  Diagnostic,
  FileFormat,
  FileRole,
  ScannedFile,
} from "../core/model.js";

const SAFE_ENV_KEYS = [
  "PATH",
  "HOME",
  "USERPROFILE",
  "SystemRoot",
  "COMSPEC",
  "PATHEXT",
  "TEMP",
  "TMP",
] as const;

const GLOBAL_GIT_HARDENING_ARGS = [
  "--no-lazy-fetch",
  "--no-replace-objects",
  "-c",
  "core.fsmonitor=false",
] as const;

const MIN_GIT_MAJOR = 2;
const MIN_GIT_MINOR = 45;
const GIT_VERSION_RE = /^git version (\d+)\.(\d+)(?:\.(\d+))?(?:[^0-9A-Za-z]|$)/;
const UNSUPPORTED_GIT_VERSION_MESSAGE =
  "Git 2.45.0 or newer is required for offline acquisition hardening";
const VERIFIED_GIT_VERSIONS = new Map<string, boolean>();

const METADATA_MAX_BUFFER = 1024 * 1024; // 1 MiB
const DIFF_MAX_BUFFER = 16 * 1024 * 1024; // 16 MiB
const BLOB_MAX_BUFFER_SLACK = 64;
const MAX_REF_LENGTH = 4096;
const SHALLOW_CHECKOUT_MESSAGE = "Set fetch-depth: 2 (or 0) on actions/checkout";
const CLI_SHALLOW_CHECKOUT_MESSAGE =
  "Cannot reliably compute merge-base in a shallow repository; fetch full history or pass --no-merge-base";

const HEX_COMMIT_SHA_RE = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const ACTION_HEX_SHA40_RE = /^[0-9a-f]{40}$/;
const OCTAL_MODE_RE = /^[0-7]{6}$/;
const ZERO_OID_RE = /^0+$/;
const NON_NEGATIVE_INT_RE = /^(?:0|[1-9][0-9]*)$/;
const ASCII_NODE_MODULES_RE = /^node_modules$/i;

const ALLOWED_FILE_MODES: ReadonlySet<string> = new Set(["000000", "100644", "100755"]);
const ALLOWED_DIFF_STATUSES: ReadonlySet<string> = new Set(["A", "D", "M", "T"]);

type TargetSpec = {
  readonly canonicalBasename: string;
  readonly role: FileRole;
  readonly format: Exclude<FileFormat, "unknown">;
};

export function foldCaseForCollision(value: string): string {
  return value.normalize("NFC").toUpperCase().toLowerCase().toUpperCase().normalize("NFC");
}

const TARGET_SPECS: ReadonlyMap<string, TargetSpec> = new Map([
  ["PACKAGE-LOCK.JSON", { canonicalBasename: "package-lock.json", role: "lockfile", format: "npm-v3" }],
  ["PNPM-LOCK.YAML", { canonicalBasename: "pnpm-lock.yaml", role: "lockfile", format: "pnpm-v9" }],
  ["PNPM-WORKSPACE.YAML", { canonicalBasename: "pnpm-workspace.yaml", role: "policy", format: "pnpm-workspace" }],
  ["PACKAGE.JSON", { canonicalBasename: "package.json", role: "policy", format: "package-json" }],
  [".NPMRC", { canonicalBasename: ".npmrc", role: "policy", format: "npmrc" }],
]);

const FATAL_UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export type GitCommandRunner = (
  args: readonly string[],
  cwd: string,
  maxBuffer: number,
  timeoutMs: number,
) => Promise<GitCommandResult>;

export type GitExecOptions = {
  readonly timeoutMs?: number | undefined;
  readonly parentEnv?: NodeJS.ProcessEnv | undefined;
  readonly commandRunner?: GitCommandRunner | undefined;
};

export type GitCommandErrorCode =
  | "GIT_TIMEOUT"
  | "GIT_OUTPUT_TOO_LARGE"
  | "GIT_UNSUPPORTED_VERSION"
  | "GIT_COMMAND_FAILED";

export type GitCommandResult =
  | { readonly ok: true; readonly stdout: Buffer }
  | { readonly ok: false; readonly code: GitCommandErrorCode; readonly message: string };

export type ResolveCliRefsInput = GitExecOptions & {
  readonly base?: string | undefined;
  readonly head?: string | undefined;
  readonly noMergeBase?: boolean | undefined;
  readonly cwd: string;
};

export type ResolveActionRefsInput = GitExecOptions & {
  readonly eventBaseSha: string;
  readonly eventHeadSha: string;
  readonly cwd: string;
};

export type RefResolutionResult =
  | {
      readonly ok: true;
      readonly baseCommit: string;
      readonly headCommit: string;
      readonly diagnostics: readonly [];
    }
  | {
      readonly ok: false;
      readonly baseCommit: string | null;
      readonly headCommit: string | null;
      readonly diagnostics: readonly Diagnostic[];
    };

export type RawDiffStatus = "A" | "D" | "M" | "T";

export type RawDiffRecord = {
  readonly srcMode: string;
  readonly dstMode: string;
  readonly srcOid: string;
  readonly dstOid: string;
  readonly status: RawDiffStatus;
  readonly path: string;
};

export type ParseRawDiffZResult =
  | { readonly ok: true; readonly records: readonly RawDiffRecord[] }
  | { readonly ok: false; readonly diagnostic: Diagnostic };

export type GitTargetFile = {
  readonly path: string;
  readonly role: FileRole;
  readonly format: Exclude<FileFormat, "unknown">;
  readonly changeKind: "diff" | "baseline" | "deleted";
  readonly baseText: string | null;
  readonly headText: string | null;
};

export type DiscoverTargetsInput = GitExecOptions & {
  readonly baseCommit: string;
  readonly headCommit: string;
  readonly ignorePaths?: readonly string[] | undefined;
  readonly cwd: string;
};

export type DiscoverTargetsResult = {
  readonly targets: readonly GitTargetFile[];
  readonly files: readonly ScannedFile[];
  readonly diagnostics: readonly Diagnostic[];
  readonly ignoredFileCount: number;
  readonly uninspectedFileCount: number;
};

function makeErrorDiagnostic(code: string, message: string, file: string | null = null): Diagnostic {
  return { level: "error", code, file, entryKey: null, message };
}

function failedRef(
  code: string,
  message: string,
  baseCommit: string | null = null,
  headCommit: string | null = null,
): RefResolutionResult {
  return {
    ok: false,
    baseCommit,
    headCommit,
    diagnostics: [makeErrorDiagnostic(code, message)],
  };
}

function decodeFatalUtf8(buffer: Buffer): string | null {
  try {
    return FATAL_UTF8_DECODER.decode(buffer);
  } catch {
    return null;
  }
}

function decodeSingleLine(buffer: Buffer): string | null {
  const decoded = decodeFatalUtf8(buffer);
  if (decoded === null) return null;
  const trimmed = decoded.endsWith("\r\n")
    ? decoded.slice(0, -2)
    : decoded.endsWith("\n")
      ? decoded.slice(0, -1)
      : decoded;
  if (trimmed.includes("\n") || trimmed.includes("\r")) return null;
  return trimmed;
}

export function buildSafeGitEnv(parentEnv: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  const lowerFallback = new Map<string, string>();

  for (const [key, value] of Object.entries(parentEnv)) {
    if (value === undefined) continue;
    const lower = key.toLowerCase();
    if (!lowerFallback.has(lower)) {
      lowerFallback.set(lower, value);
    }
  }

  for (const canonicalKey of SAFE_ENV_KEYS) {
    if (Object.hasOwn(parentEnv, canonicalKey) && parentEnv[canonicalKey] !== undefined) {
      env[canonicalKey] = parentEnv[canonicalKey];
    } else {
      const fallback = lowerFallback.get(canonicalKey.toLowerCase());
      if (fallback !== undefined) {
        env[canonicalKey] = fallback;
      }
    }
  }

  env["LC_ALL"] = "C";
  env["GIT_CONFIG_NOSYSTEM"] = "1";
  env["GIT_TERMINAL_PROMPT"] = "0";
  return env;
}

function isValidTimeoutMs(timeoutMs: number): boolean {
  return Number.isSafeInteger(timeoutMs) && timeoutMs >= 1 && timeoutMs <= MAX_GIT_TIMEOUT_MS;
}

function tryRealpath(targetPath: string): string | null {
  try {
    return realpathSync.native(targetPath);
  } catch {
    return null;
  }
}

function normalizeWinPathForBoundary(targetPath: string): string {
  const resolved = path.win32.resolve(targetPath);
  let normalized = resolved;
  if (/^\\\\\?\\UNC\\/i.test(resolved)) {
    normalized = `\\\\${resolved.slice(8)}`;
  } else if (/^\\\\\?\\[A-Za-z]:\\/.test(resolved)) {
    normalized = resolved.slice(4);
  }
  return normalized.toUpperCase();
}

export function parseGitVersion(
  versionOutput: string,
): { readonly major: number; readonly minor: number; readonly patch: number } | null {
  const match = GIT_VERSION_RE.exec(versionOutput.trim());
  if (match === null) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = match[3] === undefined ? 0 : Number(match[3]);
  if (
    !Number.isSafeInteger(major) ||
    !Number.isSafeInteger(minor) ||
    !Number.isSafeInteger(patch)
  ) {
    return null;
  }
  return { major, minor, patch };
}

export function isSupportedGitVersion(versionOutput: string): boolean {
  const parsed = parseGitVersion(versionOutput);
  if (parsed === null) return false;
  return (
    parsed.major > MIN_GIT_MAJOR ||
    (parsed.major === MIN_GIT_MAJOR && parsed.minor >= MIN_GIT_MINOR)
  );
}

export function isPathInsideBoundary(
  candidate: string,
  boundary: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  const isWin = platform === "win32";
  const pathImpl = isWin ? path.win32 : path.posix;
  const normCand = isWin ? normalizeWinPathForBoundary(candidate) : pathImpl.resolve(candidate);
  const normBound = isWin ? normalizeWinPathForBoundary(boundary) : pathImpl.resolve(boundary);
  const rel = pathImpl.relative(normBound, normCand);
  return (
    rel === "" ||
    (rel !== ".." && !rel.startsWith(`..${pathImpl.sep}`) && !pathImpl.isAbsolute(rel))
  );
}

function isInsideAnyBoundary(
  candidate: string,
  boundaries: readonly string[],
  platform: NodeJS.Platform,
): boolean {
  return boundaries.some((boundary) => isPathInsideBoundary(candidate, boundary, platform));
}

function hasGitBoundaryMarker(dir: string, pathImpl: typeof path.posix): boolean {
  try {
    lstatSync(pathImpl.join(dir, ".git"));
    return true;
  } catch {
    // Check bare repository layout below.
  }
  try {
    return (
      statSync(pathImpl.join(dir, "HEAD")).isFile() &&
      statSync(pathImpl.join(dir, "objects")).isDirectory() &&
      statSync(pathImpl.join(dir, "refs")).isDirectory()
    );
  } catch {
    return false;
  }
}

function findCheckoutBoundaries(
  cwd: string,
  platform: NodeJS.Platform,
): readonly string[] | null {
  try {
    if (!statSync(cwd).isDirectory()) return null;
  } catch {
    return null;
  }

  const isWin = platform === "win32";
  const pathImpl = isWin ? path.win32 : path.posix;
  const cwdReal = tryRealpath(cwd);
  if (cwdReal === null) {
    return null;
  }
  const startDirs: string[] = [pathImpl.resolve(cwd)];
  if (!startDirs.includes(cwdReal)) {
    startDirs.push(cwdReal);
  }

  const boundaries = new Set<string>();
  let foundRepoRoot = false;

  for (const startDir of startDirs) {
    let cur = startDir;
    while (true) {
      if (hasGitBoundaryMarker(cur, pathImpl)) {
        const curReal = tryRealpath(cur);
        if (curReal === null) {
          return null;
        }
        foundRepoRoot = true;
        boundaries.add(cur);
        boundaries.add(curReal);
      }
      const parent = pathImpl.dirname(cur);
      if (parent === cur) break;
      cur = parent;
    }
  }

  if (!foundRepoRoot) {
    return null;
  }

  for (const startDir of startDirs) {
    boundaries.add(startDir);
  }
  return [...boundaries];
}

export function resolveTrustedGitExecutable(
  safeEnv: NodeJS.ProcessEnv,
  cwd: string,
  platform: NodeJS.Platform = process.platform,
): string | null {
  const pathVar = safeEnv["PATH"];
  if (pathVar === undefined || pathVar.length === 0) return null;

  const boundaries = findCheckoutBoundaries(cwd, platform);
  if (boundaries === null) return null;

  const isWin = platform === "win32";
  const pathImpl = isWin ? path.win32 : path.posix;
  const listSep = isWin ? ";" : ":";
  const candidates = isWin ? (["git.exe", "git.com"] as const) : (["git"] as const);

  for (const rawEntry of pathVar.split(listSep)) {
    let entry = rawEntry;
    if (isWin && entry.length >= 2 && entry.startsWith('"') && entry.endsWith('"')) {
      entry = entry.slice(1, -1);
    }
    if (entry.length === 0 || !pathImpl.isAbsolute(entry)) {
      continue;
    }

    const dirAbs = pathImpl.resolve(entry);
    if (isInsideAnyBoundary(dirAbs, boundaries, platform)) {
      continue;
    }
    const dirReal = tryRealpath(dirAbs);
    if (dirReal === null || isInsideAnyBoundary(dirReal, boundaries, platform)) {
      continue;
    }

    for (const candidateName of candidates) {
      const fullPath = pathImpl.join(dirAbs, candidateName);
      try {
        if (!statSync(fullPath).isFile()) continue;
        if (!isWin) {
          accessSync(fullPath, fsConstants.X_OK);
        }
      } catch {
        continue;
      }

      const realExe = tryRealpath(fullPath);
      if (realExe === null || isInsideAnyBoundary(realExe, boundaries, platform)) {
        continue;
      }
      return realExe;
    }
  }

  return null;
}

export async function ensureSupportedGitVersion(
  gitExecutable: string,
  cwd: string,
  timeoutMs: number,
  parentEnv?: NodeJS.ProcessEnv,
  probe: typeof execFileSafe = execFileSafe,
): Promise<GitCommandResult | null> {
  let cacheKey: string | null = null;
  try {
    const st = statSync(gitExecutable);
    cacheKey = `${gitExecutable}\0${st.mtimeMs}:${st.size}`;
    const cached = VERIFIED_GIT_VERSIONS.get(cacheKey);
    if (cached === true) return null;
    if (cached === false) {
      return {
        ok: false,
        code: "GIT_UNSUPPORTED_VERSION",
        message: UNSUPPORTED_GIT_VERSION_MESSAGE,
      };
    }
  } catch {
    return {
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Unable to inspect trusted git executable",
    };
  }

  const versionRes = await probe(
    gitExecutable,
    ["--version"],
    cwd,
    METADATA_MAX_BUFFER,
    timeoutMs,
    parentEnv,
  );
  if (!versionRes.ok) {
    return versionRes;
  }

  const line = decodeSingleLine(versionRes.stdout);
  const supported = line !== null && isSupportedGitVersion(line);
  VERIFIED_GIT_VERSIONS.set(cacheKey, supported);
  if (!supported) {
    return {
      ok: false,
      code: "GIT_UNSUPPORTED_VERSION",
      message: UNSUPPORTED_GIT_VERSION_MESSAGE,
    };
  }
  return null;
}

export function execFileSafe(
  executable: string,
  args: readonly string[],
  cwd: string,
  maxBuffer: number,
  timeoutMs: number,
  parentEnv?: NodeJS.ProcessEnv,
): Promise<GitCommandResult> {
  if (!isValidTimeoutMs(timeoutMs)) {
    return Promise.resolve({
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Invalid git command timeout",
    });
  }
  if (!Number.isSafeInteger(maxBuffer) || maxBuffer < 1) {
    return Promise.resolve({
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Invalid git output buffer limit",
    });
  }

  const env = buildSafeGitEnv(parentEnv);
  return new Promise((resolve) => {
    execFile(
      executable,
      [...args],
      {
        cwd,
        env,
        windowsHide: true,
        encoding: "buffer",
        maxBuffer,
        timeout: timeoutMs,
      },
      (error, stdout) => {
        if (error !== null) {
          const errObj = error as { readonly code?: unknown; readonly killed?: unknown };
          if (errObj.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER") {
            resolve({
              ok: false,
              code: "GIT_OUTPUT_TOO_LARGE",
              message: "Git command output exceeded maximum buffer size",
            });
            return;
          }
          if (errObj.code === "ETIMEDOUT" || errObj.killed === true) {
            resolve({
              ok: false,
              code: "GIT_TIMEOUT",
              message: "Git command timed out",
            });
            return;
          }
          resolve({
            ok: false,
            code: "GIT_COMMAND_FAILED",
            message: "Git command failed",
          });
          return;
        }
        resolve({
          ok: true,
          stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout),
        });
      },
    );
  });
}

export async function runGitCommand(
  args: readonly string[],
  cwd: string,
  maxBuffer: number,
  options?: GitExecOptions,
): Promise<GitCommandResult> {
  const timeoutMs = options?.timeoutMs ?? MAX_GIT_TIMEOUT_MS;
  if (!isValidTimeoutMs(timeoutMs)) {
    return {
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Invalid git command timeout",
    };
  }

  const finalArgs = [...GLOBAL_GIT_HARDENING_ARGS, ...args];
  if (options?.commandRunner !== undefined) {
    return options.commandRunner(finalArgs, cwd, maxBuffer, timeoutMs);
  }

  const safeEnv = buildSafeGitEnv(options?.parentEnv);
  const gitExecutable = resolveTrustedGitExecutable(safeEnv, cwd);
  if (gitExecutable === null) {
    return {
      ok: false,
      code: "GIT_COMMAND_FAILED",
      message: "Unable to locate a trusted git executable",
    };
  }

  const versionFailure = await ensureSupportedGitVersion(
    gitExecutable,
    cwd,
    timeoutMs,
    options?.parentEnv,
  );
  if (versionFailure !== null) {
    return versionFailure;
  }

  return execFileSafe(gitExecutable, finalArgs, cwd, maxBuffer, timeoutMs, options?.parentEnv);
}

export function validateGitRef(ref: string): boolean {
  if (
    ref.length === 0 ||
    ref.length > MAX_REF_LENGTH ||
    ref.startsWith("-") ||
    ref !== ref.trim() ||
    ref.includes("..") ||
    ref.includes(":") ||
    ref.includes("\\")
  ) {
    return false;
  }
  for (let i = 0; i < ref.length; i += 1) {
    const code = ref.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return false;
  }
  return true;
}

export function isHexCommitSha(value: string): boolean {
  return HEX_COMMIT_SHA_RE.test(value);
}

export function isNonZeroHexCommitSha(value: string): boolean {
  return HEX_COMMIT_SHA_RE.test(value) && !ZERO_OID_RE.test(value);
}

export function isActionHexSha40(value: string): boolean {
  return ACTION_HEX_SHA40_RE.test(value) && !ZERO_OID_RE.test(value);
}

type RevParseResult =
  | { readonly ok: true; readonly sha: string }
  | {
      readonly ok: false;
      readonly errorCode: "GIT_TIMEOUT" | "GIT_UNSUPPORTED_VERSION" | "GIT_COMMAND_FAILED";
    };

async function revParseCommit(
  ref: string,
  cwd: string,
  options?: GitExecOptions,
): Promise<RevParseResult> {
  if (!validateGitRef(ref)) {
    return { ok: false, errorCode: "GIT_COMMAND_FAILED" };
  }
  const res = await runGitCommand(
    ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`],
    cwd,
    METADATA_MAX_BUFFER,
    options,
  );
  if (!res.ok) {
    return {
      ok: false,
      errorCode:
        res.code === "GIT_TIMEOUT" || res.code === "GIT_UNSUPPORTED_VERSION"
          ? res.code
          : "GIT_COMMAND_FAILED",
    };
  }
  const sha = decodeSingleLine(res.stdout);
  if (sha === null || !isNonZeroHexCommitSha(sha)) {
    return { ok: false, errorCode: "GIT_COMMAND_FAILED" };
  }
  return { ok: true, sha };
}

async function runMergeBase(
  baseCommit: string,
  headCommit: string,
  cwd: string,
  options?: GitExecOptions,
): Promise<RevParseResult> {
  if (
    !isNonZeroHexCommitSha(baseCommit) ||
    !isNonZeroHexCommitSha(headCommit) ||
    baseCommit.length !== headCommit.length
  ) {
    return { ok: false, errorCode: "GIT_COMMAND_FAILED" };
  }
  const res = await runGitCommand(
    ["merge-base", baseCommit, headCommit],
    cwd,
    METADATA_MAX_BUFFER,
    options,
  );
  if (!res.ok) {
    return {
      ok: false,
      errorCode:
        res.code === "GIT_TIMEOUT" || res.code === "GIT_UNSUPPORTED_VERSION"
          ? res.code
          : "GIT_COMMAND_FAILED",
    };
  }
  const sha = decodeSingleLine(res.stdout);
  if (sha === null || !isNonZeroHexCommitSha(sha) || sha.length !== baseCommit.length) {
    return { ok: false, errorCode: "GIT_COMMAND_FAILED" };
  }
  return { ok: true, sha };
}

async function checkNotShallow(
  cwd: string,
  options: GitExecOptions | undefined,
  shallowMessage: string,
  baseCommit: string | null = null,
  headCommit: string | null = null,
): Promise<RefResolutionResult | null> {
  const shallowRes = await runGitCommand(
    ["rev-parse", "--is-shallow-repository"],
    cwd,
    METADATA_MAX_BUFFER,
    options,
  );
  if (!shallowRes.ok) {
    if (shallowRes.code === "GIT_TIMEOUT") {
      return failedRef(
        "GIT_TIMEOUT",
        "Git command timed out while checking repository depth",
        baseCommit,
        headCommit,
      );
    }
    if (shallowRes.code === "GIT_UNSUPPORTED_VERSION") {
      return failedRef(
        "GIT_UNSUPPORTED_VERSION",
        UNSUPPORTED_GIT_VERSION_MESSAGE,
        baseCommit,
        headCommit,
      );
    }
    return failedRef(
      "GIT_COMMAND_FAILED",
      "Unable to verify repository shallow status",
      baseCommit,
      headCommit,
    );
  }
  const shallowFlag = decodeSingleLine(shallowRes.stdout);
  if (shallowFlag === "true") {
    return failedRef("GIT_SHALLOW_CHECKOUT", shallowMessage, baseCommit, headCommit);
  }
  if (shallowFlag !== "false") {
    return failedRef(
      "GIT_COMMAND_FAILED",
      "Git returned malformed shallow-repository status",
      baseCommit,
      headCommit,
    );
  }
  return null;
}

function mapGitError(
  errorCode: "GIT_TIMEOUT" | "GIT_UNSUPPORTED_VERSION" | "GIT_COMMAND_FAILED",
  timeoutMessage: string,
  fallbackCode: string,
  fallbackMessage: string,
  baseCommit: string | null = null,
  headCommit: string | null = null,
): RefResolutionResult {
  if (errorCode === "GIT_TIMEOUT") {
    return failedRef("GIT_TIMEOUT", timeoutMessage, baseCommit, headCommit);
  }
  if (errorCode === "GIT_UNSUPPORTED_VERSION") {
    return failedRef(
      "GIT_UNSUPPORTED_VERSION",
      UNSUPPORTED_GIT_VERSION_MESSAGE,
      baseCommit,
      headCommit,
    );
  }
  return failedRef(fallbackCode, fallbackMessage, baseCommit, headCommit);
}

export async function resolveCliRefs(input: ResolveCliRefsInput): Promise<RefResolutionResult> {
  if (input.base === undefined || !validateGitRef(input.base)) {
    return failedRef("GIT_INVALID_REF", "Invalid or missing base git ref");
  }

  const headRef = input.head ?? "HEAD";
  if (!validateGitRef(headRef)) {
    return failedRef("GIT_INVALID_REF", "Invalid head git ref");
  }

  const baseResolved = await revParseCommit(input.base, input.cwd, input);
  if (!baseResolved.ok) {
    return mapGitError(
      baseResolved.errorCode,
      "Git command timed out while resolving base ref",
      "GIT_REF_NOT_FOUND",
      "Unable to resolve base git ref as a commit",
    );
  }

  const headResolved = await revParseCommit(headRef, input.cwd, input);
  if (!headResolved.ok) {
    return mapGitError(
      headResolved.errorCode,
      "Git command timed out while resolving head ref",
      "GIT_REF_NOT_FOUND",
      "Unable to resolve head git ref as a commit",
      baseResolved.sha,
    );
  }

  if (baseResolved.sha.length !== headResolved.sha.length) {
    return failedRef(
      "GIT_COMMAND_FAILED",
      "Git returned incompatible commit object ID widths",
      baseResolved.sha,
      headResolved.sha,
    );
  }

  if (input.noMergeBase === true) {
    return {
      ok: true,
      baseCommit: baseResolved.sha,
      headCommit: headResolved.sha,
      diagnostics: [],
    };
  }

  // Shallow repositories can return an incorrect ancestor from merge-base.
  const shallowFailure = await checkNotShallow(
    input.cwd,
    input,
    CLI_SHALLOW_CHECKOUT_MESSAGE,
    baseResolved.sha,
    headResolved.sha,
  );
  if (shallowFailure !== null) {
    return shallowFailure;
  }

  const mergeBase = await runMergeBase(baseResolved.sha, headResolved.sha, input.cwd, input);
  if (!mergeBase.ok) {
    return mapGitError(
      mergeBase.errorCode,
      "Git command timed out while computing merge-base",
      "GIT_MERGE_BASE_FAILED",
      "Unable to compute merge-base between base and head commits",
      baseResolved.sha,
      headResolved.sha,
    );
  }

  return {
    ok: true,
    baseCommit: mergeBase.sha,
    headCommit: headResolved.sha,
    diagnostics: [],
  };
}

export async function resolveActionRefs(
  input: ResolveActionRefsInput,
): Promise<RefResolutionResult> {
  if (!isActionHexSha40(input.eventBaseSha) || !isActionHexSha40(input.eventHeadSha)) {
    return failedRef("GIT_INVALID_REF", "Invalid pull request commit SHA");
  }

  const revList = await runGitCommand(
    ["rev-list", "--parents", "-n", "1", "HEAD", "--"],
    input.cwd,
    METADATA_MAX_BUFFER,
    input,
  );
  if (!revList.ok) {
    if (revList.code === "GIT_TIMEOUT") {
      return failedRef("GIT_TIMEOUT", "Git command timed out while inspecting HEAD");
    }
    if (revList.code === "GIT_UNSUPPORTED_VERSION") {
      return failedRef("GIT_UNSUPPORTED_VERSION", UNSUPPORTED_GIT_VERSION_MESSAGE);
    }
    return failedRef("GIT_COMMAND_FAILED", "Unable to inspect HEAD commit");
  }

  const line = decodeSingleLine(revList.stdout);
  const tokens = line === null || line.length === 0 ? [] : line.split(" ");
  if (tokens.length === 0 || !tokens.every(isActionHexSha40)) {
    return failedRef("GIT_COMMAND_FAILED", "Git returned malformed HEAD parent metadata");
  }

  if (
    tokens.length === 3 &&
    tokens[1] === input.eventBaseSha &&
    tokens[2] === input.eventHeadSha
  ) {
    const parentCheck = await revParseCommit(tokens[1], input.cwd, input);
    if (!parentCheck.ok || parentCheck.sha !== tokens[1]) {
      return mapGitError(
        parentCheck.ok ? "GIT_COMMAND_FAILED" : parentCheck.errorCode,
        "Git command timed out while verifying base commit",
        "GIT_SHALLOW_CHECKOUT",
        SHALLOW_CHECKOUT_MESSAGE,
      );
    }
    const eventHeadCheck = await revParseCommit(tokens[2], input.cwd, input);
    if (!eventHeadCheck.ok || eventHeadCheck.sha !== tokens[2]) {
      return mapGitError(
        eventHeadCheck.ok ? "GIT_COMMAND_FAILED" : eventHeadCheck.errorCode,
        "Git command timed out while verifying PR head commit",
        "GIT_SHALLOW_CHECKOUT",
        SHALLOW_CHECKOUT_MESSAGE,
      );
    }
    const headCheck = await revParseCommit(tokens[0]!, input.cwd, input);
    if (!headCheck.ok || headCheck.sha !== tokens[0]) {
      return mapGitError(
        headCheck.ok ? "GIT_COMMAND_FAILED" : headCheck.errorCode,
        "Git command timed out while verifying HEAD commit",
        "GIT_SHALLOW_CHECKOUT",
        SHALLOW_CHECKOUT_MESSAGE,
      );
    }
    return {
      ok: true,
      baseCommit: parentCheck.sha,
      headCommit: headCheck.sha,
      diagnostics: [],
    };
  }

  // Fallback requires complete non-shallow history (fetch-depth: 0) to prevent wrong merge-base.
  const shallowFailure = await checkNotShallow(input.cwd, input, SHALLOW_CHECKOUT_MESSAGE);
  if (shallowFailure !== null) {
    return shallowFailure;
  }

  const baseExists = await revParseCommit(input.eventBaseSha, input.cwd, input);
  if (!baseExists.ok || baseExists.sha !== input.eventBaseSha) {
    return mapGitError(
      baseExists.ok ? "GIT_COMMAND_FAILED" : baseExists.errorCode,
      "Git command timed out while verifying base commit",
      "GIT_SHALLOW_CHECKOUT",
      SHALLOW_CHECKOUT_MESSAGE,
    );
  }
  const headExists = await revParseCommit(input.eventHeadSha, input.cwd, input);
  if (!headExists.ok || headExists.sha !== input.eventHeadSha) {
    return mapGitError(
      headExists.ok ? "GIT_COMMAND_FAILED" : headExists.errorCode,
      "Git command timed out while verifying head commit",
      "GIT_SHALLOW_CHECKOUT",
      SHALLOW_CHECKOUT_MESSAGE,
    );
  }
  const mergeBase = await runMergeBase(baseExists.sha, headExists.sha, input.cwd, input);
  if (!mergeBase.ok || !isActionHexSha40(mergeBase.sha)) {
    return mapGitError(
      mergeBase.ok ? "GIT_COMMAND_FAILED" : mergeBase.errorCode,
      "Git command timed out while computing merge-base",
      "GIT_SHALLOW_CHECKOUT",
      SHALLOW_CHECKOUT_MESSAGE,
    );
  }
  return {
    ok: true,
    baseCommit: mergeBase.sha,
    headCommit: headExists.sha,
    diagnostics: [],
  };
}

function isValidDiffPath(filePath: string): boolean {
  if (filePath.length === 0 || filePath.startsWith("/") || filePath.endsWith("/")) {
    return false;
  }
  const segments = filePath.split("/");
  return segments.every((seg) => seg.length > 0 && seg !== "." && seg !== "..");
}

function malformedDiffResult(message: string): ParseRawDiffZResult {
  return {
    ok: false,
    diagnostic: makeErrorDiagnostic("GIT_MALFORMED_DIFF_RECORD", message),
  };
}

export function parseRawDiffZ(rawBuffer: Buffer): ParseRawDiffZResult {
  if (rawBuffer.byteLength === 0) {
    return { ok: true, records: [] };
  }

  const decoded = decodeFatalUtf8(rawBuffer);
  if (decoded === null) {
    return malformedDiffResult("Git diff output contains invalid UTF-8");
  }
  if (!decoded.endsWith("\0")) {
    return malformedDiffResult("Git diff output is truncated");
  }

  const tokens = decoded.slice(0, -1).split("\0");
  if (tokens.length % 2 !== 0) {
    return malformedDiffResult("Git diff output has an odd number of NUL-delimited fields");
  }

  const records: RawDiffRecord[] = [];
  const seenPaths = new Set<string>();
  let expectedOidLength: number | null = null;

  for (let i = 0; i < tokens.length; i += 2) {
    const meta = tokens[i]!;
    const filePath = tokens[i + 1]!;

    if (!meta.startsWith(":")) {
      return malformedDiffResult("Git diff metadata record is missing leading colon");
    }
    const fields = meta.slice(1).split(" ");
    if (fields.length !== 5) {
      return malformedDiffResult("Git diff metadata record has unexpected field count");
    }

    const [srcMode, dstMode, srcOid, dstOid, status] = fields as [
      string,
      string,
      string,
      string,
      string,
    ];

    if (!OCTAL_MODE_RE.test(srcMode) || !OCTAL_MODE_RE.test(dstMode)) {
      return malformedDiffResult("Git diff record contains invalid file mode");
    }
    if (
      !isHexCommitSha(srcOid) ||
      !isHexCommitSha(dstOid) ||
      srcOid.length !== dstOid.length
    ) {
      return malformedDiffResult("Git diff record contains invalid object ID");
    }
    if (expectedOidLength === null) {
      expectedOidLength = srcOid.length;
    } else if (srcOid.length !== expectedOidLength) {
      return malformedDiffResult("Git diff stream mixes incompatible object ID lengths");
    }
    if (!ALLOWED_DIFF_STATUSES.has(status)) {
      return malformedDiffResult("Git diff record contains unsupported status code");
    }

    const srcAbsent = srcMode === "000000";
    const dstAbsent = dstMode === "000000";
    if (
      (status === "A" && (!srcAbsent || dstAbsent)) ||
      (status === "D" && (!dstAbsent || srcAbsent)) ||
      ((status === "M" || status === "T") && (srcAbsent || dstAbsent))
    ) {
      return malformedDiffResult("Git diff record has inconsistent mode and status");
    }
    if (status === "M" && srcMode.slice(0, 3) !== dstMode.slice(0, 3)) {
      return malformedDiffResult("Git diff record has inconsistent mode transition for status M");
    }
    if (status === "M" && srcMode === dstMode && srcOid === dstOid) {
      return malformedDiffResult("Git diff record with status M has identical mode and object ID");
    }
    if (status === "T" && srcMode.slice(0, 3) === dstMode.slice(0, 3)) {
      return malformedDiffResult("Git diff record has inconsistent mode transition for status T");
    }
    if (srcAbsent !== ZERO_OID_RE.test(srcOid) || dstAbsent !== ZERO_OID_RE.test(dstOid)) {
      return malformedDiffResult("Git diff record has inconsistent mode and object ID");
    }
    if (!isValidDiffPath(filePath)) {
      return malformedDiffResult("Git diff record contains invalid repository path");
    }
    if (seenPaths.has(filePath)) {
      return malformedDiffResult("Git diff output contains duplicate repository paths");
    }
    seenPaths.add(filePath);

    records.push({
      srcMode,
      dstMode,
      srcOid,
      dstOid,
      status: status as RawDiffStatus,
      path: filePath,
    });
  }

  records.sort((a, b) => compareCodePoint(a.path, b.path));
  return { ok: true, records };
}

type ReadBlobResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly diagnostic: Diagnostic; readonly budgetExceeded?: true };

async function readGitBlob(
  oid: string,
  filePath: string,
  cwd: string,
  budget: BudgetTracker,
  options?: GitExecOptions,
): Promise<ReadBlobResult> {
  const sizeRes = await runGitCommand(
    ["cat-file", "-s", oid],
    cwd,
    METADATA_MAX_BUFFER,
    options,
  );
  if (!sizeRes.ok) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(sizeRes.code, sizeRes.message, filePath),
    };
  }

  const sizeLine = decodeSingleLine(sizeRes.stdout);
  if (sizeLine === null || !NON_NEGATIVE_INT_RE.test(sizeLine)) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "GIT_COMMAND_FAILED",
        "Git returned an invalid blob size",
        filePath,
      ),
    };
  }
  const expectedSize = Number(sizeLine);
  if (!Number.isSafeInteger(expectedSize) || expectedSize < 0) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "GIT_COMMAND_FAILED",
        "Git returned an unsafe blob size",
        filePath,
      ),
    };
  }

  const fileSizeCheck = checkFileSize(expectedSize);
  if (!fileSizeCheck.ok) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(fileSizeCheck.code, fileSizeCheck.message, filePath),
    };
  }

  const budgetCheck = budget.consumeBytes(expectedSize);
  if (!budgetCheck.ok) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(budgetCheck.code, budgetCheck.message, filePath),
      budgetExceeded: true,
    };
  }

  const blobRes = await runGitCommand(
    ["cat-file", "blob", oid],
    cwd,
    expectedSize + BLOB_MAX_BUFFER_SLACK,
    options,
  );
  if (!blobRes.ok) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(blobRes.code, blobRes.message, filePath),
    };
  }

  if (blobRes.stdout.byteLength !== expectedSize) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "GIT_BLOB_SIZE_MISMATCH",
        "Git blob length did not match reported object size",
        filePath,
      ),
    };
  }

  if (blobRes.stdout.includes(0x00)) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "BLOB_CONTAINS_NUL",
        "Target file blob contains a NUL byte",
        filePath,
      ),
    };
  }

  const text = decodeFatalUtf8(blobRes.stdout);
  if (text === null) {
    return {
      ok: false,
      diagnostic: makeErrorDiagnostic(
        "BLOB_INVALID_UTF8",
        "Target file blob is not valid UTF-8",
        filePath,
      ),
    };
  }

  return { ok: true, text };
}

type DiscoveredRecord = {
  readonly record: RawDiffRecord;
  readonly basename: string;
  readonly spec: TargetSpec;
  readonly isIgnored: boolean;
  readonly hasBackslash: boolean;
};

type FoldedGroupStats = {
  count: number;
  hasNonIgnored: boolean;
};

function getChangeKind(record: RawDiffRecord): "diff" | "baseline" | "deleted" {
  if (record.srcMode === "000000") return "baseline";
  if (record.dstMode === "000000") return "deleted";
  return "diff";
}

function compareScannedFiles(a: ScannedFile, b: ScannedFile): -1 | 0 | 1 {
  return (
    compareCodePoint(a.path, b.path) ||
    compareCodePoint(a.role, b.role) ||
    compareCodePoint(a.changeKind, b.changeKind)
  );
}

export async function discoverAndReadTargets(
  input: DiscoverTargetsInput,
): Promise<DiscoverTargetsResult> {
  if (
    !isNonZeroHexCommitSha(input.baseCommit) ||
    !isNonZeroHexCommitSha(input.headCommit) ||
    input.baseCommit.length !== input.headCommit.length
  ) {
    return {
      targets: [],
      files: [],
      diagnostics: [
        makeErrorDiagnostic("GIT_INVALID_REF", "Invalid commit SHA for git diff"),
      ],
      ignoredFileCount: 0,
      uninspectedFileCount: 0,
    };
  }

  const diffRes = await runGitCommand(
    [
      "diff",
      "--raw",
      "-z",
      "--no-abbrev",
      "--no-renames",
      "--no-ext-diff",
      "--no-textconv",
      "--no-relative",
      "--ignore-submodules=none",
      input.baseCommit,
      input.headCommit,
      "--",
    ],
    input.cwd,
    DIFF_MAX_BUFFER,
    input,
  );
  if (!diffRes.ok) {
    return {
      targets: [],
      files: [],
      diagnostics: [makeErrorDiagnostic(diffRes.code, diffRes.message)],
      ignoredFileCount: 0,
      uninspectedFileCount: 0,
    };
  }

  const parsed = parseRawDiffZ(diffRes.stdout);
  if (!parsed.ok) {
    return {
      targets: [],
      files: [],
      diagnostics: [parsed.diagnostic],
      ignoredFileCount: 0,
      uninspectedFileCount: 0,
    };
  }
  if (parsed.records.length > 0 && parsed.records[0]!.srcOid.length !== input.baseCommit.length) {
    return {
      targets: [],
      files: [],
      diagnostics: [
        makeErrorDiagnostic(
          "GIT_MALFORMED_DIFF_RECORD",
          "Git diff record object ID width does not match commit object ID width",
        ),
      ],
      ignoredFileCount: 0,
      uninspectedFileCount: 0,
    };
  }

  const ignorePaths = input.ignorePaths ?? [];
  const discovered: DiscoveredRecord[] = [];
  const foldedGroupStats = new Map<string, FoldedGroupStats>();

  for (const record of parsed.records) {
    const slashSegments = record.path.split("/");
    if (slashSegments.some((seg) => ASCII_NODE_MODULES_RE.test(seg))) {
      continue;
    }

    const hasBackslash = record.path.includes("\\");
    let basename = slashSegments[slashSegments.length - 1]!;
    let spec = TARGET_SPECS.get(foldCaseForCollision(basename));

    if (spec === undefined && hasBackslash) {
      const winSegments = record.path.split(/[\\/]/);
      const winBasename = winSegments[winSegments.length - 1]!;
      const winSpec = TARGET_SPECS.get(foldCaseForCollision(winBasename));
      if (winSpec !== undefined) {
        spec = winSpec;
        basename = winBasename;
      }
    }
    if (spec === undefined) {
      continue;
    }

    const isIgnored = hasBackslash
      ? false
      : ignorePaths.some((glob) => matchPosixGlob(record.path, glob));
    discovered.push({ record, basename, spec, isIgnored, hasBackslash });

    const foldedPath = foldCaseForCollision(record.path);
    const stats = foldedGroupStats.get(foldedPath);
    if (stats === undefined) {
      foldedGroupStats.set(foldedPath, { count: 1, hasNonIgnored: !isIgnored });
    } else {
      stats.count += 1;
      if (!isIgnored) {
        stats.hasNonIgnored = true;
      }
    }
  }

  const targets: GitTargetFile[] = [];
  const files: ScannedFile[] = [];
  const diagnostics: Diagnostic[] = [];
  const budget = new BudgetTracker();
  let ignoredFileCount = 0;
  let lockfilesCapped = false;
  let policyFilesCapped = false;
  let bytesBudgetExceeded = false;
  let lockfileCapFile: string | null = null;
  let policyCapFile: string | null = null;
  let byteCapFile: string | null = null;
  let uninspectedLockfiles = 0;
  let uninspectedPolicies = 0;
  let uninspectedByteBudgetFiles = 0;

  for (const entry of discovered) {
    const { record, basename, spec, isIgnored, hasBackslash } = entry;
    const stats = foldedGroupStats.get(foldCaseForCollision(record.path))!;

    if (isIgnored && !stats.hasNonIgnored) {
      files.push({
        path: record.path,
        role: spec.role,
        format: spec.format,
        changeKind: "ignored",
      });
      ignoredFileCount += 1;
      continue;
    }

    const changeKind = getChangeKind(record);
    const isUnsafeMode =
      !ALLOWED_FILE_MODES.has(record.srcMode) || !ALLOWED_FILE_MODES.has(record.dstMode);
    const isNonCanonical = basename !== spec.canonicalBasename;
    const isColliding = stats.count > 1;

    if (hasBackslash) {
      diagnostics.push(
        makeErrorDiagnostic(
          "GIT_UNSAFE_PATH",
          "Target path contains literal backslash character",
          record.path,
        ),
      );
    }
    if (isUnsafeMode) {
      diagnostics.push(
        makeErrorDiagnostic(
          "GIT_UNSAFE_FILE_MODE",
          `Unsupported git file mode (${record.srcMode} -> ${record.dstMode})`,
          record.path,
        ),
      );
    }
    if (isNonCanonical || isColliding) {
      diagnostics.push(
        makeErrorDiagnostic(
          "GIT_AMBIGUOUS_PATH_CASING",
          "Target path has non-canonical or colliding casing",
          record.path,
        ),
      );
    }
    if (hasBackslash || isUnsafeMode || isNonCanonical || isColliding) {
      files.push({
        path: record.path,
        role: spec.role,
        format: "unknown",
        changeKind,
      });
      continue;
    }

    if (spec.role === "lockfile") {
      if (lockfilesCapped) {
        uninspectedLockfiles += 1;
        continue;
      }
      const cap = budget.consumeLockfile();
      if (!cap.ok) {
        lockfilesCapped = true;
        lockfileCapFile = record.path;
        uninspectedLockfiles += 1;
        continue;
      }
    } else {
      if (policyFilesCapped) {
        uninspectedPolicies += 1;
        continue;
      }
      const cap = budget.consumePolicyFile();
      if (!cap.ok) {
        policyFilesCapped = true;
        policyCapFile = record.path;
        uninspectedPolicies += 1;
        continue;
      }
    }

    if (spec.role === "lockfile" && record.dstMode === "000000") {
      files.push({
        path: record.path,
        role: "lockfile",
        format: spec.format,
        changeKind: "deleted",
      });
      continue;
    }

    if (bytesBudgetExceeded) {
      uninspectedByteBudgetFiles += 1;
      continue;
    }

    if (spec.role === "policy" && record.dstMode === "000000") {
      const baseBlob = await readGitBlob(record.srcOid, record.path, input.cwd, budget, input);
      if (!baseBlob.ok) {
        if (baseBlob.budgetExceeded === true) {
          bytesBudgetExceeded = true;
          byteCapFile = record.path;
          uninspectedByteBudgetFiles += 1;
        } else {
          files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
          diagnostics.push(baseBlob.diagnostic);
        }
        continue;
      }
      files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
      targets.push({
        path: record.path,
        role: "policy",
        format: spec.format,
        changeKind: "deleted",
        baseText: baseBlob.text,
        headText: null,
      });
      continue;
    }

    if (record.srcMode === "000000") {
      const headBlob = await readGitBlob(record.dstOid, record.path, input.cwd, budget, input);
      if (!headBlob.ok) {
        if (headBlob.budgetExceeded === true) {
          bytesBudgetExceeded = true;
          byteCapFile = record.path;
          uninspectedByteBudgetFiles += 1;
        } else {
          files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
          diagnostics.push(headBlob.diagnostic);
        }
        continue;
      }
      files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
      targets.push({
        path: record.path,
        role: spec.role,
        format: spec.format,
        changeKind: "baseline",
        baseText: null,
        headText: headBlob.text,
      });
      continue;
    }

    const baseBlob = await readGitBlob(record.srcOid, record.path, input.cwd, budget, input);
    if (!baseBlob.ok) {
      if (baseBlob.budgetExceeded === true) {
        bytesBudgetExceeded = true;
        byteCapFile = record.path;
        uninspectedByteBudgetFiles += 1;
      } else {
        files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
        diagnostics.push(baseBlob.diagnostic);
      }
      continue;
    }
    const headBlob = await readGitBlob(record.dstOid, record.path, input.cwd, budget, input);
    if (!headBlob.ok) {
      if (headBlob.budgetExceeded === true) {
        bytesBudgetExceeded = true;
        byteCapFile = record.path;
        uninspectedByteBudgetFiles += 1;
      } else {
        files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
        diagnostics.push(headBlob.diagnostic);
      }
      continue;
    }
    files.push({ path: record.path, role: spec.role, format: spec.format, changeKind });
    targets.push({
      path: record.path,
      role: spec.role,
      format: spec.format,
      changeKind: "diff",
      baseText: baseBlob.text,
      headText: headBlob.text,
    });
  }

  if (lockfilesCapped) {
    diagnostics.push(
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate lockfile limit of ${MAX_LOCKFILES} exceeded; ${uninspectedLockfiles} remaining lockfile(s) not inspected`,
        lockfileCapFile,
      ),
    );
  }
  if (policyFilesCapped) {
    diagnostics.push(
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate policy file limit of ${MAX_POLICY_FILES} exceeded; ${uninspectedPolicies} remaining policy file(s) not inspected`,
        policyCapFile,
      ),
    );
  }
  if (bytesBudgetExceeded) {
    diagnostics.push(
      makeErrorDiagnostic(
        "LIMIT_AGGREGATE_EXCEEDED",
        `Aggregate byte budget of ${MAX_TOTAL_BYTES} bytes exceeded; ${uninspectedByteBudgetFiles} remaining target file(s) not inspected`,
        byteCapFile,
      ),
    );
  }

  files.sort(compareScannedFiles);
  targets.sort((a, b) => compareCodePoint(a.path, b.path));

  return {
    targets,
    files,
    diagnostics,
    ignoredFileCount,
    uninspectedFileCount: uninspectedLockfiles + uninspectedPolicies + uninspectedByteBudgetFiles,
  };
}
