import {
  canonicalizeBin,
  canonicalizeLocalPath,
  canonicalizeNestedTree,
  canonicalizeSriSet,
  canonicalizeUrl,
  compareCodePoint,
} from "../core/canonical.js";
import { MAX_DEPTH, MAX_SCALAR_BYTES, checkScalarBytes } from "../core/limits.js";
import {
  DIAGNOSTIC_LEVEL_RANK,
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type CanonicalTreeValue,
  type CanonicalUrl,
  type ChangedPair,
  type Diagnostic,
  type Evidence,
  type LocalPathClassification,
  type NormalizedLockDelta,
  type NormalizedPackageEntry,
  type NormalizedPnpmSnapshotEntry,
  type PatchedDependencyEntry,
  type SourceKind,
  type SriSet,
} from "../core/model.js";
import {
  isSafeObject,
  parseSafeYaml,
  type ParseOptions,
  type SafeParsedObject,
  type SafeParsedValue,
} from "./parse.js";

const CONTROL_OR_WHITESPACE_RE = /[\x00-\x20\x7f]/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const WHITESPACE_OR_CONTROL_RE = /[\x00-\x20\x7f\s]/;
const SEMVER_LIKE_VERSION_RE = /^[0-9][A-Za-z0-9._+-]*$/;
const HOST_LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
const ASCII_LETTER_RE = /[A-Za-z]/;
const PATCH_HASH_RE = /^[A-Za-z0-9._+=-]+$/;
const GIT_COMMIT_SHA_RE = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const ZERO_OID_RE = /^0+$/;
const DRIVE_PREFIX_RE = /^[A-Za-z]:/;
const VALID_RESOLUTION_TYPES: ReadonlySet<string> = new Set([
  "registry",
  "tarball",
  "git",
  "directory",
  "binary",
]);
const VALID_BINARY_ARCHIVES: ReadonlySet<string> = new Set(["tarball", "zip", "file"]);

const UNSUPPORTED_INSTALL_SCRIPT_REASON =
  "pnpm-lock.yaml v9.0 does not record registry install scripts offline";
const UNSUPPORTED_BIN_MAP_REASON =
  "pnpm-lock.yaml v9.0 records hasBin boolean instead of bin map";
const UNSUPPORTED_IN_BUNDLE_REASON =
  "pnpm-lock.yaml v9.0 does not record per-package inBundle flag";
const UNSUPPORTED_PATCHED_REASON = "pnpm-lock.yaml v9.0 records patched status in snapshots";
const UNSUPPORTED_IS_LINK_REASON =
  "pnpm-lock.yaml v9.0 uses DirectoryResolution instead of link flag";

type PnpmLayerAResult = {
  readonly packages: SafeParsedObject;
  readonly snapshots: SafeParsedObject;
  readonly hasOverrides: boolean;
  readonly overrides: SafeParsedValue | undefined;
  readonly hasPatchedDependencies: boolean;
  readonly patchedDependencies: SafeParsedValue | undefined;
};

type ParsedPnpmPackageKey =
  | { readonly ok: true; readonly name: string; readonly version: string }
  | { readonly ok: false };

function structuralDeepEqual(
  a: SafeParsedValue | undefined,
  b: SafeParsedValue | undefined,
): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) {
    return false;
  }

  const stack: Array<readonly [SafeParsedValue | undefined, SafeParsedValue | undefined]> = [
    [a, b],
  ];
  while (stack.length > 0) {
    const pair = stack.pop()!;
    const left = pair[0];
    const right = pair[1];
    if (left === right) continue;
    if (left === undefined || right === undefined) return false;
    if (typeof left !== "object" || left === null || typeof right !== "object" || right === null) {
      return false;
    }

    const leftIsArr = Array.isArray(left);
    const rightIsArr = Array.isArray(right);
    if (leftIsArr !== rightIsArr) return false;

    if (leftIsArr && rightIsArr) {
      if (left.length !== right.length) return false;
      for (let i = 0; i < left.length; i += 1) {
        stack.push([left[i], right[i]]);
      }
      continue;
    }

    if (!isSafeObject(left) || !isSafeObject(right)) return false;
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    for (const key of leftKeys) {
      if (!Object.hasOwn(right, key)) return false;
      stack.push([left[key], right[key]]);
    }
  }
  return true;
}

function compareDiagnostics(a: Diagnostic, b: Diagnostic): number {
  return (
    DIAGNOSTIC_LEVEL_RANK[a.level] - DIAGNOSTIC_LEVEL_RANK[b.level] ||
    compareCodePoint(a.code, b.code) ||
    compareCodePoint(a.file ?? "", b.file ?? "") ||
    compareCodePoint(a.entryKey ?? "", b.entryKey ?? "") ||
    compareCodePoint(a.message, b.message)
  );
}

function pushError(
  diagnostics: Diagnostic[],
  code: string,
  file: string,
  entryKey: string | null,
  message: string,
): void {
  diagnostics.push({ level: "error", code, file, entryKey, message });
}

function emptyDelta(
  file: string,
  changeKind: "diff" | "baseline",
  diagnostics: Diagnostic[],
): NormalizedLockDelta {
  diagnostics.sort(compareDiagnostics);
  return {
    file,
    format: "pnpm-v9",
    changeKind,
    changedPairs: [],
    added: [],
    removed: [],
    unchangedCount: 0,
    snapshotChangedPairs: [],
    snapshotAdded: [],
    snapshotRemoved: [],
    snapshotUnchangedCount: 0,
    overridesBase: evidenceAbsent(),
    overridesHead: evidenceAbsent(),
    patchedDependenciesBase: evidenceAbsent(),
    patchedDependenciesHead: evidenceAbsent(),
    diagnostics,
  };
}

function extractLockfileDir(file: string): string {
  const idx = file.lastIndexOf("/");
  return idx === -1 ? "" : file.slice(0, idx);
}

function isValidNameSegment(seg: string): boolean {
  if (seg.length === 0 || seg === "." || seg === "..") return false;
  if (seg.includes("/") || seg.includes("\\") || CONTROL_OR_WHITESPACE_RE.test(seg)) {
    return false;
  }
  return true;
}

function isValidNpmPackageName(value: string): boolean {
  if (value.length === 0 || value !== value.trim()) return false;
  if (!checkScalarBytes(value, MAX_SCALAR_BYTES).ok) return false;
  if (CONTROL_OR_WHITESPACE_RE.test(value) || value.includes("\\")) return false;

  if (value.startsWith("@")) {
    const slashIdx = value.indexOf("/");
    if (slashIdx <= 1) return false;
    if (value.indexOf("/", slashIdx + 1) !== -1) return false;
    const scope = value.slice(1, slashIdx);
    const pkg = value.slice(slashIdx + 1);
    return (
      !scope.startsWith("@") &&
      !pkg.startsWith("@") &&
      isValidNameSegment(scope) &&
      isValidNameSegment(pkg)
    );
  }

  if (value.includes("/")) return false;
  return isValidNameSegment(value);
}

function isValidNonEmptyScalar(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !CONTROL_CHAR_RE.test(value) &&
    checkScalarBytes(value, MAX_SCALAR_BYTES).ok
  );
}

function isNonBlankTrimmedString(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.trim().length > 0 &&
    value === value.trim()
  );
}

function isValidShorthandHost(host: string): boolean {
  const labels = host.split(".");
  if (labels.length < 2) return false;
  for (const label of labels) {
    if (label.length === 0 || label.length > 63 || !HOST_LABEL_RE.test(label)) {
      return false;
    }
  }
  return ASCII_LETTER_RE.test(labels[labels.length - 1]!);
}

function isValidPnpmVersionSpec(version: string, depth: number): boolean {
  if (
    depth > MAX_DEPTH ||
    !isValidNonEmptyScalar(version) ||
    WHITESPACE_OR_CONTROL_RE.test(version)
  ) {
    return false;
  }
  if (SEMVER_LIKE_VERSION_RE.test(version)) {
    return true;
  }
  if (version.startsWith("npm:")) {
    return parsePnpmPackageKey(version.slice(4), depth + 1).ok;
  }
  if (version.startsWith("file:") || version.startsWith("link:")) {
    const rest = version.slice(5);
    return rest.length > 0 && !rest.startsWith("@");
  }
  if (version.includes("://")) {
    return canonicalizeUrl(version).ok;
  }
  if (
    version.includes("/") &&
    !version.startsWith("/") &&
    !version.endsWith("/") &&
    !version.startsWith("@") &&
    !version.includes(":")
  ) {
    const segs = version.split("/");
    return (
      segs.length >= 2 &&
      isValidShorthandHost(segs[0]!) &&
      segs.slice(1).every((s) => s.length > 0 && s !== "." && s !== "..")
    );
  }
  return false;
}

function parsePnpmPackageKey(pkgKey: string, depth = 0): ParsedPnpmPackageKey {
  let name: string;
  let version: string;

  if (pkgKey.startsWith("@")) {
    const slashIdx = pkgKey.indexOf("/");
    if (slashIdx <= 1) return { ok: false };
    const atIdx = pkgKey.indexOf("@", slashIdx + 1);
    if (atIdx <= slashIdx + 1) return { ok: false };
    name = pkgKey.slice(0, atIdx);
    version = pkgKey.slice(atIdx + 1);
  } else {
    const atIdx = pkgKey.indexOf("@");
    if (atIdx <= 0) return { ok: false };
    name = pkgKey.slice(0, atIdx);
    version = pkgKey.slice(atIdx + 1);
    if (name.includes("/")) return { ok: false };
  }

  if (!isValidNpmPackageName(name) || !isValidPnpmVersionSpec(version, depth)) {
    return { ok: false };
  }
  return { ok: true, name, version };
}

function isValidBinaryPrefix(value: unknown): value is string {
  if (!isNonBlankTrimmedString(value)) return false;
  if (!checkScalarBytes(value, MAX_SCALAR_BYTES).ok) return false;
  if (
    value.startsWith("/") ||
    value.includes("\\") ||
    CONTROL_CHAR_RE.test(value) ||
    DRIVE_PREFIX_RE.test(value)
  ) {
    return false;
  }
  for (const seg of value.split("/")) {
    if (seg === "..") return false;
  }
  return true;
}

function isValidBinaryBin(rawBin: unknown, effectiveName: Evidence<string>): boolean {
  if (typeof rawBin === "string") {
    return (
      isNonBlankTrimmedString(rawBin) &&
      canonicalizeBin(
        rawBin,
        effectiveName.status === "present" ? effectiveName.value : "binary",
      ).ok
    );
  }
  if (isSafeObject(rawBin)) {
    const keys = Object.keys(rawBin);
    if (keys.length === 0) return false;
    for (const k of keys) {
      if (
        !isNonBlankTrimmedString(k) ||
        WHITESPACE_OR_CONTROL_RE.test(k) ||
        !isNonBlankTrimmedString(rawBin[k])
      ) {
        return false;
      }
    }
    return canonicalizeBin(rawBin, "").ok;
  }
  return false;
}

function parsePnpmSnapshotBaseKey(snapshotKey: string, depth = 0): string | null {
  if (depth > MAX_DEPTH || !checkScalarBytes(snapshotKey, MAX_SCALAR_BYTES).ok) {
    return null;
  }
  let candidate = snapshotKey;
  while (candidate.endsWith(")")) {
    let parenDepth = 0;
    let openIdx = -1;
    for (let i = candidate.length - 1; i >= 0; i -= 1) {
      const code = candidate.charCodeAt(i);
      if (code === 0x29) {
        parenDepth += 1;
      } else if (code === 0x28) {
        parenDepth -= 1;
        if (parenDepth === 0) {
          openIdx = i;
          break;
        }
      }
    }
    if (openIdx <= 0) {
      return null;
    }
    const inner = candidate.slice(openIdx + 1, candidate.length - 1);
    if (
      inner.length === 0 ||
      WHITESPACE_OR_CONTROL_RE.test(inner) ||
      inner.includes("()")
    ) {
      return null;
    }
    if (inner.startsWith("patch_hash=")) {
      const hashPart = inner.slice("patch_hash=".length);
      if (hashPart.length === 0 || !PATCH_HASH_RE.test(hashPart)) {
        return null;
      }
    } else if (parsePnpmSnapshotBaseKey(inner, depth + 1) === null) {
      return null;
    }
    candidate = candidate.slice(0, openIdx);
  }
  if (candidate.includes("(") || candidate.includes(")")) {
    return null;
  }
  const parsed = parsePnpmPackageKey(candidate, depth);
  return parsed.ok ? candidate : null;
}

function parseOptionalBooleanField(
  raw: SafeParsedObject,
  field: string,
  file: string,
  entryKey: string,
  code: string,
  diagnostics: Diagnostic[],
): Evidence<boolean> {
  if (!Object.hasOwn(raw, field)) return evidenceAbsent();
  const value = raw[field];
  if (typeof value === "boolean") return evidencePresent(value);
  pushError(diagnostics, code, file, entryKey, `Invalid boolean field "${field}"`);
  return evidenceUnknown(`Invalid boolean field "${field}"`, code);
}

function emptySafeObject(): SafeParsedObject {
  return Object.create(null) as SafeParsedObject;
}

function parsePnpmLayerA(
  text: string,
  file: string,
  options: ParseOptions | undefined,
  diagnostics: Diagnostic[],
): PnpmLayerAResult | null {
  const parsed = parseSafeYaml(text, file, options);
  if (!parsed.ok) {
    diagnostics.push(parsed.diagnostic);
    return null;
  }
  const root = parsed.value;
  if (!isSafeObject(root)) {
    pushError(
      diagnostics,
      "PNPM_INVALID_DOCUMENT",
      file,
      null,
      "pnpm lockfile root must be a mapping object",
    );
    return null;
  }
  const version = Object.hasOwn(root, "lockfileVersion") ? root["lockfileVersion"] : undefined;
  if (version !== "9.0" && version !== 9) {
    pushError(
      diagnostics,
      "PNPM_UNSUPPORTED_LOCKFILE_VERSION",
      file,
      null,
      "Unsupported pnpm lockfileVersion; only v9.0 is supported",
    );
    return null;
  }

  let packages: SafeParsedObject;
  if (!Object.hasOwn(root, "packages")) {
    packages = emptySafeObject();
  } else if (isSafeObject(root["packages"])) {
    packages = root["packages"];
  } else {
    pushError(
      diagnostics,
      "PNPM_INVALID_PACKAGES_MAP",
      file,
      null,
      "pnpm lockfile packages must be a mapping object",
    );
    return null;
  }

  let snapshots: SafeParsedObject;
  if (!Object.hasOwn(root, "snapshots")) {
    snapshots = emptySafeObject();
  } else if (isSafeObject(root["snapshots"])) {
    snapshots = root["snapshots"];
  } else {
    pushError(
      diagnostics,
      "PNPM_INVALID_SNAPSHOTS_MAP",
      file,
      null,
      "pnpm lockfile snapshots must be a mapping object",
    );
    return null;
  }

  const hasOverrides = Object.hasOwn(root, "overrides");
  const hasPatchedDependencies = Object.hasOwn(root, "patchedDependencies");

  return {
    packages,
    snapshots,
    hasOverrides,
    overrides: hasOverrides ? root["overrides"] : undefined,
    hasPatchedDependencies,
    patchedDependencies: hasPatchedDependencies ? root["patchedDependencies"] : undefined,
  };
}

function makeUnknownPnpmEntry(
  locator: string,
  derivedName: Evidence<string>,
): NormalizedPackageEntry {
  const reason = "Invalid pnpm package entry";
  return {
    locator,
    effectiveName: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    explicitName: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    derivedName,
    version: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    sourceKind: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    resolvedUrl: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    localPath: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    integrity: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    hasInstallScript: evidenceUnsupported(UNSUPPORTED_INSTALL_SCRIPT_REASON),
    prepare: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    bin: evidenceUnsupported(UNSUPPORTED_BIN_MAP_REASON),
    hasBin: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
    inBundle: evidenceUnsupported(UNSUPPORTED_IN_BUNDLE_REASON),
    patched: evidenceUnsupported(UNSUPPORTED_PATCHED_REASON),
    isLink: evidenceUnsupported(UNSUPPORTED_IS_LINK_REASON),
    gitHosted: evidenceUnknown(reason, "PNPM_INVALID_ENTRY"),
  };
}

function parseOptionalIntegrity(
  res: SafeParsedObject,
  file: string,
  locator: string,
  diagnostics: Diagnostic[],
): Evidence<SriSet> {
  if (!Object.hasOwn(res, "integrity")) return evidenceAbsent();
  const rawIntegrity = res["integrity"];
  if (typeof rawIntegrity !== "string") {
    pushError(diagnostics, "PNPM_INVALID_INTEGRITY", file, locator, "Invalid integrity field type");
    return evidenceUnknown("Invalid integrity field type", "PNPM_INVALID_INTEGRITY");
  }
  const sriRes = canonicalizeSriSet(rawIntegrity);
  if (!sriRes.ok) {
    pushError(diagnostics, sriRes.code, file, locator, "Invalid package integrity field");
    return evidenceUnknown("Invalid package integrity field", sriRes.code);
  }
  return evidencePresent(sriRes.value);
}

function normalizePnpmPackageEntry(
  locator: string,
  raw: SafeParsedValue,
  lockfileDir: string,
  file: string,
  diagnostics: Diagnostic[],
): NormalizedPackageEntry {
  const parsedKey = parsePnpmPackageKey(locator);
  let derivedName: Evidence<string>;
  if (!parsedKey.ok) {
    pushError(diagnostics, "PNPM_INVALID_PACKAGE_KEY", file, locator, "Invalid pnpm package key");
    derivedName = evidenceUnknown("Invalid pnpm package key", "PNPM_INVALID_PACKAGE_KEY");
  } else {
    derivedName = evidencePresent(parsedKey.name);
  }

  if (!isSafeObject(raw)) {
    pushError(
      diagnostics,
      "PNPM_INVALID_ENTRY",
      file,
      locator,
      "pnpm package entry must be a mapping object",
    );
    return makeUnknownPnpmEntry(locator, derivedName);
  }

  let explicitName: Evidence<string>;
  if (!Object.hasOwn(raw, "name")) {
    explicitName = evidenceAbsent();
  } else {
    const rawName = raw["name"];
    if (typeof rawName === "string" && isValidNpmPackageName(rawName)) {
      explicitName = evidencePresent(rawName);
    } else {
      pushError(diagnostics, "PNPM_INVALID_FIELD", file, locator, "Invalid package name field");
      explicitName = evidenceUnknown("Invalid package name field", "PNPM_INVALID_FIELD");
    }
  }

  const effectiveName: Evidence<string> =
    explicitName.status === "absent" ? derivedName : explicitName;

  let version: Evidence<string>;
  if (Object.hasOwn(raw, "version")) {
    const rawVersion = raw["version"];
    if (isValidNonEmptyScalar(rawVersion)) {
      version = evidencePresent(rawVersion);
    } else {
      pushError(diagnostics, "PNPM_INVALID_FIELD", file, locator, "Invalid package version field");
      version = evidenceUnknown("Invalid package version field", "PNPM_INVALID_FIELD");
    }
  } else if (parsedKey.ok) {
    version = evidencePresent(parsedKey.version);
  } else {
    version = evidenceUnknown("Invalid pnpm package version", "PNPM_INVALID_PACKAGE_KEY");
  }

  const prepare = parseOptionalBooleanField(
    raw,
    "prepare",
    file,
    locator,
    "PNPM_INVALID_FIELD",
    diagnostics,
  );
  const hasBin = parseOptionalBooleanField(
    raw,
    "hasBin",
    file,
    locator,
    "PNPM_INVALID_FIELD",
    diagnostics,
  );

  let sourceKind: Evidence<SourceKind>;
  let resolvedUrl: Evidence<CanonicalUrl>;
  let localPath: Evidence<LocalPathClassification>;
  let integrity: Evidence<SriSet>;
  let gitHosted: Evidence<boolean>;

  const failResolution = (message: string): void => {
    pushError(diagnostics, "PNPM_INVALID_RESOLUTION", file, locator, message);
    sourceKind = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
    resolvedUrl = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
    localPath = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
    integrity = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
    gitHosted = evidenceUnknown(message, "PNPM_INVALID_RESOLUTION");
  };

  if (!Object.hasOwn(raw, "resolution") || !isSafeObject(raw["resolution"])) {
    failResolution("Invalid or missing pnpm resolution object");
  } else {
    const res = raw["resolution"];
    const hasType = Object.hasOwn(res, "type");
    const rawType = hasType ? res["type"] : undefined;
    const hasTarball = Object.hasOwn(res, "tarball");
    const hasRepo = Object.hasOwn(res, "repo");
    const hasCommit = Object.hasOwn(res, "commit");
    const hasDirectory = Object.hasOwn(res, "directory");
    const hasUrl = Object.hasOwn(res, "url");
    const hasBin = Object.hasOwn(res, "bin");
    const hasArchive = Object.hasOwn(res, "archive");
    const hasPrefix = Object.hasOwn(res, "prefix");
    const hasGitHosted = Object.hasOwn(res, "gitHosted");
    const hasIntegrity = Object.hasOwn(res, "integrity");

    if (hasType && (typeof rawType !== "string" || !VALID_RESOLUTION_TYPES.has(rawType))) {
      failResolution("Unsupported or invalid pnpm resolution type");
    } else if (rawType === "binary") {
      if (hasTarball || hasRepo || hasCommit || hasDirectory || hasGitHosted) {
        failResolution("Conflicting pnpm binary resolution fields");
      } else {
        const rawUrl = res["url"];
        const rawIntegrity = res["integrity"];
        const rawArchive = res["archive"];
        const rawBin = res["bin"];

        const urlRes =
          typeof rawUrl === "string" && rawUrl.length > 0 ? canonicalizeUrl(rawUrl) : null;
        const sriRes =
          typeof rawIntegrity === "string" && rawIntegrity.length > 0
            ? canonicalizeSriSet(rawIntegrity)
            : null;
        const archiveValid =
          typeof rawArchive === "string" && VALID_BINARY_ARCHIVES.has(rawArchive);
        const binValid = isValidBinaryBin(rawBin, effectiveName);
        const prefixValid = !hasPrefix || isValidBinaryPrefix(res["prefix"]);

        if (
          !hasUrl ||
          urlRes === null ||
          !urlRes.ok ||
          (urlRes.value.scheme !== "https" && urlRes.value.scheme !== "http") ||
          !hasIntegrity ||
          sriRes === null ||
          !sriRes.ok ||
          !hasArchive ||
          !archiveValid ||
          !hasBin ||
          !binValid ||
          !prefixValid
        ) {
          failResolution("Binary resolution requires valid url, integrity, archive, and bin");
        } else {
          sourceKind = evidencePresent("binary");
          resolvedUrl = evidencePresent(urlRes.value);
          localPath = evidenceAbsent();
          integrity = evidencePresent(sriRes.value);
          gitHosted = evidencePresent(false);
        }
      }
    } else if (rawType === "directory" || (!hasType && hasDirectory)) {
      if (
        hasTarball ||
        hasRepo ||
        hasCommit ||
        hasUrl ||
        hasBin ||
        hasArchive ||
        hasPrefix ||
        hasGitHosted
      ) {
        failResolution("Conflicting pnpm directory resolution fields");
      } else {
        const rawDir = res["directory"];
        integrity = parseOptionalIntegrity(res, file, locator, diagnostics);
        resolvedUrl = evidenceAbsent();
        gitHosted = evidencePresent(false);
        if (typeof rawDir !== "string" || rawDir.length === 0) {
          pushError(diagnostics, "PNPM_INVALID_RESOLUTION", file, locator, "Invalid directory resolution path");
          sourceKind = evidenceUnknown("Invalid directory resolution path", "PNPM_INVALID_RESOLUTION");
          localPath = evidenceUnknown("Invalid directory resolution path", "PNPM_INVALID_RESOLUTION");
        } else {
          const cls = canonicalizeLocalPath(rawDir, lockfileDir);
          if (cls.kind === "within_repo" || cls.kind === "unsafe_escape") {
            sourceKind = evidencePresent("directory");
            localPath = evidencePresent(cls);
          } else {
            const code = cls.code ?? "PNPM_INVALID_LOCAL_PATH";
            pushError(diagnostics, code, file, locator, "Invalid directory resolution path");
            sourceKind = evidenceUnknown("Invalid directory resolution path", code);
            localPath = evidenceUnknown("Invalid directory resolution path", code);
          }
        }
      }
    } else if (rawType === "git" || (!hasType && (hasRepo || hasCommit))) {
      if (
        hasTarball ||
        hasDirectory ||
        hasUrl ||
        hasBin ||
        hasArchive ||
        hasPrefix ||
        hasGitHosted
      ) {
        failResolution("Conflicting pnpm git resolution fields");
      } else {
        const rawRepo = res["repo"];
        const rawCommit = res["commit"];
        integrity = parseOptionalIntegrity(res, file, locator, diagnostics);
        localPath = evidenceAbsent();
        const commitValid =
          typeof rawCommit === "string" &&
          GIT_COMMIT_SHA_RE.test(rawCommit) &&
          !ZERO_OID_RE.test(rawCommit);
        if (typeof rawRepo !== "string" || rawRepo.length === 0 || !commitValid) {
          const msg = "Git resolution requires non-empty repo and valid commit SHA";
          pushError(diagnostics, "PNPM_INVALID_RESOLUTION", file, locator, msg);
          sourceKind = evidenceUnknown(msg, "PNPM_INVALID_RESOLUTION");
          resolvedUrl = evidenceUnknown(msg, "PNPM_INVALID_RESOLUTION");
          gitHosted = evidenceUnknown(msg, "PNPM_INVALID_RESOLUTION");
        } else {
          const urlRes = canonicalizeUrl(rawRepo, { gitHosted: true });
          if (!urlRes.ok) {
            pushError(diagnostics, urlRes.code, file, locator, "Invalid git resolution URL");
            sourceKind = evidenceUnknown("Invalid git resolution URL", urlRes.code);
            resolvedUrl = evidenceUnknown("Invalid git resolution URL", urlRes.code);
            gitHosted = evidenceUnknown("Invalid git resolution URL", urlRes.code);
          } else {
            sourceKind = evidencePresent("git");
            resolvedUrl = evidencePresent(urlRes.value);
            gitHosted = evidencePresent(true);
          }
        }
      }
    } else if (rawType === "tarball" || (!hasType && hasTarball)) {
      if (hasRepo || hasCommit || hasDirectory || hasUrl || hasBin || hasArchive || hasPrefix) {
        failResolution("Conflicting pnpm tarball resolution fields");
      } else {
        integrity = parseOptionalIntegrity(res, file, locator, diagnostics);
        localPath = evidenceAbsent();
        let gitHostedInvalid = false;
        let gitHostedFlag = false;
        if (hasGitHosted) {
          if (typeof res["gitHosted"] === "boolean") {
            gitHostedFlag = res["gitHosted"];
          } else {
            gitHostedInvalid = true;
            pushError(
              diagnostics,
              "PNPM_INVALID_RESOLUTION",
              file,
              locator,
              "Invalid gitHosted flag in tarball resolution",
            );
          }
        }
        const rawTarball = res["tarball"];
        if (typeof rawTarball !== "string" || rawTarball.length === 0) {
          pushError(diagnostics, "PNPM_INVALID_RESOLUTION", file, locator, "Invalid tarball resolution URL");
          sourceKind = evidenceUnknown("Invalid tarball resolution URL", "PNPM_INVALID_RESOLUTION");
          resolvedUrl = evidenceUnknown("Invalid tarball resolution URL", "PNPM_INVALID_RESOLUTION");
          gitHosted = evidenceUnknown("Invalid tarball resolution URL", "PNPM_INVALID_RESOLUTION");
        } else {
          const urlRes = canonicalizeUrl(rawTarball, { gitHosted: gitHostedFlag });
          if (!urlRes.ok) {
            pushError(diagnostics, urlRes.code, file, locator, "Invalid tarball resolution URL");
            sourceKind = evidenceUnknown("Invalid tarball resolution URL", urlRes.code);
            resolvedUrl = evidenceUnknown("Invalid tarball resolution URL", urlRes.code);
            gitHosted = evidenceUnknown("Invalid tarball resolution URL", urlRes.code);
          } else {
            sourceKind = evidencePresent("tarball");
            resolvedUrl = evidencePresent(urlRes.value);
            gitHosted = gitHostedInvalid
              ? evidenceUnknown(
                  "Invalid gitHosted flag in tarball resolution",
                  "PNPM_INVALID_RESOLUTION",
                )
              : evidencePresent(urlRes.value.isGitHosted);
          }
        }
      }
    } else if (
      (!hasType || rawType === "registry") &&
      hasIntegrity &&
      !hasTarball &&
      !hasRepo &&
      !hasCommit &&
      !hasDirectory &&
      !hasUrl &&
      !hasBin &&
      !hasArchive &&
      !hasPrefix &&
      !hasGitHosted
    ) {
      sourceKind = evidencePresent("registry");
      resolvedUrl = evidenceAbsent();
      localPath = evidenceAbsent();
      gitHosted = evidencePresent(false);
      integrity = parseOptionalIntegrity(res, file, locator, diagnostics);
    } else {
      failResolution("Unsupported or contradictory pnpm resolution object");
    }
  }

  return {
    locator,
    effectiveName,
    explicitName,
    derivedName,
    version,
    sourceKind: sourceKind!,
    resolvedUrl: resolvedUrl!,
    localPath: localPath!,
    integrity: integrity!,
    hasInstallScript: evidenceUnsupported(UNSUPPORTED_INSTALL_SCRIPT_REASON),
    prepare,
    bin: evidenceUnsupported(UNSUPPORTED_BIN_MAP_REASON),
    hasBin,
    inBundle: evidenceUnsupported(UNSUPPORTED_IN_BUNDLE_REASON),
    patched: evidenceUnsupported(UNSUPPORTED_PATCHED_REASON),
    isLink: evidenceUnsupported(UNSUPPORTED_IS_LINK_REASON),
    gitHosted: gitHosted!,
  };
}

function normalizePnpmSnapshotEntry(
  snapshotKey: string,
  raw: SafeParsedValue,
  file: string,
  diagnostics: Diagnostic[],
): NormalizedPnpmSnapshotEntry {
  const baseKey = parsePnpmSnapshotBaseKey(snapshotKey);
  if (baseKey === null) {
    pushError(diagnostics, "PNPM_INVALID_SNAPSHOT_KEY", file, snapshotKey, "Invalid pnpm snapshot key");
    return {
      snapshotKey,
      basePackageKey: "",
      patched: evidenceUnknown("Invalid pnpm snapshot key", "PNPM_INVALID_SNAPSHOT_KEY"),
      optional: evidenceUnknown("Invalid pnpm snapshot key", "PNPM_INVALID_SNAPSHOT_KEY"),
    };
  }

  if (!isSafeObject(raw)) {
    pushError(
      diagnostics,
      "PNPM_INVALID_SNAPSHOT_ENTRY",
      file,
      snapshotKey,
      "pnpm snapshot entry must be a mapping object",
    );
    return {
      snapshotKey,
      basePackageKey: baseKey,
      patched: evidenceUnknown("Invalid pnpm snapshot entry", "PNPM_INVALID_SNAPSHOT_ENTRY"),
      optional: evidenceUnknown("Invalid pnpm snapshot entry", "PNPM_INVALID_SNAPSHOT_ENTRY"),
    };
  }

  const patched = parseOptionalBooleanField(
    raw,
    "patched",
    file,
    snapshotKey,
    "PNPM_INVALID_SNAPSHOT_ENTRY",
    diagnostics,
  );
  const optional = parseOptionalBooleanField(
    raw,
    "optional",
    file,
    snapshotKey,
    "PNPM_INVALID_SNAPSHOT_ENTRY",
    diagnostics,
  );

  return { snapshotKey, basePackageKey: baseKey, patched, optional };
}

function validateOverridesSide(
  present: boolean,
  raw: SafeParsedValue | undefined,
  file: string,
  diagnostics: Diagnostic[],
): Evidence<Readonly<Record<string, CanonicalTreeValue>>> {
  if (!present) return evidenceAbsent();
  if (!isSafeObject(raw)) {
    pushError(diagnostics, "PNPM_INVALID_OVERRIDES", file, null, "pnpm overrides must be a mapping object");
    return evidenceUnknown("pnpm overrides must be a mapping object", "PNPM_INVALID_OVERRIDES");
  }
  const keys = Object.keys(raw).sort(compareCodePoint);
  for (const key of keys) {
    if (!isValidNonEmptyScalar(raw[key])) {
      pushError(
        diagnostics,
        "PNPM_INVALID_OVERRIDES",
        file,
        key,
        "pnpm overrides entries must be non-empty strings",
      );
      return evidenceUnknown("Invalid pnpm overrides entry", "PNPM_INVALID_OVERRIDES");
    }
  }
  const treeRes = canonicalizeNestedTree(raw);
  if (!treeRes.ok || !isSafeObject(treeRes.tree)) {
    pushError(diagnostics, "PNPM_INVALID_OVERRIDES", file, null, "Invalid pnpm overrides mapping");
    return evidenceUnknown("Invalid pnpm overrides mapping", "PNPM_INVALID_OVERRIDES");
  }
  return evidencePresent(treeRes.tree as Readonly<Record<string, CanonicalTreeValue>>);
}

function validatePatchedDependenciesSide(
  present: boolean,
  raw: SafeParsedValue | undefined,
  file: string,
  diagnostics: Diagnostic[],
): Evidence<Readonly<Record<string, PatchedDependencyEntry>>> {
  if (!present) return evidenceAbsent();
  if (!isSafeObject(raw)) {
    pushError(
      diagnostics,
      "PNPM_INVALID_PATCHED_DEP",
      file,
      null,
      "pnpm patchedDependencies must be a mapping object",
    );
    return evidenceUnknown(
      "pnpm patchedDependencies must be a mapping object",
      "PNPM_INVALID_PATCHED_DEP",
    );
  }
  const map = Object.create(null) as Record<string, PatchedDependencyEntry>;
  const keys = Object.keys(raw).sort(compareCodePoint);
  for (const key of keys) {
    const entry = raw[key];
    if (!isSafeObject(entry)) {
      pushError(
        diagnostics,
        "PNPM_INVALID_PATCHED_DEP",
        file,
        key,
        "pnpm patchedDependencies entry must be a mapping object",
      );
      map[key] = {
        key,
        path: evidenceUnknown("Invalid patchedDependency entry", "PNPM_INVALID_PATCHED_DEP"),
        hash: evidenceUnknown("Invalid patchedDependency entry", "PNPM_INVALID_PATCHED_DEP"),
      };
      continue;
    }

    let pathEv: Evidence<string>;
    if (Object.hasOwn(entry, "path") && isValidNonEmptyScalar(entry["path"])) {
      pathEv = evidencePresent(entry["path"]);
    } else {
      pushError(
        diagnostics,
        "PNPM_INVALID_PATCHED_DEP",
        file,
        key,
        "Invalid path in pnpm patchedDependencies entry",
      );
      pathEv = evidenceUnknown(
        "Invalid path in pnpm patchedDependencies entry",
        "PNPM_INVALID_PATCHED_DEP",
      );
    }

    let hashEv: Evidence<string>;
    if (Object.hasOwn(entry, "hash") && isValidNonEmptyScalar(entry["hash"])) {
      hashEv = evidencePresent(entry["hash"]);
    } else {
      pushError(
        diagnostics,
        "PNPM_INVALID_PATCHED_DEP",
        file,
        key,
        "Invalid hash in pnpm patchedDependencies entry",
      );
      hashEv = evidenceUnknown(
        "Invalid hash in pnpm patchedDependencies entry",
        "PNPM_INVALID_PATCHED_DEP",
      );
    }

    map[key] = { key, path: pathEv, hash: hashEv };
  }
  return evidencePresent(map);
}

export function normalizePnpmPair(
  file: string,
  baseText: string | null,
  headText: string | null,
  options?: ParseOptions,
): NormalizedLockDelta {
  const changeKind: "diff" | "baseline" = baseText === null ? "baseline" : "diff";
  const diagnostics: Diagnostic[] = [];

  if (headText === null) {
    pushError(
      diagnostics,
      "PNPM_MISSING_HEAD",
      file,
      null,
      "Head lockfile content is required; deleted lockfiles must be skipped before normalization",
    );
    return emptyDelta(file, changeKind, diagnostics);
  }

  let baseDoc: PnpmLayerAResult | null = null;
  if (baseText !== null) {
    baseDoc = parsePnpmLayerA(baseText, file, options, diagnostics);
  }
  const headDoc = parsePnpmLayerA(headText, file, options, diagnostics);

  if ((baseText !== null && baseDoc === null) || headDoc === null) {
    return emptyDelta(file, changeKind, diagnostics);
  }

  const lockfileDir = extractLockfileDir(file);

  // Layer B: packages table
  const basePackages = baseDoc?.packages ?? null;
  const headPackages = headDoc.packages;
  const pkgKeys = new Set<string>();
  if (basePackages !== null) {
    for (const key of Object.keys(basePackages)) pkgKeys.add(key);
  }
  for (const key of Object.keys(headPackages)) pkgKeys.add(key);

  const changedPairs: ChangedPair<NormalizedPackageEntry>[] = [];
  const added: NormalizedPackageEntry[] = [];
  const removed: NormalizedPackageEntry[] = [];
  let unchangedCount = 0;

  for (const pkgKey of [...pkgKeys].sort(compareCodePoint)) {
    const inBase = basePackages !== null && Object.hasOwn(basePackages, pkgKey);
    const inHead = Object.hasOwn(headPackages, pkgKey);
    const rawBase = inBase ? basePackages![pkgKey] : undefined;
    const rawHead = inHead ? headPackages[pkgKey] : undefined;

    if (inBase && inHead && structuralDeepEqual(rawBase, rawHead)) {
      unchangedCount += 1;
      continue;
    }

    if (inBase && inHead) {
      changedPairs.push({
        key: pkgKey,
        base: normalizePnpmPackageEntry(pkgKey, rawBase!, lockfileDir, file, diagnostics),
        head: normalizePnpmPackageEntry(pkgKey, rawHead!, lockfileDir, file, diagnostics),
      });
    } else if (inHead) {
      added.push(normalizePnpmPackageEntry(pkgKey, rawHead!, lockfileDir, file, diagnostics));
    } else if (inBase) {
      removed.push(normalizePnpmPackageEntry(pkgKey, rawBase!, lockfileDir, file, diagnostics));
    }
  }

  // Layer B: snapshots table (CRIT-3)
  const baseSnapshots = baseDoc?.snapshots ?? null;
  const headSnapshots = headDoc.snapshots;
  const snapKeys = new Set<string>();
  if (baseSnapshots !== null) {
    for (const key of Object.keys(baseSnapshots)) snapKeys.add(key);
  }
  for (const key of Object.keys(headSnapshots)) snapKeys.add(key);

  const snapshotChangedPairs: ChangedPair<NormalizedPnpmSnapshotEntry>[] = [];
  const snapshotAdded: NormalizedPnpmSnapshotEntry[] = [];
  const snapshotRemoved: NormalizedPnpmSnapshotEntry[] = [];
  let snapshotUnchangedCount = 0;

  for (const snapKey of [...snapKeys].sort(compareCodePoint)) {
    const inBase = baseSnapshots !== null && Object.hasOwn(baseSnapshots, snapKey);
    const inHead = Object.hasOwn(headSnapshots, snapKey);
    const rawBase = inBase ? baseSnapshots![snapKey] : undefined;
    const rawHead = inHead ? headSnapshots[snapKey] : undefined;

    if (inBase && inHead && structuralDeepEqual(rawBase, rawHead)) {
      snapshotUnchangedCount += 1;
      continue;
    }

    if (inBase && inHead) {
      snapshotChangedPairs.push({
        key: snapKey,
        base: normalizePnpmSnapshotEntry(snapKey, rawBase!, file, diagnostics),
        head: normalizePnpmSnapshotEntry(snapKey, rawHead!, file, diagnostics),
      });
    } else if (inHead) {
      snapshotAdded.push(normalizePnpmSnapshotEntry(snapKey, rawHead!, file, diagnostics));
    } else if (inBase) {
      snapshotRemoved.push(normalizePnpmSnapshotEntry(snapKey, rawBase!, file, diagnostics));
    }
  }

  // Layer B: overrides (delta-dependent)
  let overridesBase: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  let overridesHead: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  if (
    changeKind === "diff" &&
    baseDoc !== null &&
    baseDoc.hasOverrides === headDoc.hasOverrides &&
    structuralDeepEqual(baseDoc.overrides, headDoc.overrides)
  ) {
    overridesBase = evidenceAbsent();
    overridesHead = evidenceAbsent();
  } else {
    overridesBase = validateOverridesSide(
      baseDoc?.hasOverrides ?? false,
      baseDoc?.overrides,
      file,
      diagnostics,
    );
    overridesHead = validateOverridesSide(
      headDoc.hasOverrides,
      headDoc.overrides,
      file,
      diagnostics,
    );
  }

  // Layer B: patchedDependencies (delta-dependent)
  let patchedDependenciesBase: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>;
  let patchedDependenciesHead: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>;
  if (
    changeKind === "diff" &&
    baseDoc !== null &&
    baseDoc.hasPatchedDependencies === headDoc.hasPatchedDependencies &&
    structuralDeepEqual(baseDoc.patchedDependencies, headDoc.patchedDependencies)
  ) {
    patchedDependenciesBase = evidenceAbsent();
    patchedDependenciesHead = evidenceAbsent();
  } else {
    patchedDependenciesBase = validatePatchedDependenciesSide(
      baseDoc?.hasPatchedDependencies ?? false,
      baseDoc?.patchedDependencies,
      file,
      diagnostics,
    );
    patchedDependenciesHead = validatePatchedDependenciesSide(
      headDoc.hasPatchedDependencies,
      headDoc.patchedDependencies,
      file,
      diagnostics,
    );
  }

  diagnostics.sort(compareDiagnostics);

  return {
    file,
    format: "pnpm-v9",
    changeKind,
    changedPairs,
    added,
    removed,
    unchangedCount,
    snapshotChangedPairs,
    snapshotAdded,
    snapshotRemoved,
    snapshotUnchangedCount,
    overridesBase,
    overridesHead,
    patchedDependenciesBase,
    patchedDependenciesHead,
    diagnostics,
  };
}
