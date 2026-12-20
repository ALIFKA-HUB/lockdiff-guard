import { createHash } from "node:crypto";
import {
  canonicalizeNestedTree,
  canonicalizeUrl,
  compareCodePoint,
} from "../core/canonical.js";
import {
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_FILE_BYTES,
  MAX_SCALAR_BYTES,
  checkFileSize,
  checkScalarBytes,
} from "../core/limits.js";
import {
  DIAGNOSTIC_LEVEL_RANK,
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  type CanonicalTreeValue,
  type CanonicalUrl,
  type Diagnostic,
  type Evidence,
  type NpmrcPolicySnapshot,
  type PackageJsonPolicySnapshot,
  type PatchedDependencyEntry,
  type PnpmWorkspacePolicySnapshot,
  type PolicyDelta,
} from "../core/model.js";
import {
  isSafeObject,
  parseSafeJson,
  parseSafeYaml,
  type ParseOptions,
  type SafeParsedObject,
  type SafeParsedValue,
} from "./parse.js";

export type PolicyFormat = "npmrc" | "pnpm-workspace" | "package-json";

type ResolvedPolicyLimits = {
  readonly maxFileBytes: number;
  readonly maxDepth: number;
  readonly maxEntries: number;
  readonly maxScalarBytes: number;
};

type SafeError = {
  readonly code: string;
  readonly reason: string;
};

type ParsedPolicyDoc =
  | { readonly ok: true; readonly root: SafeParsedObject }
  | { readonly ok: false; readonly diagnostic: Diagnostic };

type ParsedNpmrcLine =
  | { readonly kind: "bare"; readonly key: string }
  | { readonly kind: "assign"; readonly key: string; readonly rawVal: string }
  | { readonly kind: "unbalanced_key"; readonly raw: string }
  | { readonly kind: "malformed_key"; readonly raw: string };

type ParsedNpmrcRegistry =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly code: "NPMRC_INVALID_REGISTRY_URL" | "NPMRC_ENV_INTERPOLATION" };

type ParsedNpmrcValue =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false };

const SCOPED_REGISTRY_LOOSE_RE = /^@([^:\s/]+):registry$/i;
const VALID_NPM_SCOPE_RE = /^@[a-z0-9._~-]+$/;
const DISALLOWED_QUERY_CHAR_RE =
  /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Default_Ignorable_Code_Point}]/u;
const QUERY_NON_VISIBLE_RE = /[\p{White_Space}\p{Z}]/gu;
const HAS_VISIBLE_ALNUM_RE = /[\p{L}\p{N}]/u;

const PNPM_WORKSPACE_FIELDS = [
  "allowBuilds",
  "onlyBuiltDependencies",
  "ignoredBuiltDependencies",
  "dangerouslyAllowAllBuilds",
  "trustPolicy",
  "trustPolicyExclude",
  "minimumReleaseAge",
  "overrides",
  "patchedDependencies",
] as const;

function isNonNegativeSafeInt(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function resolvePolicyLimits(
  options: ParseOptions | undefined,
  file: string,
):
  | { readonly ok: true; readonly limits: ResolvedPolicyLimits }
  | { readonly ok: false; readonly diagnostic: Diagnostic } {
  const maxFileBytes = options?.maxFileBytes ?? MAX_FILE_BYTES;
  const maxDepth = options?.maxDepth ?? MAX_DEPTH;
  const maxEntries = options?.maxEntries ?? MAX_ENTRIES;
  const maxScalarBytes = options?.maxScalarBytes ?? MAX_SCALAR_BYTES;

  if (
    !isNonNegativeSafeInt(maxFileBytes) ||
    !isNonNegativeSafeInt(maxEntries) ||
    !isNonNegativeSafeInt(maxScalarBytes) ||
    !Number.isSafeInteger(maxDepth) ||
    maxDepth < 1
  ) {
    return {
      ok: false,
      diagnostic: makeDiagnostic("PARSE_INVALID_OPTIONS", file, null, "Invalid parser limit options"),
    };
  }

  return {
    ok: true,
    limits: { maxFileBytes, maxDepth, maxEntries, maxScalarBytes },
  };
}

function makeDiagnostic(
  code: string,
  file: string,
  entryKey: string | null,
  message: string,
): Diagnostic {
  return { level: "error", code, file, entryKey, message };
}

function sortDiagnostics(diagnostics: Diagnostic[]): Diagnostic[] {
  return diagnostics.sort(
    (a, b) =>
      DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] ||
      compareCodePoint(a.code, b.code) ||
      compareCodePoint(a.file ?? "", b.file ?? "") ||
      compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") ||
      compareCodePoint(a.message, b.message),
  );
}

function structuralDeepEqual(
  a: SafeParsedValue | undefined,
  b: SafeParsedValue | undefined,
): boolean {
  if (a === b) return true;
  if (
    typeof a !== "object" ||
    typeof b !== "object" ||
    a === null ||
    b === null
  ) {
    return false;
  }

  const stack: Array<[SafeParsedValue | undefined, SafeParsedValue | undefined]> = [[a, b]];
  while (stack.length > 0) {
    const pair = stack.pop()!;
    const left = pair[0];
    const right = pair[1];
    if (left === right) continue;
    if (
      typeof left !== "object" ||
      typeof right !== "object" ||
      left === null ||
      right === null
    ) {
      return false;
    }

    const leftIsArr = Array.isArray(left);
    const rightIsArr = Array.isArray(right);
    if (leftIsArr || rightIsArr) {
      if (!leftIsArr || !rightIsArr || left.length !== right.length) {
        return false;
      }
      for (let i = 0; i < left.length; i += 1) {
        stack.push([left[i], right[i]]);
      }
      continue;
    }

    if (!isSafeObject(left) || !isSafeObject(right)) {
      return false;
    }
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) {
      return false;
    }
    for (let i = 0; i < leftKeys.length; i += 1) {
      const key = leftKeys[i]!;
      if (!Object.hasOwn(right, key)) {
        return false;
      }
      stack.push([left[key], right[key]]);
    }
  }

  return true;
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

function isValidPolicyString(value: unknown, maxScalarBytes: number): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.trim().length > 0 &&
    !hasControlChars(value) &&
    checkScalarBytes(value, maxScalarBytes).ok
  );
}

function createEmptyNpmrcSnapshot(): NpmrcPolicySnapshot {
  return {
    ignoreScripts: evidenceAbsent(),
    defaultRegistry: evidenceAbsent(),
    scopedRegistries: evidenceAbsent(),
  };
}

function createUnknownNpmrcSnapshot(reason: string, code: string): NpmrcPolicySnapshot {
  return {
    ignoreScripts: evidenceUnknown(reason, code),
    defaultRegistry: evidenceUnknown(reason, code),
    scopedRegistries: evidenceUnknown(reason, code),
  };
}

function createEmptyPnpmWorkspaceSnapshot(): PnpmWorkspacePolicySnapshot {
  return {
    allowBuilds: evidenceAbsent(),
    onlyBuiltDependencies: evidenceAbsent(),
    ignoredBuiltDependencies: evidenceAbsent(),
    dangerouslyAllowAllBuilds: evidenceAbsent(),
    trustPolicy: evidenceAbsent(),
    trustPolicyExclude: evidenceAbsent(),
    minimumReleaseAge: evidenceAbsent(),
    overrides: evidenceAbsent(),
    patchedDependencies: evidenceAbsent(),
  };
}

function createUnknownPnpmWorkspaceSnapshot(
  reason: string,
  code: string,
): PnpmWorkspacePolicySnapshot {
  return {
    allowBuilds: evidenceUnknown(reason, code),
    onlyBuiltDependencies: evidenceUnknown(reason, code),
    ignoredBuiltDependencies: evidenceUnknown(reason, code),
    dangerouslyAllowAllBuilds: evidenceUnknown(reason, code),
    trustPolicy: evidenceUnknown(reason, code),
    trustPolicyExclude: evidenceUnknown(reason, code),
    minimumReleaseAge: evidenceUnknown(reason, code),
    overrides: evidenceUnknown(reason, code),
    patchedDependencies: evidenceUnknown(reason, code),
  };
}

function createEmptyPackageJsonSnapshot(): PackageJsonPolicySnapshot {
  return {
    allowScripts: evidenceAbsent(),
    overrides: evidenceAbsent(),
    pnpmOnlyBuiltDependencies: evidenceAbsent(),
    pnpmNeverBuiltDependencies: evidenceAbsent(),
    pnpmOverrides: evidenceAbsent(),
    pnpmPatchedDependencies: evidenceAbsent(),
  };
}

function createUnknownPackageJsonSnapshot(
  reason: string,
  code: string,
): PackageJsonPolicySnapshot {
  return {
    allowScripts: evidenceUnknown(reason, code),
    overrides: evidenceUnknown(reason, code),
    pnpmOnlyBuiltDependencies: evidenceUnknown(reason, code),
    pnpmNeverBuiltDependencies: evidenceUnknown(reason, code),
    pnpmOverrides: evidenceUnknown(reason, code),
    pnpmPatchedDependencies: evidenceUnknown(reason, code),
  };
}

function trimAsciiSpaces(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end) {
    const code = text.charCodeAt(start);
    if (code !== 0x20 && code !== 0x09) break;
    start += 1;
  }
  while (end > start) {
    const code = text.charCodeAt(end - 1);
    if (code !== 0x20 && code !== 0x09) break;
    end -= 1;
  }
  return text.slice(start, end);
}

function splitUnquotedInlineComment(text: string): {
  readonly value: string;
  readonly comment: string;
} {
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    if (ch === 0x5c) {
      i += 1;
      continue;
    }
    if (ch === 0x23 || ch === 0x3b) {
      return {
        value: trimAsciiSpaces(text.slice(0, i)),
        comment: text.slice(i),
      };
    }
  }
  return { value: trimAsciiSpaces(text), comment: "" };
}

function stripUnquotedInlineComment(text: string): string {
  return splitUnquotedInlineComment(text).value;
}

function parseQuotedSegment(text: string): ParsedNpmrcValue {
  const quote = text.charCodeAt(0);
  let out = "";
  let i = 1;
  while (i < text.length) {
    const ch = text.charCodeAt(i);
    if (ch === 0x5c && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next === quote || next === 0x5c) {
        out += text[i + 1]!;
        i += 2;
        continue;
      }
      out += text[i]! + text[i + 1]!;
      i += 2;
      continue;
    }
    if (ch === quote) {
      const rest = trimAsciiSpaces(text.slice(i + 1));
      if (rest.length === 0 || rest.charCodeAt(0) === 0x23 || rest.charCodeAt(0) === 0x3b) {
        return { ok: true, value: out };
      }
      return { ok: false };
    }
    out += text[i]!;
    i += 1;
  }
  return { ok: false };
}

function splitNpmrcLine(trimmed: string): ParsedNpmrcLine {
  const first = trimmed.charCodeAt(0);
  if (first === 0x22 || first === 0x27) {
    const quote = first;
    let out = "";
    let i = 1;
    while (i < trimmed.length) {
      const ch = trimmed.charCodeAt(i);
      if (ch === 0x5c && i + 1 < trimmed.length) {
        const next = trimmed.charCodeAt(i + 1);
        if (next === quote || next === 0x5c) {
          out += trimmed[i + 1]!;
          i += 2;
          continue;
        }
        out += trimmed[i]! + trimmed[i + 1]!;
        i += 2;
        continue;
      }
      if (ch === quote) {
        let pos = i + 1;
        while (pos < trimmed.length) {
          const code = trimmed.charCodeAt(pos);
          if (code !== 0x20 && code !== 0x09) break;
          pos += 1;
        }
        if (pos >= trimmed.length) {
          return { kind: "bare", key: out };
        }
        const nextCode = trimmed.charCodeAt(pos);
        if (nextCode === 0x23 || nextCode === 0x3b) {
          return { kind: "bare", key: out };
        }
        if (nextCode === 0x3d) {
          return {
            kind: "assign",
            key: out,
            rawVal: trimAsciiSpaces(trimmed.slice(pos + 1)),
          };
        }
        return { kind: "malformed_key", raw: trimmed };
      }
      out += trimmed[i]!;
      i += 1;
    }
    return { kind: "unbalanced_key", raw: trimmed };
  }

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed.charCodeAt(i);
    if (ch === 0x5c && i + 1 < trimmed.length) {
      i += 1;
      continue;
    }
    if (ch === 0x23 || ch === 0x3b) {
      return { kind: "bare", key: trimAsciiSpaces(trimmed.slice(0, i)) };
    }
    if (ch === 0x3d) {
      return {
        kind: "assign",
        key: trimAsciiSpaces(trimmed.slice(0, i)),
        rawVal: trimAsciiSpaces(trimmed.slice(i + 1)),
      };
    }
  }
  return { kind: "bare", key: trimmed };
}

function authorityHasChars(urlToken: string, chars: readonly string[]): boolean {
  const schemeEnd = urlToken.indexOf("://");
  if (schemeEnd === -1) return false;
  const afterSlashes = urlToken.slice(schemeEnd + 3);
  let authorityEnd = afterSlashes.length;
  const slashIdx = afterSlashes.indexOf("/");
  if (slashIdx !== -1 && slashIdx < authorityEnd) authorityEnd = slashIdx;
  const queryIdx = afterSlashes.indexOf("?");
  if (queryIdx !== -1 && queryIdx < authorityEnd) authorityEnd = queryIdx;
  const authority = afterSlashes.slice(0, authorityEnd);
  return chars.some((c) => authority.includes(c));
}

function hasOpaqueQueryComponent(rawUrl: string): boolean {
  const qIdx = rawUrl.indexOf("?");
  if (qIdx === -1) return false;
  const hashIdx = rawUrl.indexOf("#", qIdx + 1);
  const rawQuery = hashIdx === -1 ? rawUrl.slice(qIdx + 1) : rawUrl.slice(qIdx + 1, hashIdx);
  if (rawQuery.length === 0) return false;
  for (const part of rawQuery.split("&")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) return true;
    const keyPart = part.slice(0, eqIdx);
    const valPart = part.slice(eqIdx + 1);
    let decodedKey: string;
    let decodedVal: string;
    try {
      decodedKey = decodeURIComponent(keyPart.replaceAll("+", " "));
      decodedVal = decodeURIComponent(valPart.replaceAll("+", " "));
    } catch {
      return true;
    }
    if (
      DISALLOWED_QUERY_CHAR_RE.test(decodedKey) ||
      DISALLOWED_QUERY_CHAR_RE.test(decodedVal)
    ) {
      return true;
    }
    const visibleKey = decodedKey.replaceAll(QUERY_NON_VISIBLE_RE, "");
    const visibleVal = decodedVal.replaceAll("=", "").replaceAll(QUERY_NON_VISIBLE_RE, "");
    if (!HAS_VISIBLE_ALNUM_RE.test(visibleKey) || !HAS_VISIBLE_ALNUM_RE.test(visibleVal)) {
      return true;
    }
  }
  return false;
}

function parseNpmrcRegistryUrl(rawVal: string): ParsedNpmrcRegistry {
  if (rawVal.length === 0) {
    return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
  }
  const first = rawVal.charCodeAt(0);
  if (first === 0x22 || first === 0x27) {
    const parsed = parseQuotedSegment(rawVal);
    if (!parsed.ok) {
      return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
    }
    if (parsed.value.includes("${")) {
      return { ok: false, code: "NPMRC_ENV_INTERPOLATION" };
    }
    if (authorityHasChars(parsed.value, ["#"]) || hasOpaqueQueryComponent(parsed.value)) {
      return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
    }
    return { ok: true, value: parsed.value };
  }

  let firstWs = rawVal.length;
  for (let i = 0; i < rawVal.length; i += 1) {
    const code = rawVal.charCodeAt(i);
    if (code === 0x20 || code === 0x09) {
      firstWs = i;
      break;
    }
  }
  const firstToken = rawVal.slice(0, firstWs);
  if (authorityHasChars(firstToken, [";", "#"])) {
    return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
  }

  const { value, comment } = splitUnquotedInlineComment(rawVal);
  if (comment.length > 0 && comment.includes("@")) {
    const schemeEnd = value.indexOf("://");
    if (schemeEnd !== -1 && value.indexOf("/", schemeEnd + 3) === -1) {
      return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
    }
  }
  if (value.includes("${")) {
    return { ok: false, code: "NPMRC_ENV_INTERPOLATION" };
  }
  if (hasOpaqueQueryComponent(value)) {
    return { ok: false, code: "NPMRC_INVALID_REGISTRY_URL" };
  }
  return { ok: true, value };
}

function parseNpmrcValue(rawVal: string): ParsedNpmrcValue {
  if (rawVal.length === 0) {
    return { ok: true, value: "" };
  }
  const first = rawVal.charCodeAt(0);
  if (first === 0x22 || first === 0x27) {
    return parseQuotedSegment(rawVal);
  }
  return { ok: true, value: stripUnquotedInlineComment(rawVal) };
}

function hasInvalidNpmrcChar(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0xfeff || code === 0x7f) return true;
    if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) return true;
    if (code === 0x0d && text.charCodeAt(i + 1) !== 0x0a) return true;
  }
  return false;
}

function digestCanonicalUrlQuery(url: CanonicalUrl): CanonicalUrl {
  const qIdx = url.pathQuery.indexOf("?");
  if (qIdx === -1) return url;
  const pathname = url.pathQuery.slice(0, qIdx);
  const rawQuery = url.pathQuery.slice(qIdx + 1);
  const pairs: [string, string][] = [];
  for (const part of rawQuery.split("&")) {
    if (part.length === 0) continue;
    const eqIdx = part.indexOf("=");
    const encodedKey = eqIdx === -1 ? part : part.slice(0, eqIdx);
    const encodedVal = eqIdx === -1 ? "" : part.slice(eqIdx + 1);
    const digest = createHash("sha256")
      .update("lockdiff-guard:npmrc-query:v1\0")
      .update(encodedKey)
      .update("\0")
      .update(encodedVal)
      .digest("hex");
    pairs.push([encodedKey, digest]);
  }
  pairs.sort((a, b) => compareCodePoint(a[0], b[0]) || compareCodePoint(a[1], b[1]));
  const pathQuery = `${pathname}?${pairs.map(([k, d]) => `${k}=sha256:${d}`).join("&")}`;
  return {
    ...url,
    pathQuery,
  };
}

function isValidNpmScope(scope: string): boolean {
  return scope !== "@." && scope !== "@.." && VALID_NPM_SCOPE_RE.test(scope);
}

function parseNpmrcText(
  text: string,
  file: string,
  options: ParseOptions | undefined,
  diagnostics: Diagnostic[],
): NpmrcPolicySnapshot {
  const resolved = resolvePolicyLimits(options, file);
  if (!resolved.ok) {
    diagnostics.push(resolved.diagnostic);
    return createUnknownNpmrcSnapshot(resolved.diagnostic.message, resolved.diagnostic.code);
  }
  const { limits } = resolved;

  const sizeCheck = checkFileSize(Buffer.byteLength(text, "utf8"), limits.maxFileBytes);
  if (!sizeCheck.ok) {
    const msg = "Policy file exceeds maximum allowed byte size";
    diagnostics.push(makeDiagnostic("LIMIT_FILE_TOO_LARGE", file, null, msg));
    return createUnknownNpmrcSnapshot(msg, "LIMIT_FILE_TOO_LARGE");
  }

  if (hasInvalidNpmrcChar(text)) {
    const msg = "Invalid control character or BOM in .npmrc";
    diagnostics.push(makeDiagnostic("NPMRC_INVALID_CHAR", file, null, msg));
    return createUnknownNpmrcSnapshot(msg, "NPMRC_INVALID_CHAR");
  }

  const lines = text.split(/\r\n|\n/);
  if (lines.length > limits.maxEntries) {
    const msg = "Policy file exceeds maximum allowed line count";
    diagnostics.push(makeDiagnostic("LIMIT_ENTRIES_EXCEEDED", file, null, msg));
    return createUnknownNpmrcSnapshot(msg, "LIMIT_ENTRIES_EXCEEDED");
  }

  let wholeFileError: SafeError | null = null;
  let ignoreScripts: Evidence<boolean> = evidenceAbsent();
  let defaultRegistry: Evidence<CanonicalUrl> = evidenceAbsent();
  let scopedError: SafeError | null = null;
  const scopedEntries = new Map<string, CanonicalUrl>();
  const seenKeys = new Set<string>();

  const setWholeFileError = (code: string, reason: string): void => {
    if (wholeFileError === null) {
      wholeFileError = { code, reason };
    }
  };
  const setIgnoreError = (code: string, reason: string): void => {
    if (ignoreScripts.status !== "unknown") {
      ignoreScripts = evidenceUnknown(reason, code);
    }
  };
  const setRegistryError = (code: string, reason: string): void => {
    if (defaultRegistry.status !== "unknown") {
      defaultRegistry = evidenceUnknown(reason, code);
    }
  };
  const setScopedError = (code: string, reason: string): void => {
    if (scopedError === null) {
      scopedError = { code, reason };
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const lineKey = `line:${lineNumber}`;
    const line = lines[i]!;

    if (!checkScalarBytes(line, limits.maxScalarBytes).ok) {
      const msg = `Line ${lineNumber} exceeds maximum allowed byte size`;
      diagnostics.push(makeDiagnostic("LIMIT_SCALAR_TOO_LARGE", file, lineKey, msg));
      setWholeFileError("LIMIT_SCALAR_TOO_LARGE", msg);
      continue;
    }

    const trimmed = trimAsciiSpaces(line);
    if (trimmed.length === 0 || trimmed.charCodeAt(0) === 0x23 || trimmed.charCodeAt(0) === 0x3b) {
      continue;
    }

    if (trimmed.charCodeAt(0) === 0x5b) {
      const msg = `Unsupported INI section header on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_UNSUPPORTED_SECTION", file, lineKey, msg));
      setWholeFileError("NPMRC_UNSUPPORTED_SECTION", msg);
      continue;
    }

    const split = splitNpmrcLine(trimmed);
    if (split.kind === "unbalanced_key" || split.kind === "malformed_key") {
      const hasEq = split.raw.includes("=");
      const lowerRaw = split.raw.toLowerCase();
      if (!hasEq || lowerRaw.includes("ignore-scripts") || lowerRaw.includes("registry")) {
        const msg = `Malformed quoted key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_SYNTAX_ERROR", file, lineKey, msg));
        setWholeFileError("NPMRC_SYNTAX_ERROR", msg);
      }
      continue;
    }

    if (split.key.includes("${")) {
      const msg = `Environment interpolation is not allowed in .npmrc key on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_ENV_INTERPOLATION", file, lineKey, msg));
      setWholeFileError("NPMRC_ENV_INTERPOLATION", msg);
      continue;
    }

    if (split.kind === "bare") {
      const key = split.key;
      if (key === "ignore-scripts") {
        if (seenKeys.has("ignore-scripts")) {
          const msg = `Duplicate ignore-scripts key on line ${lineNumber}`;
          diagnostics.push(makeDiagnostic("NPMRC_DUPLICATE_KEY", file, "ignore-scripts", msg));
          setIgnoreError("NPMRC_DUPLICATE_KEY", msg);
          continue;
        }
        seenKeys.add("ignore-scripts");
        if (ignoreScripts.status !== "unknown") {
          ignoreScripts = evidencePresent(true);
        }
      } else if (key === "registry") {
        seenKeys.add("registry");
        const msg = `Missing value for registry on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_VALUE", file, "registry", msg));
        setRegistryError("NPMRC_INVALID_VALUE", msg);
      } else if (SCOPED_REGISTRY_LOOSE_RE.test(key)) {
        const msg = `Missing value for scoped registry on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_VALUE", file, lineKey, msg));
        setScopedError("NPMRC_INVALID_VALUE", msg);
      } else if (key.toLowerCase() === "ignore-scripts") {
        const msg = `Ambiguous casing for ignore-scripts key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_AMBIGUOUS_KEY_CASING", file, lineKey, msg));
        setIgnoreError("NPMRC_AMBIGUOUS_KEY_CASING", msg);
      } else if (key.toLowerCase() === "registry") {
        const msg = `Ambiguous casing for registry key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_AMBIGUOUS_KEY_CASING", file, lineKey, msg));
        setRegistryError("NPMRC_AMBIGUOUS_KEY_CASING", msg);
      }
      continue;
    }

    const key = split.key;
    const rawVal = split.rawVal;
    let targetKind: "ignore-scripts" | "registry" | "scoped" | null = null;
    let scope = "";

    if (key === "ignore-scripts") {
      targetKind = "ignore-scripts";
    } else if (key === "registry") {
      targetKind = "registry";
    } else if (SCOPED_REGISTRY_LOOSE_RE.test(key)) {
      if (!key.endsWith(":registry")) {
        const msg = `Invalid scoped registry key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_KEY", file, lineKey, msg));
        setScopedError("NPMRC_INVALID_KEY", msg);
        continue;
      }
      const candidateScope = key.slice(0, key.length - ":registry".length);
      if (!isValidNpmScope(candidateScope)) {
        const msg = `Invalid scoped registry key on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_KEY", file, lineKey, msg));
        setScopedError("NPMRC_INVALID_KEY", msg);
        continue;
      }
      targetKind = "scoped";
      scope = candidateScope;
    } else if (key.toLowerCase() === "ignore-scripts") {
      const msg = `Ambiguous casing for ignore-scripts key on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_AMBIGUOUS_KEY_CASING", file, lineKey, msg));
      setIgnoreError("NPMRC_AMBIGUOUS_KEY_CASING", msg);
      continue;
    } else if (key.toLowerCase() === "registry") {
      const msg = `Ambiguous casing for registry key on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_AMBIGUOUS_KEY_CASING", file, lineKey, msg));
      setRegistryError("NPMRC_AMBIGUOUS_KEY_CASING", msg);
      continue;
    }

    if (targetKind === null) {
      continue;
    }

    const dedupeKey = targetKind === "scoped" ? `${scope}:registry` : targetKind;
    const entryKey = targetKind === "scoped" ? lineKey : targetKind;
    const keyLabel = targetKind === "scoped" ? "scoped registry" : targetKind;

    if (seenKeys.has(dedupeKey)) {
      const msg = `Duplicate ${keyLabel} key on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_DUPLICATE_KEY", file, entryKey, msg));
      if (targetKind === "ignore-scripts") setIgnoreError("NPMRC_DUPLICATE_KEY", msg);
      else if (targetKind === "registry") setRegistryError("NPMRC_DUPLICATE_KEY", msg);
      else setScopedError("NPMRC_DUPLICATE_KEY", msg);
      continue;
    }
    seenKeys.add(dedupeKey);

    if (targetKind === "ignore-scripts") {
      const parsedVal = parseNpmrcValue(rawVal);
      if (!parsedVal.ok) {
        const msg = `Invalid value for ${keyLabel} on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_VALUE", file, entryKey, msg));
        setIgnoreError("NPMRC_INVALID_VALUE", msg);
        continue;
      }

      const value = parsedVal.value;
      if (value.includes("${")) {
        const msg = `Environment interpolation is not allowed in ${keyLabel} value on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_ENV_INTERPOLATION", file, entryKey, msg));
        setIgnoreError("NPMRC_ENV_INTERPOLATION", msg);
        continue;
      }

      if (value === "true") {
        if (ignoreScripts.status !== "unknown") {
          ignoreScripts = evidencePresent(true);
        }
      } else if (value === "false") {
        if (ignoreScripts.status !== "unknown") {
          ignoreScripts = evidencePresent(false);
        }
      } else {
        const msg = `Invalid boolean value for ignore-scripts on line ${lineNumber}`;
        diagnostics.push(makeDiagnostic("NPMRC_INVALID_VALUE", file, "ignore-scripts", msg));
        setIgnoreError("NPMRC_INVALID_VALUE", msg);
      }
      continue;
    }

    const parsedReg = parseNpmrcRegistryUrl(rawVal);
    if (!parsedReg.ok) {
      const msg =
        parsedReg.code === "NPMRC_ENV_INTERPOLATION"
          ? `Environment interpolation is not allowed in ${keyLabel} value on line ${lineNumber}`
          : `Invalid URL for ${keyLabel} on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic(parsedReg.code, file, entryKey, msg));
      if (targetKind === "registry") setRegistryError(parsedReg.code, msg);
      else setScopedError(parsedReg.code, msg);
      continue;
    }

    const canonical = canonicalizeUrl(parsedReg.value);
    if (
      !canonical.ok ||
      (canonical.value.scheme !== "https" && canonical.value.scheme !== "http")
    ) {
      const msg = `Invalid URL for ${keyLabel} on line ${lineNumber}`;
      diagnostics.push(makeDiagnostic("NPMRC_INVALID_REGISTRY_URL", file, entryKey, msg));
      if (targetKind === "registry") setRegistryError("NPMRC_INVALID_REGISTRY_URL", msg);
      else setScopedError("NPMRC_INVALID_REGISTRY_URL", msg);
      continue;
    }

    const digested = digestCanonicalUrlQuery(canonical.value);
    if (targetKind === "registry") {
      if (defaultRegistry.status !== "unknown") {
        defaultRegistry = evidencePresent(digested);
      }
    } else {
      scopedEntries.set(scope, digested);
    }
  }

  if (wholeFileError !== null) {
    const err = wholeFileError as SafeError;
    return createUnknownNpmrcSnapshot(err.reason, err.code);
  }

  let scopedRegistries: Evidence<Readonly<Record<string, CanonicalUrl>>>;
  if (scopedError !== null) {
    const err = scopedError as SafeError;
    scopedRegistries = evidenceUnknown(err.reason, err.code);
  } else if (scopedEntries.size === 0) {
    scopedRegistries = evidenceAbsent();
  } else {
    const sortedScopes = [...scopedEntries.keys()].sort(compareCodePoint);
    const map = Object.create(null) as Record<string, CanonicalUrl>;
    for (const s of sortedScopes) {
      map[s] = scopedEntries.get(s)!;
    }
    scopedRegistries = evidencePresent(map);
  }

  return { ignoreScripts, defaultRegistry, scopedRegistries };
}

function failField<T>(
  diagnostics: Diagnostic[],
  file: string,
  entryKey: string,
  reason: string,
  code = "POLICY_INVALID_FIELD",
): Evidence<T> {
  diagnostics.push(makeDiagnostic(code, file, entryKey, reason));
  return evidenceUnknown(reason, code);
}

function validateStringArrayField(
  raw: SafeParsedValue,
  file: string,
  entryKey: string,
  maxScalarBytes: number,
  diagnostics: Diagnostic[],
): Evidence<readonly string[]> {
  if (!Array.isArray(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected array of strings`);
  }
  const unique = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!isValidPolicyString(item, maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected array of non-empty strings`);
    }
    unique.add(item);
  }
  return evidencePresent([...unique].sort(compareCodePoint));
}

function validateAllowBuildsField(
  raw: SafeParsedValue,
  file: string,
  entryKey: string,
  maxScalarBytes: number,
  diagnostics: Diagnostic[],
): Evidence<Readonly<Record<string, boolean | string>>> {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  const out = Object.create(null) as Record<string, boolean | string>;
  for (const key of keys) {
    if (!isValidPolicyString(key, maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
    }
    const val = raw[key];
    if (typeof val === "boolean" || isValidPolicyString(val, maxScalarBytes)) {
      out[key] = val;
    } else {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Invalid policy field '${entryKey}': expected boolean or non-empty string values`,
      );
    }
  }
  return evidencePresent(out);
}

function validateAllowScriptsField(
  raw: SafeParsedValue,
  file: string,
  entryKey: string,
  maxScalarBytes: number,
  diagnostics: Diagnostic[],
): Evidence<Readonly<Record<string, boolean>>> {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  const out = Object.create(null) as Record<string, boolean>;
  for (const key of keys) {
    if (!isValidPolicyString(key, maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
    }
    const val = raw[key];
    if (typeof val !== "boolean") {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Invalid policy field '${entryKey}': expected boolean values`,
      );
    }
    out[key] = val;
  }
  return evidencePresent(out);
}

function validateFlatStringMapOverrides(
  raw: SafeParsedValue,
  file: string,
  entryKey: string,
  limits: ResolvedPolicyLimits,
  diagnostics: Diagnostic[],
): Evidence<Readonly<Record<string, CanonicalTreeValue>>> {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  const temp = Object.create(null) as Record<string, string>;
  for (const key of keys) {
    if (!isValidPolicyString(key, limits.maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
    }
    const val = raw[key];
    if (!isValidPolicyString(val, limits.maxScalarBytes)) {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Invalid policy field '${entryKey}': expected non-empty string values`,
      );
    }
    temp[key] = val;
  }
  const canon = canonicalizeNestedTree(temp, {
    maxDepth: limits.maxDepth,
    maxEntries: limits.maxEntries,
    maxScalarBytes: limits.maxScalarBytes,
  });
  if (!canon.ok) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}'`, canon.code);
  }
  return evidencePresent(canon.tree as Readonly<Record<string, CanonicalTreeValue>>);
}

function validateNestedOverrides(
  raw: SafeParsedValue,
  file: string,
  entryKey: string,
  limits: ResolvedPolicyLimits,
  diagnostics: Diagnostic[],
): Evidence<Readonly<Record<string, CanonicalTreeValue>>> {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }

  const stack: Array<{ readonly obj: SafeParsedObject; readonly depth: number }> = [
    { obj: raw, depth: 1 },
  ];
  let entries = 0;

  while (stack.length > 0) {
    const frame = stack.pop()!;
    if (frame.depth > limits.maxDepth) {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Policy field '${entryKey}' exceeds maximum depth`,
        "LIMIT_DEPTH_EXCEEDED",
      );
    }
    const keys = Object.keys(frame.obj);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i]!;
      entries += 1;
      if (entries > limits.maxEntries) {
        return failField(
          diagnostics,
          file,
          entryKey,
          `Policy field '${entryKey}' exceeds maximum entry count`,
          "LIMIT_ENTRIES_EXCEEDED",
        );
      }
      if (!isValidPolicyString(key, limits.maxScalarBytes)) {
        return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
      }
      const val = frame.obj[key];
      if (isSafeObject(val)) {
        stack.push({ obj: val, depth: frame.depth + 1 });
      } else if (!isValidPolicyString(val, limits.maxScalarBytes)) {
        return failField(
          diagnostics,
          file,
          entryKey,
          `Invalid policy field '${entryKey}': expected non-empty string or nested object values`,
        );
      }
    }
  }

  const canon = canonicalizeNestedTree(raw, {
    maxDepth: limits.maxDepth,
    maxEntries: limits.maxEntries,
    maxScalarBytes: limits.maxScalarBytes,
  });
  if (!canon.ok) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}'`, canon.code);
  }
  return evidencePresent(canon.tree as Readonly<Record<string, CanonicalTreeValue>>);
}

function validatePatchedDependenciesField(
  raw: SafeParsedValue,
  file: string,
  entryKey: string,
  maxScalarBytes: number,
  diagnostics: Diagnostic[],
): Evidence<Readonly<Record<string, PatchedDependencyEntry>>> {
  if (!isSafeObject(raw)) {
    return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': expected object`);
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  const out = Object.create(null) as Record<string, PatchedDependencyEntry>;
  for (const key of keys) {
    if (!isValidPolicyString(key, maxScalarBytes)) {
      return failField(diagnostics, file, entryKey, `Invalid policy field '${entryKey}': invalid key`);
    }
    const val = raw[key];
    if (!isValidPolicyString(val, maxScalarBytes)) {
      return failField(
        diagnostics,
        file,
        entryKey,
        `Invalid policy field '${entryKey}': expected non-empty string path values`,
      );
    }
    out[key] = {
      key,
      path: evidencePresent(val),
      hash: evidenceAbsent(),
    };
  }
  return evidencePresent(out);
}

function validatePnpmWorkspaceField(
  field: (typeof PNPM_WORKSPACE_FIELDS)[number],
  raw: SafeParsedValue,
  file: string,
  limits: ResolvedPolicyLimits,
  diagnostics: Diagnostic[],
): Evidence<unknown> {
  switch (field) {
    case "allowBuilds":
      return validateAllowBuildsField(raw, file, field, limits.maxScalarBytes, diagnostics);
    case "onlyBuiltDependencies":
    case "ignoredBuiltDependencies":
    case "trustPolicyExclude":
      return validateStringArrayField(raw, file, field, limits.maxScalarBytes, diagnostics);
    case "dangerouslyAllowAllBuilds":
      if (typeof raw !== "boolean") {
        return failField(diagnostics, file, field, `Invalid policy field '${field}': expected boolean`);
      }
      return evidencePresent(raw);
    case "trustPolicy": {
      if (
        typeof raw !== "string" ||
        hasControlChars(raw) ||
        !checkScalarBytes(raw, limits.maxScalarBytes).ok
      ) {
        return failField(
          diagnostics,
          file,
          field,
          `Invalid policy field '${field}': expected non-empty string`,
        );
      }
      const trimmed = raw.trim();
      if (trimmed.length === 0) {
        return failField(
          diagnostics,
          file,
          field,
          `Invalid policy field '${field}': expected non-empty string`,
        );
      }
      return evidencePresent(trimmed);
    }
    case "minimumReleaseAge":
      if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
        return failField(
          diagnostics,
          file,
          field,
          `Invalid policy field '${field}': expected non-negative finite number`,
        );
      }
      return evidencePresent(Object.is(raw, -0) ? 0 : raw);
    case "overrides":
      return validateFlatStringMapOverrides(raw, file, field, limits, diagnostics);
    case "patchedDependencies":
      return validatePatchedDependenciesField(raw, file, field, limits.maxScalarBytes, diagnostics);
  }
}

function isEmptyOrCommentOnlyYaml(text: string): boolean {
  const lines = text.split(/\r\n|\n/);
  let seenDocStart = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = trimAsciiSpaces(lines[i]!);
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue;
    }
    if (!seenDocStart && (trimmed.startsWith("%YAML") || trimmed.startsWith("%TAG"))) {
      const kwLen = trimmed.startsWith("%YAML") ? 5 : 4;
      const next = trimmed.charCodeAt(kwLen);
      if (next === 0x20 || next === 0x09) {
        continue;
      }
    }
    if (trimmed === "---") {
      seenDocStart = true;
      continue;
    }
    if (trimmed === "...") {
      continue;
    }
    if (trimmed.startsWith("---") || trimmed.startsWith("...")) {
      const next = trimmed.charCodeAt(3);
      if (next === 0x20 || next === 0x09) {
        const rest = trimAsciiSpaces(trimmed.slice(3));
        if (rest.length === 0 || rest.startsWith("#")) {
          if (trimmed.startsWith("---")) seenDocStart = true;
          continue;
        }
      }
    }
    return false;
  }
  return true;
}

function parsePnpmWorkspaceDoc(
  text: string,
  file: string,
  options: ParseOptions | undefined,
): ParsedPolicyDoc {
  const res = parseSafeYaml(text, file, options);
  if (!res.ok) {
    return { ok: false, diagnostic: res.diagnostic };
  }
  if (res.value === null) {
    if (!isEmptyOrCommentOnlyYaml(text)) {
      return {
        ok: false,
        diagnostic: makeDiagnostic(
          "POLICY_INVALID_DOCUMENT",
          file,
          null,
          "pnpm-workspace.yaml root must be a YAML mapping",
        ),
      };
    }
    return { ok: true, root: Object.create(null) as SafeParsedObject };
  }
  if (!isSafeObject(res.value)) {
    return {
      ok: false,
      diagnostic: makeDiagnostic(
        "POLICY_INVALID_DOCUMENT",
        file,
        null,
        "pnpm-workspace.yaml root must be a YAML mapping",
      ),
    };
  }
  return { ok: true, root: res.value };
}

function parsePackageJsonDoc(
  text: string,
  file: string,
  options: ParseOptions | undefined,
): ParsedPolicyDoc {
  const res = parseSafeJson(text, file, options);
  if (!res.ok) {
    return { ok: false, diagnostic: res.diagnostic };
  }
  if (!isSafeObject(res.value)) {
    return {
      ok: false,
      diagnostic: makeDiagnostic(
        "POLICY_INVALID_DOCUMENT",
        file,
        null,
        "package.json root must be a JSON object",
      ),
    };
  }
  return { ok: true, root: res.value };
}

function normalizeNpmrcPair(
  file: string,
  baseText: string | null,
  headText: string | null,
  options: ParseOptions | undefined,
): Extract<PolicyDelta, { readonly format: "npmrc" }> {
  if (baseText === null && headText === null) {
    return {
      file,
      format: "npmrc",
      changeKind: "baseline",
      base: createEmptyNpmrcSnapshot(),
      head: createEmptyNpmrcSnapshot(),
      diagnostics: [makeDiagnostic("POLICY_EMPTY_PAIR", file, null, "Policy file pair is empty")],
    };
  }

  const changeKind: "diff" | "baseline" | "deleted" =
    baseText === null ? "baseline" : headText === null ? "deleted" : "diff";
  const diagnostics: Diagnostic[] = [];
  const base =
    baseText === null
      ? createEmptyNpmrcSnapshot()
      : parseNpmrcText(baseText, file, options, diagnostics);
  const head =
    headText === null
      ? createEmptyNpmrcSnapshot()
      : parseNpmrcText(headText, file, options, diagnostics);

  return {
    file,
    format: "npmrc",
    changeKind,
    base,
    head,
    diagnostics: sortDiagnostics(diagnostics),
  };
}

function normalizePnpmWorkspacePair(
  file: string,
  baseText: string | null,
  headText: string | null,
  options: ParseOptions | undefined,
): Extract<PolicyDelta, { readonly format: "pnpm-workspace" }> {
  if (baseText === null && headText === null) {
    return {
      file,
      format: "pnpm-workspace",
      changeKind: "baseline",
      base: createEmptyPnpmWorkspaceSnapshot(),
      head: createEmptyPnpmWorkspaceSnapshot(),
      diagnostics: [makeDiagnostic("POLICY_EMPTY_PAIR", file, null, "Policy file pair is empty")],
    };
  }

  const changeKind: "diff" | "baseline" | "deleted" =
    baseText === null ? "baseline" : headText === null ? "deleted" : "diff";
  const diagnostics: Diagnostic[] = [];
  const resolved = resolvePolicyLimits(options, file);
  if (!resolved.ok) {
    diagnostics.push(resolved.diagnostic);
    const unknown = createUnknownPnpmWorkspaceSnapshot(
      resolved.diagnostic.message,
      resolved.diagnostic.code,
    );
    return {
      file,
      format: "pnpm-workspace",
      changeKind,
      base: baseText === null ? createEmptyPnpmWorkspaceSnapshot() : unknown,
      head: headText === null ? createEmptyPnpmWorkspaceSnapshot() : unknown,
      diagnostics: sortDiagnostics(diagnostics),
    };
  }
  const { limits } = resolved;

  const baseDoc = baseText === null ? null : parsePnpmWorkspaceDoc(baseText, file, options);
  const headDoc = headText === null ? null : parsePnpmWorkspaceDoc(headText, file, options);

  if (baseDoc !== null && !baseDoc.ok) diagnostics.push(baseDoc.diagnostic);
  if (headDoc !== null && !headDoc.ok) diagnostics.push(headDoc.diagnostic);

  const baseOut =
    baseDoc === null
      ? createEmptyPnpmWorkspaceSnapshot()
      : !baseDoc.ok
        ? createUnknownPnpmWorkspaceSnapshot(baseDoc.diagnostic.message, baseDoc.diagnostic.code)
        : createEmptyPnpmWorkspaceSnapshot();
  const headOut =
    headDoc === null
      ? createEmptyPnpmWorkspaceSnapshot()
      : !headDoc.ok
        ? createUnknownPnpmWorkspaceSnapshot(headDoc.diagnostic.message, headDoc.diagnostic.code)
        : createEmptyPnpmWorkspaceSnapshot();

  const bothValid = baseDoc !== null && baseDoc.ok && headDoc !== null && headDoc.ok;
  const baseMutable = baseOut as Record<string, Evidence<unknown>>;
  const headMutable = headOut as Record<string, Evidence<unknown>>;

  for (const field of PNPM_WORKSPACE_FIELDS) {
    const baseHas = baseDoc !== null && baseDoc.ok && Object.hasOwn(baseDoc.root, field);
    const headHas = headDoc !== null && headDoc.ok && Object.hasOwn(headDoc.root, field);

    if (
      bothValid &&
      ((!baseHas && !headHas) ||
        (baseHas && headHas && structuralDeepEqual(baseDoc.root[field], headDoc.root[field])))
    ) {
      continue;
    }

    if (baseDoc !== null && baseDoc.ok && baseHas) {
      baseMutable[field] = validatePnpmWorkspaceField(
        field,
        baseDoc.root[field]!,
        file,
        limits,
        diagnostics,
      );
    }
    if (headDoc !== null && headDoc.ok && headHas) {
      headMutable[field] = validatePnpmWorkspaceField(
        field,
        headDoc.root[field]!,
        file,
        limits,
        diagnostics,
      );
    }
  }

  return {
    file,
    format: "pnpm-workspace",
    changeKind,
    base: baseOut,
    head: headOut,
    diagnostics: sortDiagnostics(diagnostics),
  };
}

function normalizePackageJsonPair(
  file: string,
  baseText: string | null,
  headText: string | null,
  options: ParseOptions | undefined,
): Extract<PolicyDelta, { readonly format: "package-json" }> {
  if (baseText === null && headText === null) {
    return {
      file,
      format: "package-json",
      changeKind: "baseline",
      base: createEmptyPackageJsonSnapshot(),
      head: createEmptyPackageJsonSnapshot(),
      diagnostics: [makeDiagnostic("POLICY_EMPTY_PAIR", file, null, "Policy file pair is empty")],
    };
  }

  const changeKind: "diff" | "baseline" | "deleted" =
    baseText === null ? "baseline" : headText === null ? "deleted" : "diff";
  const diagnostics: Diagnostic[] = [];
  const resolved = resolvePolicyLimits(options, file);
  if (!resolved.ok) {
    diagnostics.push(resolved.diagnostic);
    const unknown = createUnknownPackageJsonSnapshot(
      resolved.diagnostic.message,
      resolved.diagnostic.code,
    );
    return {
      file,
      format: "package-json",
      changeKind,
      base: baseText === null ? createEmptyPackageJsonSnapshot() : unknown,
      head: headText === null ? createEmptyPackageJsonSnapshot() : unknown,
      diagnostics: sortDiagnostics(diagnostics),
    };
  }
  const { limits } = resolved;

  const baseDoc = baseText === null ? null : parsePackageJsonDoc(baseText, file, options);
  const headDoc = headText === null ? null : parsePackageJsonDoc(headText, file, options);

  if (baseDoc !== null && !baseDoc.ok) diagnostics.push(baseDoc.diagnostic);
  if (headDoc !== null && !headDoc.ok) diagnostics.push(headDoc.diagnostic);

  const baseOut =
    baseDoc === null
      ? createEmptyPackageJsonSnapshot()
      : !baseDoc.ok
        ? createUnknownPackageJsonSnapshot(baseDoc.diagnostic.message, baseDoc.diagnostic.code)
        : createEmptyPackageJsonSnapshot();
  const headOut =
    headDoc === null
      ? createEmptyPackageJsonSnapshot()
      : !headDoc.ok
        ? createUnknownPackageJsonSnapshot(headDoc.diagnostic.message, headDoc.diagnostic.code)
        : createEmptyPackageJsonSnapshot();

  const bothValid = baseDoc !== null && baseDoc.ok && headDoc !== null && headDoc.ok;

  let baseAllowScripts = baseOut.allowScripts;
  let headAllowScripts = headOut.allowScripts;
  {
    const baseHas = baseDoc !== null && baseDoc.ok && Object.hasOwn(baseDoc.root, "allowScripts");
    const headHas = headDoc !== null && headDoc.ok && Object.hasOwn(headDoc.root, "allowScripts");
    const unchanged =
      bothValid &&
      ((!baseHas && !headHas) ||
        (baseHas &&
          headHas &&
          structuralDeepEqual(baseDoc.root["allowScripts"], headDoc.root["allowScripts"])));
    if (!unchanged) {
      if (baseDoc !== null && baseDoc.ok && baseHas) {
        baseAllowScripts = validateAllowScriptsField(
          baseDoc.root["allowScripts"]!,
          file,
          "allowScripts",
          limits.maxScalarBytes,
          diagnostics,
        );
      }
      if (headDoc !== null && headDoc.ok && headHas) {
        headAllowScripts = validateAllowScriptsField(
          headDoc.root["allowScripts"]!,
          file,
          "allowScripts",
          limits.maxScalarBytes,
          diagnostics,
        );
      }
    }
  }

  let baseOverrides = baseOut.overrides;
  let headOverrides = headOut.overrides;
  {
    const baseHas = baseDoc !== null && baseDoc.ok && Object.hasOwn(baseDoc.root, "overrides");
    const headHas = headDoc !== null && headDoc.ok && Object.hasOwn(headDoc.root, "overrides");
    const unchanged =
      bothValid &&
      ((!baseHas && !headHas) ||
        (baseHas &&
          headHas &&
          structuralDeepEqual(baseDoc.root["overrides"], headDoc.root["overrides"])));
    if (!unchanged) {
      if (baseDoc !== null && baseDoc.ok && baseHas) {
        baseOverrides = validateNestedOverrides(
          baseDoc.root["overrides"]!,
          file,
          "overrides",
          limits,
          diagnostics,
        );
      }
      if (headDoc !== null && headDoc.ok && headHas) {
        headOverrides = validateNestedOverrides(
          headDoc.root["overrides"]!,
          file,
          "overrides",
          limits,
          diagnostics,
        );
      }
    }
  }

  let basePnpmOnly = baseOut.pnpmOnlyBuiltDependencies;
  let headPnpmOnly = headOut.pnpmOnlyBuiltDependencies;
  let basePnpmNever = baseOut.pnpmNeverBuiltDependencies;
  let headPnpmNever = headOut.pnpmNeverBuiltDependencies;
  let basePnpmOverrides = baseOut.pnpmOverrides;
  let headPnpmOverrides = headOut.pnpmOverrides;
  let basePnpmPatched = baseOut.pnpmPatchedDependencies;
  let headPnpmPatched = headOut.pnpmPatchedDependencies;

  {
    const baseHasPnpm = baseDoc !== null && baseDoc.ok && Object.hasOwn(baseDoc.root, "pnpm");
    const headHasPnpm = headDoc !== null && headDoc.ok && Object.hasOwn(headDoc.root, "pnpm");
    const pnpmUnchanged =
      bothValid &&
      ((!baseHasPnpm && !headHasPnpm) ||
        (baseHasPnpm &&
          headHasPnpm &&
          structuralDeepEqual(baseDoc.root["pnpm"], headDoc.root["pnpm"])));

    if (!pnpmUnchanged) {
      let basePnpmObj: SafeParsedObject | null = null;
      let headPnpmObj: SafeParsedObject | null = null;

      if (baseDoc !== null && baseDoc.ok && baseHasPnpm) {
        const raw = baseDoc.root["pnpm"];
        if (isSafeObject(raw)) {
          basePnpmObj = raw;
        } else {
          const msg = "Invalid policy field 'pnpm': expected object";
          diagnostics.push(makeDiagnostic("POLICY_INVALID_FIELD", file, "pnpm", msg));
          basePnpmOnly = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          basePnpmNever = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          basePnpmOverrides = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          basePnpmPatched = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
        }
      }

      if (headDoc !== null && headDoc.ok && headHasPnpm) {
        const raw = headDoc.root["pnpm"];
        if (isSafeObject(raw)) {
          headPnpmObj = raw;
        } else {
          const msg = "Invalid policy field 'pnpm': expected object";
          diagnostics.push(makeDiagnostic("POLICY_INVALID_FIELD", file, "pnpm", msg));
          headPnpmOnly = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          headPnpmNever = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          headPnpmOverrides = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
          headPnpmPatched = evidenceUnknown(msg, "POLICY_INVALID_FIELD");
        }
      }

      const bothPnpmSafe =
        (basePnpmObj !== null || (baseDoc !== null && baseDoc.ok && !baseHasPnpm)) &&
        (headPnpmObj !== null || (headDoc !== null && headDoc.ok && !headHasPnpm));

      const shouldSkipSub = (subKey: string): boolean => {
        if (!bothPnpmSafe) return false;
        const bHas = basePnpmObj !== null && Object.hasOwn(basePnpmObj, subKey);
        const hHas = headPnpmObj !== null && Object.hasOwn(headPnpmObj, subKey);
        if (!bHas && !hHas) return true;
        return (
          bHas &&
          hHas &&
          structuralDeepEqual(basePnpmObj![subKey], headPnpmObj![subKey])
        );
      };

      if (!shouldSkipSub("onlyBuiltDependencies")) {
        if (basePnpmObj !== null && Object.hasOwn(basePnpmObj, "onlyBuiltDependencies")) {
          basePnpmOnly = validateStringArrayField(
            basePnpmObj["onlyBuiltDependencies"]!,
            file,
            "pnpm.onlyBuiltDependencies",
            limits.maxScalarBytes,
            diagnostics,
          );
        }
        if (headPnpmObj !== null && Object.hasOwn(headPnpmObj, "onlyBuiltDependencies")) {
          headPnpmOnly = validateStringArrayField(
            headPnpmObj["onlyBuiltDependencies"]!,
            file,
            "pnpm.onlyBuiltDependencies",
            limits.maxScalarBytes,
            diagnostics,
          );
        }
      }

      if (!shouldSkipSub("neverBuiltDependencies")) {
        if (basePnpmObj !== null && Object.hasOwn(basePnpmObj, "neverBuiltDependencies")) {
          basePnpmNever = validateStringArrayField(
            basePnpmObj["neverBuiltDependencies"]!,
            file,
            "pnpm.neverBuiltDependencies",
            limits.maxScalarBytes,
            diagnostics,
          );
        }
        if (headPnpmObj !== null && Object.hasOwn(headPnpmObj, "neverBuiltDependencies")) {
          headPnpmNever = validateStringArrayField(
            headPnpmObj["neverBuiltDependencies"]!,
            file,
            "pnpm.neverBuiltDependencies",
            limits.maxScalarBytes,
            diagnostics,
          );
        }
      }

      if (!shouldSkipSub("overrides")) {
        if (basePnpmObj !== null && Object.hasOwn(basePnpmObj, "overrides")) {
          basePnpmOverrides = validateFlatStringMapOverrides(
            basePnpmObj["overrides"]!,
            file,
            "pnpm.overrides",
            limits,
            diagnostics,
          );
        }
        if (headPnpmObj !== null && Object.hasOwn(headPnpmObj, "overrides")) {
          headPnpmOverrides = validateFlatStringMapOverrides(
            headPnpmObj["overrides"]!,
            file,
            "pnpm.overrides",
            limits,
            diagnostics,
          );
        }
      }

      if (!shouldSkipSub("patchedDependencies")) {
        if (basePnpmObj !== null && Object.hasOwn(basePnpmObj, "patchedDependencies")) {
          basePnpmPatched = validatePatchedDependenciesField(
            basePnpmObj["patchedDependencies"]!,
            file,
            "pnpm.patchedDependencies",
            limits.maxScalarBytes,
            diagnostics,
          );
        }
        if (headPnpmObj !== null && Object.hasOwn(headPnpmObj, "patchedDependencies")) {
          headPnpmPatched = validatePatchedDependenciesField(
            headPnpmObj["patchedDependencies"]!,
            file,
            "pnpm.patchedDependencies",
            limits.maxScalarBytes,
            diagnostics,
          );
        }
      }
    }
  }

  return {
    file,
    format: "package-json",
    changeKind,
    base: {
      allowScripts: baseAllowScripts,
      overrides: baseOverrides,
      pnpmOnlyBuiltDependencies: basePnpmOnly,
      pnpmNeverBuiltDependencies: basePnpmNever,
      pnpmOverrides: basePnpmOverrides,
      pnpmPatchedDependencies: basePnpmPatched,
    },
    head: {
      allowScripts: headAllowScripts,
      overrides: headOverrides,
      pnpmOnlyBuiltDependencies: headPnpmOnly,
      pnpmNeverBuiltDependencies: headPnpmNever,
      pnpmOverrides: headPnpmOverrides,
      pnpmPatchedDependencies: headPnpmPatched,
    },
    diagnostics: sortDiagnostics(diagnostics),
  };
}

export function normalizePolicyPair(
  file: string,
  format: "npmrc",
  baseText: string | null,
  headText: string | null,
  options?: ParseOptions,
): Extract<PolicyDelta, { readonly format: "npmrc" }>;
export function normalizePolicyPair(
  file: string,
  format: "pnpm-workspace",
  baseText: string | null,
  headText: string | null,
  options?: ParseOptions,
): Extract<PolicyDelta, { readonly format: "pnpm-workspace" }>;
export function normalizePolicyPair(
  file: string,
  format: "package-json",
  baseText: string | null,
  headText: string | null,
  options?: ParseOptions,
): Extract<PolicyDelta, { readonly format: "package-json" }>;
export function normalizePolicyPair(
  file: string,
  format: PolicyFormat,
  baseText: string | null,
  headText: string | null,
  options?: ParseOptions,
): PolicyDelta;
export function normalizePolicyPair(
  file: string,
  format: PolicyFormat,
  baseText: string | null,
  headText: string | null,
  options?: ParseOptions,
): PolicyDelta {
  switch (format) {
    case "npmrc":
      return normalizeNpmrcPair(file, baseText, headText, options);
    case "pnpm-workspace":
      return normalizePnpmWorkspacePair(file, baseText, headText, options);
    case "package-json":
      return normalizePackageJsonPair(file, baseText, headText, options);
  }
}
