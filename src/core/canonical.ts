import {
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_SCALAR_BYTES,
  checkScalarBytes,
} from "./limits.js";
import type {
  BinMap,
  CanonicalTreeValue,
  CanonicalUrl,
  LocalPathClassification,
  LocalPathUnsafeReason,
  SriAlgorithm,
  SriComparisonOutcome,
  SriEntry,
  SriSet,
} from "./model.js";

const DEFAULT_PORTS: ReadonlyMap<string, number> = new Map([
  ["https", 443],
  ["http", 80],
  ["git+https", 443],
  ["git+http", 80],
  ["ssh", 22],
  ["git+ssh", 22],
  ["git", 9418],
]);

const GIT_SCHEMES: ReadonlySet<string> = new Set([
  "git",
  "git+https",
  "git+http",
  "git+ssh",
  "ssh",
]);

const CASE_INSENSITIVE_GIT_HOSTS: ReadonlySet<string> = new Set([
  "github.com",
  "codeload.github.com",
  "gitlab.com",
  "bitbucket.org",
]);

const SRI_ALGORITHMS: ReadonlySet<string> = new Set([
  "sha512",
  "sha384",
  "sha256",
  "sha1",
]);

const STRONG_SRI_ALGORITHMS: ReadonlySet<SriAlgorithm> = new Set([
  "sha512",
  "sha384",
  "sha256",
]);

const FATAL_UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const DIGITS_ONLY_RE = /^\d+$/;
const DRIVE_ABSOLUTE_RE = /^[A-Za-z]:\//;
const DRIVE_RELATIVE_RE = /^[A-Za-z]:/;
const FILE_PREFIX_RE = /^file:/i;
const MAX_GLOB_WORK = 5_000_000;

export type CanonicalUrlResult =
  | { readonly ok: true; readonly value: CanonicalUrl }
  | {
      readonly ok: false;
      readonly code: "INVALID_URL" | "LIMIT_SCALAR_TOO_LARGE";
      readonly reason: string;
    };

export type CanonicalAllowHostResult =
  | { readonly ok: true; readonly hostPort: string }
  | {
      readonly ok: false;
      readonly code: "INVALID_ALLOW_HOST" | "LIMIT_SCALAR_TOO_LARGE";
      readonly reason: string;
    };

export type CanonicalSriResult =
  | { readonly ok: true; readonly value: SriSet }
  | {
      readonly ok: false;
      readonly code: "INVALID_SRI" | "LIMIT_SCALAR_TOO_LARGE";
      readonly reason: string;
    };

export type CanonicalBinResult =
  | { readonly ok: true; readonly value: BinMap }
  | {
      readonly ok: false;
      readonly code: "INVALID_BIN" | "LIMIT_SCALAR_TOO_LARGE";
      readonly reason: string;
    };

export type CanonicalTreeOptions = {
  readonly maxDepth?: number;
  readonly maxEntries?: number;
  readonly maxScalarBytes?: number;
};

export type CanonicalTreeResult =
  | {
      readonly ok: true;
      readonly tree: CanonicalTreeValue;
      readonly serialized: string;
    }
  | {
      readonly ok: false;
      readonly code:
        | "INVALID_TREE"
        | "LIMIT_DEPTH_EXCEEDED"
        | "LIMIT_ENTRIES_EXCEEDED"
        | "LIMIT_SCALAR_TOO_LARGE";
      readonly reason: string;
    };

export function compareCodePoint(a: string, b: string): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

function hasControlOrWhitespace(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

function hasLoneSurrogate(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 >= value.length) return true;
      const next = value.charCodeAt(i + 1);
      if (next < 0xdc00 || next > 0xdfff) return true;
      i += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function normalizeHostname(rawHost: string): string | null {
  if (
    rawHost.length === 0 ||
    rawHost.includes("\\") ||
    rawHost.includes("%") ||
    hasControlOrWhitespace(rawHost)
  ) {
    return null;
  }

  let parsedHost: URL;
  try {
    parsedHost = new URL(`https://${rawHost}`);
  } catch {
    return null;
  }

  if (
    parsedHost.pathname !== "/" ||
    parsedHost.search !== "" ||
    parsedHost.hash !== "" ||
    parsedHost.username !== "" ||
    parsedHost.password !== "" ||
    parsedHost.port !== ""
  ) {
    return null;
  }

  let hostname = parsedHost.hostname.toLowerCase();
  if (hostname.endsWith(".")) {
    hostname = hostname.slice(0, -1);
  }
  if (hostname.length === 0 || hostname.endsWith(".")) {
    return null;
  }
  return hostname;
}

function parsePort(portText: string, defaultPort: number): number | null {
  if (portText === "") return defaultPort;
  if (!DIGITS_ONLY_RE.test(portText)) return null;
  const parsed = Number(portText);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 65535) return null;
  return parsed;
}

function isValidQueryEncoding(search: string): boolean {
  if (search.length <= 1) return true;
  const query = search.slice(1);
  let i = 0;
  while (i < query.length) {
    if (query.charCodeAt(i) !== 0x25) {
      i += 1;
      continue;
    }
    const bytes: number[] = [];
    while (i < query.length && query.charCodeAt(i) === 0x25) {
      if (i + 2 >= query.length) return false;
      const hi = hexValue(query.charCodeAt(i + 1));
      const lo = hexValue(query.charCodeAt(i + 2));
      if (hi === -1 || lo === -1) return false;
      const byte = (hi << 4) | lo;
      if (byte === 0x00) return false;
      bytes.push(byte);
      i += 3;
    }
    try {
      FATAL_UTF8_DECODER.decode(Uint8Array.from(bytes));
    } catch {
      return false;
    }
  }
  return true;
}

function formatSortedQuery(searchParams: URLSearchParams, redactValues: boolean): string {
  const entries = [...searchParams.entries()];
  if (entries.length === 0) return "";
  entries.sort(([k1, v1], [k2, v2]) => compareCodePoint(k1, k2) || compareCodePoint(v1, v2));
  return (
    "?" +
    entries
      .map(([k, v]) =>
        redactValues
          ? `${encodeURIComponent(k)}=<redacted>`
          : `${encodeURIComponent(k)}=${encodeURIComponent(v)}`,
      )
      .join("&")
  );
}

function isValidPkgSegment(segment: string): boolean {
  if (segment.length === 0 || segment === "." || segment === "..") return false;
  if (
    segment.includes("/") ||
    segment.includes("\\") ||
    segment.includes("%") ||
    CONTROL_CHAR_RE.test(segment)
  ) {
    return false;
  }
  return true;
}

function classifyRegistryTarball(scheme: string, pathname: string): string | null {
  if (scheme !== "https" || !pathname.startsWith("/")) return null;
  const sepIdx = pathname.lastIndexOf("/-/");
  if (sepIdx <= 0) return null;

  const after = pathname.slice(sepIdx + 3);
  if (after.includes("/") || after.length <= 4 || !after.endsWith(".tgz")) return null;

  const segments = pathname.slice(1, sepIdx).split("/");
  if (segments.length === 0 || segments.some((s) => s.length === 0)) return null;

  const last = segments[segments.length - 1]!;
  if (last.startsWith("@")) {
    const lowerLast = last.toLowerCase();
    const encIdx = lowerLast.indexOf("%2f");
    if (encIdx <= 1) return null;
    if (lowerLast.indexOf("%2f", encIdx + 3) !== -1) return null;

    const scopePart = last.slice(0, encIdx);
    const namePart = last.slice(encIdx + 3);
    if (!isValidPkgSegment(scopePart) || !isValidPkgSegment(namePart) || namePart.startsWith("@")) {
      return null;
    }
    return `${scopePart}/${namePart}`;
  }

  if (segments.length >= 2) {
    const prev = segments[segments.length - 2]!;
    if (prev.startsWith("@")) {
      if (
        prev.length <= 1 ||
        !isValidPkgSegment(prev) ||
        !isValidPkgSegment(last) ||
        last.startsWith("@")
      ) {
        return null;
      }
      return `${prev}/${last}`;
    }
  }

  if (!isValidPkgSegment(last)) return null;
  return last;
}

function stripDotGit(segment: string): string {
  return segment.length > 4 && segment.endsWith(".git") ? segment.slice(0, -4) : segment;
}

function extractGitRepoKey(hostname: string, hostPort: string, pathname: string): string | null {
  const rawPath = pathname.startsWith("/") ? pathname.slice(1) : pathname;
  if (rawPath.length === 0) return null;

  if (
    hostname === "github.com" ||
    hostname === "codeload.github.com" ||
    hostname === "bitbucket.org"
  ) {
    const segs = rawPath.split("/");
    if (segs.length < 2 || segs[0]!.length === 0 || segs[1]!.length === 0) return null;
    const owner = segs[0]!.toLowerCase();
    const repo = stripDotGit(segs[1]!.toLowerCase());
    return `${hostPort}/${owner}/${repo}`;
  }

  if (hostname === "gitlab.com") {
    const sepIdx = rawPath.indexOf("/-/");
    const repoSlice = sepIdx === -1 ? rawPath : rawPath.slice(0, sepIdx);
    const segs = repoSlice.split("/");
    if (segs.length < 2 || segs.some((s) => s.length === 0)) return null;
    const lowerSegs = segs.map((s) => s.toLowerCase());
    lowerSegs[lowerSegs.length - 1] = stripDotGit(lowerSegs[lowerSegs.length - 1]!);
    return `${hostPort}/${lowerSegs.join("/")}`;
  }

  let hasNonSlash = false;
  for (let i = 0; i < rawPath.length; i += 1) {
    if (rawPath.charCodeAt(i) !== 0x2f) {
      hasNonSlash = true;
      break;
    }
  }
  if (!hasNonSlash) return null;
  const lastSlash = rawPath.lastIndexOf("/");
  const lastSeg = rawPath.slice(lastSlash + 1);
  const stripped =
    lastSeg.length > 4 && lastSeg.endsWith(".git") ? rawPath.slice(0, -4) : rawPath;
  return `${hostPort}/${stripped}`;
}

export function canonicalizeUrl(
  raw: string,
  options?: { readonly gitHosted?: boolean },
): CanonicalUrlResult {
  const sizeCheck = checkScalarBytes(raw, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  if (
    raw.length === 0 ||
    raw !== raw.trim() ||
    hasControlOrWhitespace(raw) ||
    hasLoneSurrogate(raw)
  ) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL" };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL" };
  }

  const scheme = parsed.protocol.slice(0, -1).toLowerCase();
  const defaultPort = DEFAULT_PORTS.get(scheme);
  if (defaultPort === undefined) {
    return { ok: false, code: "INVALID_URL", reason: "Unsupported URL scheme" };
  }

  if (!raw.slice(scheme.length + 1).startsWith("//")) {
    return { ok: false, code: "INVALID_URL", reason: "URL must include authority" };
  }

  const afterSlashes = raw.slice(scheme.length + 3);
  if (afterSlashes.startsWith("/") || afterSlashes.startsWith("\\")) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL authority" };
  }
  let authorityEnd = afterSlashes.length;
  for (const delim of ["/", "?", "#"]) {
    const idx = afterSlashes.indexOf(delim);
    if (idx !== -1 && idx < authorityEnd) authorityEnd = idx;
  }
  const rawAuthority = afterSlashes.slice(0, authorityEnd);
  if (rawAuthority.length === 0 || rawAuthority.includes("\\")) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL authority" };
  }
  const lastAt = rawAuthority.lastIndexOf("@");
  const rawHostPort = lastAt === -1 ? rawAuthority : rawAuthority.slice(lastAt + 1);
  if (rawHostPort.length === 0 || rawHostPort.includes("%")) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL hostname" };
  }

  let hostInput = parsed.hostname;
  if (GIT_SCHEMES.has(scheme) && hostInput.includes("%")) {
    const decodedHost = decodePercentOnce(hostInput);
    if (!decodedHost.ok) {
      return { ok: false, code: "INVALID_URL", reason: "Invalid URL hostname" };
    }
    hostInput = decodedHost.value;
  }

  const hostname = normalizeHostname(hostInput);
  if (hostname === null) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL hostname" };
  }

  const effectivePort = parsePort(parsed.port, defaultPort);
  if (effectivePort === null) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL port" };
  }

  if (!isValidQueryEncoding(parsed.search)) {
    return { ok: false, code: "INVALID_URL", reason: "Invalid URL query encoding" };
  }

  const hostPort = `${hostname}:${effectivePort}`;
  const pathQuery = `${parsed.pathname}${formatSortedQuery(parsed.searchParams, false)}`;
  const nonDefaultPort = effectivePort === defaultPort ? "" : `:${effectivePort}`;
  const redactedQuery = formatSortedQuery(parsed.searchParams, true);
  const publicUrl = `${scheme}://${hostname}${nonDefaultPort}${parsed.pathname}${redactedQuery}`;

  const registryPkg = classifyRegistryTarball(scheme, parsed.pathname);
  const isStandardRegistryTarball = registryPkg !== null;
  const isGitHosted =
    GIT_SCHEMES.has(scheme) ||
    CASE_INSENSITIVE_GIT_HOSTS.has(hostname) ||
    options?.gitHosted === true;
  const gitRepoKey = isGitHosted ? extractGitRepoKey(hostname, hostPort, parsed.pathname) : null;

  return {
    ok: true,
    value: {
      scheme,
      hostname,
      effectivePort,
      hostPort,
      pathQuery,
      publicUrl,
      registryPkg,
      isStandardRegistryTarball,
      isGitHosted,
      gitRepoKey,
    },
  };
}

export function canonicalizeAllowHost(raw: string): CanonicalAllowHostResult {
  const sizeCheck = checkScalarBytes(raw, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  if (
    raw.length === 0 ||
    raw !== raw.trim() ||
    hasLoneSurrogate(raw) ||
    raw.includes("*") ||
    raw.includes("://") ||
    raw.includes("/") ||
    raw.includes("?") ||
    raw.includes("#") ||
    raw.includes("@") ||
    raw.includes("\\") ||
    raw.includes("%") ||
    hasControlOrWhitespace(raw)
  ) {
    return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host value" };
  }

  let hostPart: string;
  let portPart = "";
  if (raw.startsWith("[")) {
    const closeIdx = raw.indexOf("]");
    if (closeIdx === -1) {
      return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid IPv6 allow-host" };
    }
    hostPart = raw.slice(0, closeIdx + 1);
    const rest = raw.slice(closeIdx + 1);
    if (rest.length > 0) {
      if (!rest.startsWith(":")) {
        return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host port" };
      }
      portPart = rest.slice(1);
      if (portPart.length === 0) {
        return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host port" };
      }
    }
  } else {
    const colonIdx = raw.indexOf(":");
    if (colonIdx !== -1) {
      if (raw.indexOf(":", colonIdx + 1) !== -1) {
        return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host format" };
      }
      hostPart = raw.slice(0, colonIdx);
      portPart = raw.slice(colonIdx + 1);
      if (portPart.length === 0) {
        return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host port" };
      }
    } else {
      hostPart = raw;
    }
  }

  const hostname = normalizeHostname(hostPart);
  if (
    hostname === null ||
    hostname.includes("*") ||
    hostname.includes("/") ||
    hostname.includes("?") ||
    hostname.includes("#") ||
    hostname.includes("@") ||
    hostname.includes("\\") ||
    hostname.includes("%") ||
    hasControlOrWhitespace(hostname)
  ) {
    return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host hostname" };
  }

  const port = parsePort(portPart, 443);
  if (port === null) {
    return { ok: false, code: "INVALID_ALLOW_HOST", reason: "Invalid allow-host port" };
  }

  return { ok: true, hostPort: `${hostname}:${port}` };
}

export function redactPublicUrl(raw: string): string {
  const canonical = canonicalizeUrl(raw);
  return canonical.ok ? canonical.value.publicUrl : "<invalid-url>";
}

function hexValue(code: number): number {
  if (code >= 0x30 && code <= 0x39) return code - 0x30;
  if (code >= 0x41 && code <= 0x46) return code - 0x37;
  if (code >= 0x61 && code <= 0x66) return code - 0x57;
  return -1;
}

type PercentDecodeResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly reason: string };

function decodePercentOnce(input: string): PercentDecodeResult {
  if (!input.includes("%")) return { ok: true, value: input };

  let out = "";
  let i = 0;
  while (i < input.length) {
    if (input.charCodeAt(i) !== 0x25) {
      out += input[i]!;
      i += 1;
      continue;
    }

    const bytes: number[] = [];
    while (i < input.length && input.charCodeAt(i) === 0x25) {
      if (i + 2 >= input.length) {
        return { ok: false, reason: "Malformed percent-encoding in local path" };
      }
      const hi = hexValue(input.charCodeAt(i + 1));
      const lo = hexValue(input.charCodeAt(i + 2));
      if (hi === -1 || lo === -1) {
        return { ok: false, reason: "Malformed percent-encoding in local path" };
      }
      const byte = (hi << 4) | lo;
      if (byte === 0x00) {
        return { ok: false, reason: "Null byte in local path" };
      }
      bytes.push(byte);
      i += 3;
    }

    let decoded: string;
    try {
      decoded = FATAL_UTF8_DECODER.decode(Uint8Array.from(bytes));
    } catch {
      return { ok: false, reason: "Invalid UTF-8 in percent-encoded local path" };
    }
    if (CONTROL_CHAR_RE.test(decoded)) {
      return { ok: false, reason: "Control character in local path" };
    }
    out += decoded;
  }

  return { ok: true, value: out };
}

function normalizeLockfileDir(lockfileDir: string): readonly string[] | null {
  if (lockfileDir.length === 0) return [];
  if (CONTROL_CHAR_RE.test(lockfileDir)) return null;
  const norm = lockfileDir.replaceAll("\\", "/");
  if (norm.startsWith("/") || DRIVE_RELATIVE_RE.test(norm)) return null;
  const stack: string[] = [];
  for (const seg of norm.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") return null;
    stack.push(seg);
  }
  if (stack.length > 0 && DRIVE_RELATIVE_RE.test(stack.join("/"))) return null;
  return stack;
}

function classifyNormalizedLocalPath(
  candidate: string,
  baseStack: readonly string[] | null,
): LocalPathClassification {
  const norm = candidate.replaceAll("\\", "/");
  if (norm.startsWith("///")) return { kind: "unsafe_escape", reason: "posix_absolute" };
  if (norm.startsWith("//")) return { kind: "unsafe_escape", reason: "unc_path" };
  if (norm.startsWith("/")) return { kind: "unsafe_escape", reason: "posix_absolute" };
  if (DRIVE_ABSOLUTE_RE.test(norm)) {
    return { kind: "unsafe_escape", reason: "windows_drive_absolute" };
  }
  if (DRIVE_RELATIVE_RE.test(norm)) {
    return { kind: "unsafe_escape", reason: "windows_drive_relative" };
  }

  if (baseStack === null) {
    return { kind: "unknown", reason: "Invalid lockfile directory" };
  }

  const stack = [...baseStack];
  for (const seg of norm.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (stack.length === 0) {
        return { kind: "unsafe_escape", reason: "escapes_repo_root" };
      }
      stack.pop();
    } else {
      stack.push(seg);
    }
  }

  const normalizedPath = stack.length === 0 ? "." : stack.join("/");
  if (DRIVE_ABSOLUTE_RE.test(normalizedPath)) {
    return { kind: "unsafe_escape", reason: "windows_drive_absolute" };
  }
  if (DRIVE_RELATIVE_RE.test(normalizedPath)) {
    return { kind: "unsafe_escape", reason: "windows_drive_relative" };
  }

  return { kind: "within_repo", normalizedPath };
}

function detectEscapeReason(
  candidate: string,
  baseStack: readonly string[] | null,
): LocalPathUnsafeReason | null {
  const res = classifyNormalizedLocalPath(candidate, baseStack);
  return res.kind === "unsafe_escape" ? res.reason : null;
}

export function canonicalizeLocalPath(
  raw: string,
  lockfileDir = "",
): LocalPathClassification {
  const sizeCheck = checkScalarBytes(raw, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { kind: "unknown", code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  if (raw.length === 0 || CONTROL_CHAR_RE.test(raw)) {
    return { kind: "unknown", reason: "Invalid local path" };
  }

  const stripped = FILE_PREFIX_RE.test(raw) ? raw.slice(5) : raw;
  if (stripped.length === 0) {
    return { kind: "unknown", reason: "Empty local path" };
  }

  const baseStack = normalizeLockfileDir(lockfileDir);

  const pass1 = decodePercentOnce(stripped);
  if (!pass1.ok) {
    const escape = detectEscapeReason(stripped, baseStack);
    return escape !== null
      ? { kind: "unsafe_escape", reason: escape }
      : { kind: "unknown", reason: pass1.reason };
  }

  const pass2 = decodePercentOnce(pass1.value);
  if (!pass2.ok) {
    const escape = detectEscapeReason(pass1.value, baseStack);
    return escape !== null
      ? { kind: "unsafe_escape", reason: escape }
      : { kind: "unknown", reason: pass2.reason };
  }

  if (pass2.value !== pass1.value) {
    const esc1 = detectEscapeReason(pass1.value, baseStack);
    const esc2 = detectEscapeReason(pass2.value, baseStack);
    if (esc1 !== null || esc2 !== null) {
      return { kind: "unsafe_escape", reason: "double_encoded_escape" };
    }
    return { kind: "unknown", reason: "Double percent-encoded local path" };
  }

  return classifyNormalizedLocalPath(pass1.value, baseStack);
}

function isBase64DataChar(code: number): boolean {
  return (
    (code >= 0x41 && code <= 0x5a) || // A-Z
    (code >= 0x61 && code <= 0x7a) || // a-z
    (code >= 0x30 && code <= 0x39) || // 0-9
    code === 0x2b || // +
    code === 0x2f // /
  );
}

function isValidSriDigest(digest: string): boolean {
  if (digest.length === 0) return false;
  let seenPad = false;
  let hasDataChar = false;
  for (let i = 0; i < digest.length; i += 1) {
    const code = digest.charCodeAt(i);
    if (code === 0x3d) {
      if (!hasDataChar) return false;
      seenPad = true;
    } else if (!seenPad && isBase64DataChar(code)) {
      hasDataChar = true;
    } else {
      return false;
    }
  }
  return hasDataChar;
}

function normalizeSriEntries(entries: SriSet): SriSet {
  const sorted = [...entries].sort(
    (a, b) => compareCodePoint(a.alg, b.alg) || compareCodePoint(a.digest, b.digest),
  );
  const deduped: SriEntry[] = [];
  for (const entry of sorted) {
    const prev = deduped[deduped.length - 1];
    if (prev !== undefined && prev.alg === entry.alg && prev.digest === entry.digest) {
      continue;
    }
    deduped.push({ alg: entry.alg, digest: entry.digest });
  }
  return deduped;
}

function isAsciiWhitespace(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0c || code === 0x0d;
}

function splitAsciiWhitespace(raw: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < raw.length) {
    while (i < raw.length && isAsciiWhitespace(raw.charCodeAt(i))) {
      i += 1;
    }
    if (i >= raw.length) break;
    const start = i;
    while (i < raw.length && !isAsciiWhitespace(raw.charCodeAt(i))) {
      i += 1;
    }
    tokens.push(raw.slice(start, i));
  }
  return tokens;
}

export function canonicalizeSriSet(raw: string): CanonicalSriResult {
  const sizeCheck = checkScalarBytes(raw, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }

  const tokens = splitAsciiWhitespace(raw);
  if (tokens.length === 0) {
    return { ok: false, code: "INVALID_SRI", reason: "Empty integrity value" };
  }
  const parsed: SriEntry[] = [];
  for (const token of tokens) {
    const dashIdx = token.indexOf("-");
    if (dashIdx <= 0) {
      return { ok: false, code: "INVALID_SRI", reason: "Malformed SRI token" };
    }
    const alg = token.slice(0, dashIdx).toLowerCase();
    if (!SRI_ALGORITHMS.has(alg)) {
      return { ok: false, code: "INVALID_SRI", reason: "Unsupported SRI algorithm" };
    }
    const digest = token.slice(dashIdx + 1);
    if (!isValidSriDigest(digest)) {
      return { ok: false, code: "INVALID_SRI", reason: "Malformed SRI digest" };
    }
    parsed.push({ alg: alg as SriAlgorithm, digest });
  }

  return { ok: true, value: normalizeSriEntries(parsed) };
}

function sriSetsEqual(a: SriSet, b: SriSet): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i]!;
    const right = b[i]!;
    if (left.alg !== right.alg || left.digest !== right.digest) return false;
  }
  return true;
}

export function compareSriSets(base: SriSet, head: SriSet): SriComparisonOutcome {
  const b = normalizeSriEntries(base);
  const h = normalizeSriEntries(head);

  if (b.length > 0 && h.length === 0) return "removed_all";
  if (sriSetsEqual(b, h)) return "identical";

  const bHasSha512 = b.some((e) => e.alg === "sha512");
  if (bHasSha512) {
    const bStrong = b.filter((e) => STRONG_SRI_ALGORITHMS.has(e.alg));
    const hStrong = h.filter((e) => STRONG_SRI_ALGORITHMS.has(e.alg));
    if (sriSetsEqual(bStrong, hStrong)) {
      const hSha1Digests = new Set(h.filter((e) => e.alg === "sha1").map((e) => e.digest));
      const bSha1 = b.filter((e) => e.alg === "sha1");
      if (bSha1.every((e) => hSha1Digests.has(e.digest)) && hSha1Digests.size > bSha1.length) {
        return "weak_append_only";
      }
    }

    if (h.length > 0 && h.every((e) => e.alg === "sha1")) {
      return "downgraded_to_sha1";
    }
  }

  return "changed";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === null || proto === Object.prototype;
}

function validateBinCommandName(name: string): boolean {
  if (name.length === 0 || name === "." || name === "..") return false;
  if (name.includes("/") || name.includes("\\") || CONTROL_CHAR_RE.test(name)) return false;
  return checkScalarBytes(name, MAX_SCALAR_BYTES).ok;
}

function stripScope(effectiveName: string): string {
  if (effectiveName.startsWith("@")) {
    const slashIdx = effectiveName.indexOf("/");
    return slashIdx === -1 ? "" : effectiveName.slice(slashIdx + 1);
  }
  return effectiveName;
}

function normalizePosixRelPath(rawPath: string): { ok: true; value: string } | { ok: false; code: "INVALID_BIN" | "LIMIT_SCALAR_TOO_LARGE"; reason: string } {
  const sizeCheck = checkScalarBytes(rawPath, MAX_SCALAR_BYTES);
  if (!sizeCheck.ok) {
    return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
  }
  if (rawPath.length === 0 || CONTROL_CHAR_RE.test(rawPath)) {
    return { ok: false, code: "INVALID_BIN", reason: "Invalid bin target path" };
  }
  const norm = rawPath.replaceAll("\\", "/");
  if (norm.startsWith("/") || DRIVE_RELATIVE_RE.test(norm)) {
    return { ok: false, code: "INVALID_BIN", reason: "Bin target path must be relative" };
  }

  const stack: string[] = [];
  for (const seg of norm.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (stack.length === 0) {
        return { ok: false, code: "INVALID_BIN", reason: "Bin target path escapes package root" };
      }
      stack.pop();
    } else {
      stack.push(seg);
    }
  }
  if (stack.length === 0) {
    return { ok: false, code: "INVALID_BIN", reason: "Bin target path cannot be empty" };
  }
  const normalized = stack.join("/");
  if (DRIVE_RELATIVE_RE.test(normalized)) {
    return { ok: false, code: "INVALID_BIN", reason: "Bin target path must be relative" };
  }
  return { ok: true, value: normalized };
}

export function canonicalizeBin(bin: unknown, effectiveName: string): CanonicalBinResult {
  const map = Object.create(null) as Record<string, string>;

  if (typeof bin === "string") {
    const cmdName = stripScope(effectiveName);
    if (!validateBinCommandName(cmdName)) {
      return { ok: false, code: "INVALID_BIN", reason: "Invalid bin command name" };
    }
    const target = normalizePosixRelPath(bin);
    if (!target.ok) return target;
    map[cmdName] = target.value;
    return { ok: true, value: map };
  }

  if (isPlainObject(bin)) {
    const keys = Object.keys(bin).sort(compareCodePoint);
    for (const key of keys) {
      if (!validateBinCommandName(key)) {
        return { ok: false, code: "INVALID_BIN", reason: "Invalid bin command name" };
      }
      const val = bin[key];
      if (typeof val !== "string") {
        return { ok: false, code: "INVALID_BIN", reason: "Bin target must be a string" };
      }
      const target = normalizePosixRelPath(val);
      if (!target.ok) return target;
      map[key] = target.value;
    }
    return { ok: true, value: map };
  }

  return { ok: false, code: "INVALID_BIN", reason: "Invalid bin field type" };
}

export function canonicalizeNestedTree(
  obj: unknown,
  options?: CanonicalTreeOptions,
): CanonicalTreeResult {
  const maxDepth = options?.maxDepth ?? MAX_DEPTH;
  const maxEntries = options?.maxEntries ?? MAX_ENTRIES;
  const maxScalarBytes = options?.maxScalarBytes ?? MAX_SCALAR_BYTES;
  const ancestors = new Set<object>();
  let entryCount = 0;

  type VisitResult =
    | { readonly ok: true; readonly tree: CanonicalTreeValue; readonly serialized: string }
    | {
        readonly ok: false;
        readonly code:
          | "INVALID_TREE"
          | "LIMIT_DEPTH_EXCEEDED"
          | "LIMIT_ENTRIES_EXCEEDED"
          | "LIMIT_SCALAR_TOO_LARGE";
        readonly reason: string;
      };

  function visit(value: unknown, depth: number): VisitResult {
    entryCount += 1;
    if (entryCount > maxEntries) {
      return {
        ok: false,
        code: "LIMIT_ENTRIES_EXCEEDED",
        reason: `Nested tree exceeds limit of ${maxEntries} entries`,
      };
    }

    if (value === null || typeof value === "boolean") {
      return { ok: true, tree: value, serialized: value === null ? "null" : String(value) };
    }

    if (typeof value === "string") {
      const sizeCheck = checkScalarBytes(value, maxScalarBytes);
      if (!sizeCheck.ok) {
        return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: sizeCheck.message };
      }
      return { ok: true, tree: value, serialized: JSON.stringify(value) };
    }

    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        return { ok: false, code: "INVALID_TREE", reason: "Non-finite number in nested tree" };
      }
      const normalized = Object.is(value, -0) ? 0 : value;
      return { ok: true, tree: normalized, serialized: String(normalized) };
    }

    if (typeof value !== "object") {
      return { ok: false, code: "INVALID_TREE", reason: "Unsupported value type in nested tree" };
    }

    if (depth >= maxDepth) {
      return {
        ok: false,
        code: "LIMIT_DEPTH_EXCEEDED",
        reason: `Nested tree exceeds maximum depth of ${maxDepth}`,
      };
    }

    if (ancestors.has(value)) {
      return { ok: false, code: "INVALID_TREE", reason: "Circular reference in nested tree" };
    }

    ancestors.add(value);
    try {
      if (Array.isArray(value)) {
        const treeArr: CanonicalTreeValue[] = [];
        const serParts: string[] = [];
        for (const item of value) {
          const child = visit(item, depth + 1);
          if (!child.ok) return child;
          treeArr.push(child.tree);
          serParts.push(child.serialized);
        }
        return { ok: true, tree: treeArr, serialized: `[${serParts.join(",")}]` };
      }

      if (value instanceof Map) {
        const pairs: Array<[string, unknown]> = [];
        for (const [k, v] of value.entries()) {
          if (typeof k !== "string") {
            return { ok: false, code: "INVALID_TREE", reason: "Non-string Map key in nested tree" };
          }
          pairs.push([k, v]);
        }
        pairs.sort(([k1], [k2]) => compareCodePoint(k1, k2));
        const treeObj = Object.create(null) as Record<string, CanonicalTreeValue>;
        const serParts: string[] = [];
        for (const [k, v] of pairs) {
          const keyCheck = checkScalarBytes(k, maxScalarBytes);
          if (!keyCheck.ok) {
            return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: keyCheck.message };
          }
          const child = visit(v, depth + 1);
          if (!child.ok) return child;
          treeObj[k] = child.tree;
          serParts.push(`${JSON.stringify(k)}:${child.serialized}`);
        }
        return { ok: true, tree: treeObj, serialized: `{${serParts.join(",")}}` };
      }

      if (isPlainObject(value)) {
        const keys = Object.keys(value).sort(compareCodePoint);
        const treeObj = Object.create(null) as Record<string, CanonicalTreeValue>;
        const serParts: string[] = [];
        for (const k of keys) {
          const keyCheck = checkScalarBytes(k, maxScalarBytes);
          if (!keyCheck.ok) {
            return { ok: false, code: "LIMIT_SCALAR_TOO_LARGE", reason: keyCheck.message };
          }
          const child = visit(value[k], depth + 1);
          if (!child.ok) return child;
          treeObj[k] = child.tree;
          serParts.push(`${JSON.stringify(k)}:${child.serialized}`);
        }
        return { ok: true, tree: treeObj, serialized: `{${serParts.join(",")}}` };
      }

      return { ok: false, code: "INVALID_TREE", reason: "Unsupported object type in nested tree" };
    } finally {
      ancestors.delete(value);
    }
  }

  return visit(obj, 0);
}

function normalizeGlobPath(input: string, convertBackslashes: boolean): readonly string[] {
  const normalized = convertBackslashes ? input.replaceAll("\\", "/") : input;
  const parts: string[] = [];
  for (const seg of normalized.split("/")) {
    if (seg === "" || seg === ".") continue;
    parts.push(seg);
  }
  return parts;
}

function matchChunkAtBudgeted(
  text: string,
  chunk: string,
  offset: number,
  budget: GlobWorkBudget,
): boolean {
  for (let i = 0; i < chunk.length; i += 1) {
    budget.remaining -= 1;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return false;
    }
    const ch = chunk.charCodeAt(i);
    if (ch !== 0x3f && ch !== text.charCodeAt(offset + i)) return false;
  }
  return true;
}

type LiteralRun = {
  readonly offset: number;
  readonly str: string;
  readonly lps: Int32Array | null;
};
type CompiledChunk = {
  readonly raw: string;
  readonly hasQmark: boolean;
  readonly runs: readonly LiteralRun[];
};
type CompiledSegment =
  | { readonly kind: "exact_literal"; readonly pattern: string; readonly minLen: number }
  | { readonly kind: "exact_qmark"; readonly pattern: string; readonly minLen: number }
  | {
      readonly kind: "wildcard";
      readonly pattern: string;
      readonly prefix: string;
      readonly suffix: string;
      readonly middleChunks: readonly CompiledChunk[];
      readonly minLen: number;
    };
type KmpCursor = {
  readonly pattern: string;
  readonly lps: Int32Array;
  textIdx: number;
  matched: number;
  lastMatch: number;
};
type GlobWorkBudget = { remaining: number; exceeded: boolean };

function buildKmpTable(pattern: string): Int32Array {
  const lps = new Int32Array(pattern.length);
  let len = 0;
  for (let i = 1; i < pattern.length; i += 1) {
    while (len > 0 && pattern.charCodeAt(i) !== pattern.charCodeAt(len)) {
      len = lps[len - 1]!;
    }
    if (pattern.charCodeAt(i) === pattern.charCodeAt(len)) {
      len += 1;
      lps[i] = len;
    }
  }
  return lps;
}

function advanceKmp(
  cursor: KmpCursor,
  text: string,
  minStart: number,
  maxStart: number,
  budget: GlobWorkBudget,
): number {
  if (minStart > maxStart || budget.exceeded) return -1;
  if (cursor.lastMatch >= minStart) {
    return cursor.lastMatch <= maxStart ? cursor.lastMatch : -1;
  }
  if (cursor.textIdx < minStart) {
    cursor.textIdx = minStart;
    cursor.matched = 0;
  } else {
    while (cursor.matched > 0 && cursor.textIdx - cursor.matched < minStart) {
      cursor.matched = cursor.lps[cursor.matched - 1]!;
    }
  }

  const pat = cursor.pattern;
  const lps = cursor.lps;
  while (cursor.textIdx < text.length) {
    if (cursor.textIdx - cursor.matched > maxStart) return -1;
    budget.remaining -= 1;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    const ch = text.charCodeAt(cursor.textIdx);
    while (cursor.matched > 0 && ch !== pat.charCodeAt(cursor.matched)) {
      cursor.matched = lps[cursor.matched - 1]!;
    }
    if (ch === pat.charCodeAt(cursor.matched)) {
      cursor.matched += 1;
      if (cursor.matched === pat.length) {
        const matchStart = cursor.textIdx + 1 - pat.length;
        cursor.textIdx += 1;
        cursor.matched = lps[cursor.matched - 1]!;
        if (matchStart >= minStart) {
          cursor.lastMatch = matchStart;
          return matchStart <= maxStart ? matchStart : -1;
        }
        continue;
      }
    }
    cursor.textIdx += 1;
  }
  return -1;
}

function extractLiteralRuns(chunk: string, buildTables: boolean): LiteralRun[] {
  const runs: LiteralRun[] = [];
  let i = 0;
  while (i < chunk.length) {
    if (chunk.charCodeAt(i) === 0x3f) {
      i += 1;
      continue;
    }
    const start = i;
    while (i < chunk.length && chunk.charCodeAt(i) !== 0x3f) {
      i += 1;
    }
    const str = chunk.slice(start, i);
    runs.push({ offset: start, str, lps: buildTables ? buildKmpTable(str) : null });
  }
  return runs;
}

function compileChunk(raw: string): CompiledChunk {
  if (!raw.includes("?")) {
    return { raw, hasQmark: false, runs: [] };
  }
  const preliminary = extractLiteralRuns(raw, false);
  if (preliminary.length >= 2 && preliminary.length <= 16) {
    const withTables = preliminary.map((r) => ({
      offset: r.offset,
      str: r.str,
      lps: buildKmpTable(r.str),
    }));
    return { raw, hasQmark: true, runs: withTables };
  }
  return { raw, hasQmark: true, runs: preliminary };
}

function compileSegment(pattern: string): CompiledSegment {
  if (!pattern.includes("*")) {
    return pattern.includes("?")
      ? { kind: "exact_qmark", pattern, minLen: pattern.length }
      : { kind: "exact_literal", pattern, minLen: pattern.length };
  }

  const chunks: string[] = [];
  let start = 0;
  for (let i = 0; i <= pattern.length; i += 1) {
    if (i === pattern.length || pattern.charCodeAt(i) === 0x2a) {
      if (i > start || chunks.length === 0) {
        chunks.push(pattern.slice(start, i));
      } else if (i === pattern.length && pattern.charCodeAt(i - 1) === 0x2a) {
        chunks.push("");
      }
      start = i + 1;
    }
  }

  const prefix = chunks[0]!;
  const suffix = chunks[chunks.length - 1]!;
  const middleChunks: CompiledChunk[] = [];
  let minLen = prefix.length + suffix.length;
  for (let i = 1; i < chunks.length - 1; i += 1) {
    const chunk = chunks[i]!;
    if (chunk.length === 0) continue;
    middleChunks.push(compileChunk(chunk));
    minLen += chunk.length;
  }

  return { kind: "wildcard", pattern, prefix, suffix, middleChunks, minLen };
}

function findCompiledChunk(
  text: string,
  compiled: CompiledChunk,
  start: number,
  maxStart: number,
  budget: GlobWorkBudget,
): number {
  if (start > maxStart || budget.exceeded) return -1;
  if (!compiled.hasQmark) {
    const idx = text.indexOf(compiled.raw, start);
    const cost =
      idx === -1
        ? Math.max(1, text.length - start)
        : Math.max(1, idx - start + compiled.raw.length);
    budget.remaining -= cost;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    return idx === -1 || idx > maxStart ? -1 : idx;
  }

  const runs = compiled.runs;
  if (runs.length === 0) return start;

  if (runs.length === 1) {
    const only = runs[0]!;
    const searchFrom = start + only.offset;
    const found = text.indexOf(only.str, searchFrom);
    const cost =
      found === -1
        ? Math.max(1, text.length - searchFrom)
        : Math.max(1, found - searchFrom + only.str.length);
    budget.remaining -= cost;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    if (found === -1) return -1;
    const pos = found - only.offset;
    return pos > maxStart ? -1 : pos;
  }

  if (runs.length <= 16) {
    let candidate = start;
    const cursors: KmpCursor[] = runs.map((run) => ({
      pattern: run.str,
      lps: run.lps!,
      textIdx: start + run.offset,
      matched: 0,
      lastMatch: -1,
    }));
    while (candidate <= maxStart) {
      let allMatch = true;
      for (let i = 0; i < cursors.length; i += 1) {
        const run = runs[i]!;
        const cursor = cursors[i]!;
        const matchStart = advanceKmp(
          cursor,
          text,
          candidate + run.offset,
          maxStart + run.offset,
          budget,
        );
        if (matchStart === -1) return -1;
        const aligned = matchStart - run.offset;
        if (aligned > candidate) {
          candidate = aligned;
          allMatch = false;
          break;
        }
      }
      if (allMatch) return candidate;
    }
    return -1;
  }

  let pivotIdx = runs.length - 1;
  let pos = start;
  while (pos <= maxStart) {
    budget.remaining -= 1;
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    const pivot = runs[pivotIdx]!;
    const searchFrom = pos + pivot.offset;
    const found = text.indexOf(pivot.str, searchFrom);
    if (found === -1) {
      budget.remaining -= Math.max(1, text.length - searchFrom);
      if (budget.remaining < 0) budget.exceeded = true;
      return -1;
    }
    budget.remaining -= Math.max(1, found - searchFrom + pivot.str.length);
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return -1;
    }
    pos = found - pivot.offset;
    if (pos > maxStart) return -1;

    let failedIdx = -1;
    for (let j = 0; j < runs.length; j += 1) {
      if (j === pivotIdx) continue;
      const run = runs[j]!;
      const runStart = pos + run.offset;
      const runStr = run.str;
      if (
        text.charCodeAt(runStart) !== runStr.charCodeAt(0) ||
        text.charCodeAt(runStart + runStr.length - 1) !== runStr.charCodeAt(runStr.length - 1)
      ) {
        failedIdx = j;
        break;
      }
      budget.remaining -= runStr.length;
      if (budget.remaining < 0) {
        budget.exceeded = true;
        return -1;
      }
      if (!text.startsWith(runStr, runStart)) {
        failedIdx = j;
        break;
      }
    }
    if (failedIdx === -1) return pos;
    pivotIdx = failedIdx;
    pos += 1;
  }
  return -1;
}

function matchCompiledSegment(
  text: string,
  seg: CompiledSegment,
  budget: GlobWorkBudget,
): boolean {
  if (budget.exceeded) return false;
  if (seg.kind === "exact_literal") {
    if (text.length !== seg.minLen) {
      budget.remaining -= 1;
      if (budget.remaining < 0) budget.exceeded = true;
      return false;
    }
    budget.remaining -= Math.max(1, seg.minLen);
    if (budget.remaining < 0) {
      budget.exceeded = true;
      return false;
    }
    return text === seg.pattern;
  }
  if (seg.kind === "exact_qmark") {
    if (text.length !== seg.minLen) {
      budget.remaining -= 1;
      if (budget.remaining < 0) budget.exceeded = true;
      return false;
    }
    return matchChunkAtBudgeted(text, seg.pattern, 0, budget);
  }
  if (text.length < seg.minLen) {
    budget.remaining -= 1;
    if (budget.remaining < 0) budget.exceeded = true;
    return false;
  }
  if (!matchChunkAtBudgeted(text, seg.prefix, 0, budget)) return false;
  const endLimit = text.length - seg.suffix.length;
  if (!matchChunkAtBudgeted(text, seg.suffix, endLimit, budget)) return false;

  let pos = seg.prefix.length;
  for (let i = 0; i < seg.middleChunks.length; i += 1) {
    const chunk = seg.middleChunks[i]!;
    const found = findCompiledChunk(text, chunk, pos, endLimit - chunk.raw.length, budget);
    if (found === -1) return false;
    pos = found + chunk.raw.length;
  }
  return true;
}

function matchBlockAt(
  fileSegs: readonly string[],
  block: readonly CompiledSegment[],
  start: number,
  budget: GlobWorkBudget,
): boolean {
  for (let i = 0; i < block.length; i += 1) {
    if (!matchCompiledSegment(fileSegs[start + i]!, block[i]!, budget)) return false;
  }
  return true;
}

function buildSegmentKmpTable(block: readonly CompiledSegment[]): Int32Array {
  const lps = new Int32Array(block.length);
  let len = 0;
  for (let i = 1; i < block.length; i += 1) {
    const cur = block[i]!.pattern;
    while (len > 0 && cur !== block[len]!.pattern) {
      len = lps[len - 1]!;
    }
    if (cur === block[len]!.pattern) {
      len += 1;
      lps[i] = len;
    }
  }
  return lps;
}

function findBlock(
  fileSegs: readonly string[],
  block: readonly CompiledSegment[],
  start: number,
  maxStart: number,
  budget: GlobWorkBudget,
): number {
  if (start > maxStart || budget.exceeded) return -1;

  let allLiteral = true;
  let anchorIdx = -1;
  let anchorLen = -1;
  for (let i = 0; i < block.length; i += 1) {
    const seg = block[i]!;
    if (seg.kind === "exact_literal") {
      if (seg.minLen >= anchorLen) {
        anchorLen = seg.minLen;
        anchorIdx = i;
      }
    } else {
      allLiteral = false;
    }
  }

  if (allLiteral) {
    const lps = buildSegmentKmpTable(block);
    const maxEndExclusive = maxStart + block.length;
    let matched = 0;
    for (let i = start; i < maxEndExclusive; i += 1) {
      budget.remaining -= 1;
      if (budget.remaining < 0) {
        budget.exceeded = true;
        return -1;
      }
      const fSeg = fileSegs[i]!;
      while (matched > 0 && fSeg !== block[matched]!.pattern) {
        matched = lps[matched - 1]!;
      }
      if (fSeg === block[matched]!.pattern) {
        matched += 1;
        if (matched === block.length) {
          return i + 1 - block.length;
        }
      }
    }
    return -1;
  }

  if (anchorIdx !== -1) {
    const anchorPat = block[anchorIdx]!.pattern;
    const anchorMax = maxStart + anchorIdx;
    for (let i = start + anchorIdx; i <= anchorMax; i += 1) {
      budget.remaining -= 1;
      if (budget.remaining < 0) {
        budget.exceeded = true;
        return -1;
      }
      if (fileSegs[i] !== anchorPat) continue;
      const candidate = i - anchorIdx;
      let ok = true;
      for (let j = 0; j < block.length; j += 1) {
        if (j === anchorIdx) continue;
        if (!matchCompiledSegment(fileSegs[candidate + j]!, block[j]!, budget)) {
          ok = false;
          break;
        }
      }
      if (ok) return candidate;
      if (budget.exceeded) return -1;
    }
    return -1;
  }

  for (let candidate = start; candidate <= maxStart; candidate += 1) {
    if (matchBlockAt(fileSegs, block, candidate, budget)) return candidate;
    if (budget.exceeded) return -1;
  }
  return -1;
}

export function matchPosixGlob(filePath: string, glob: string): boolean {
  if (
    filePath.length === 0 ||
    glob.length === 0 ||
    filePath.includes("\x00") ||
    glob.includes("\x00") ||
    !checkScalarBytes(filePath, MAX_SCALAR_BYTES).ok ||
    !checkScalarBytes(glob, MAX_SCALAR_BYTES).ok
  ) {
    return false;
  }

  const fileSegs = normalizeGlobPath(filePath, true);
  const rawGlobSegs = normalizeGlobPath(glob, false);
  if (fileSegs.length === 0 || rawGlobSegs.length === 0) return false;

  const blocks: CompiledSegment[][] = [];
  let currentBlock: CompiledSegment[] = [];
  let minTotalSegs = 0;
  let lastWasGlobstar = false;
  for (const seg of rawGlobSegs) {
    if (seg === "**") {
      if (!lastWasGlobstar) {
        blocks.push(currentBlock);
        currentBlock = [];
        lastWasGlobstar = true;
      }
    } else {
      currentBlock.push(compileSegment(seg));
      minTotalSegs += 1;
      lastWasGlobstar = false;
    }
  }
  blocks.push(currentBlock);

  if (fileSegs.length < minTotalSegs) return false;

  const budget: GlobWorkBudget = { remaining: MAX_GLOB_WORK, exceeded: false };

  if (blocks.length === 1) {
    const onlyBlock = blocks[0]!;
    if (fileSegs.length !== onlyBlock.length) return false;
    return matchBlockAt(fileSegs, onlyBlock, 0, budget);
  }

  const prefixBlock = blocks[0]!;
  const suffixBlock = blocks[blocks.length - 1]!;
  if (!matchBlockAt(fileSegs, prefixBlock, 0, budget)) return false;

  const endLimit = fileSegs.length - suffixBlock.length;
  if (!matchBlockAt(fileSegs, suffixBlock, endLimit, budget)) return false;

  const middleCount = blocks.length - 2;
  if (middleCount === 0) return true;

  const remainingAfter = new Int32Array(middleCount);
  let acc = 0;
  for (let i = middleCount - 1; i >= 0; i -= 1) {
    remainingAfter[i] = acc;
    acc += blocks[i + 1]!.length;
  }

  let pos = prefixBlock.length;
  for (let i = 0; i < middleCount; i += 1) {
    const block = blocks[i + 1]!;
    if (block.length === 0) continue;
    const maxStart = endLimit - remainingAfter[i]! - block.length;
    const found = findBlock(fileSegs, block, pos, maxStart, budget);
    if (found === -1) return false;
    pos = found + block.length;
  }

  return true;
}
