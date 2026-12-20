import {
  canonicalizeBin,
  canonicalizeLocalPath,
  canonicalizeSriSet,
  canonicalizeUrl,
  compareCodePoint,
} from "../core/canonical.js";
import { MAX_SCALAR_BYTES, checkScalarBytes } from "../core/limits.js";
import {
  DIAGNOSTIC_LEVEL_RANK,
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type BinMap,
  type CanonicalUrl,
  type ChangedPair,
  type Diagnostic,
  type Evidence,
  type LocalPathClassification,
  type NormalizedLockDelta,
  type NormalizedPackageEntry,
  type SourceKind,
  type SriSet,
} from "../core/model.js";
import {
  isSafeObject,
  parseSafeJson,
  type ParseOptions,
  type SafeParsedObject,
  type SafeParsedValue,
} from "./parse.js";

const CONTROL_OR_WHITESPACE_RE = /[\x00-\x20\x7f]/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const DRIVE_PREFIX_RE = /^[A-Za-z]:/;
const BARE_DRIVE_LOCAL_RE = /^[A-Za-z]:(?!\/\/)/;
const FILE_SCHEME_RE = /^file:/i;
const NETWORK_OR_GIT_SCHEME_RE = /^(?:https?|git|git\+https?|git\+http|git\+ssh|ssh):\/\//i;
const GIT_SCHEMES: ReadonlySet<string> = new Set([
  "git",
  "git+https",
  "git+http",
  "git+ssh",
  "ssh",
]);
const DEP_SOURCE_FIELDS: readonly string[] = [
  "resolved",
  "integrity",
  "link",
  "inBundle",
  "patched",
];
const UNSUPPORTED_TOP_LEVEL_REASON =
  "npm lockfile v3 does not contain top-level overrides or patchedDependencies";
const UNSUPPORTED_PREPARE_REASON = "npm lockfile v3 does not record prepare separately";
const UNSUPPORTED_HAS_BIN_REASON = "npm lockfile v3 records bin map instead of hasBin";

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

function emptyDelta(
  file: string,
  changeKind: "diff" | "baseline",
  diagnostics: Diagnostic[],
): NormalizedLockDelta {
  diagnostics.sort(compareDiagnostics);
  return {
    file,
    format: "npm-v3",
    changeKind,
    changedPairs: [],
    added: [],
    removed: [],
    unchangedCount: 0,
    snapshotChangedPairs: [],
    snapshotAdded: [],
    snapshotRemoved: [],
    snapshotUnchangedCount: 0,
    overridesBase: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    overridesHead: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    patchedDependenciesBase: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    patchedDependenciesHead: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    diagnostics,
  };
}

function extractLockfileDir(file: string): string {
  const idx = file.lastIndexOf("/");
  return idx === -1 ? "" : file.slice(0, idx);
}

function hasNodeModulesSegment(locator: string): boolean {
  return locator.split("/").some((seg) => seg === "node_modules");
}

function isCleanRelativePosixPath(locator: string): boolean {
  if (
    locator.length === 0 ||
    !checkScalarBytes(locator, MAX_SCALAR_BYTES).ok ||
    locator.startsWith("/") ||
    locator.endsWith("/") ||
    locator.includes("\\") ||
    CONTROL_CHAR_RE.test(locator) ||
    DRIVE_PREFIX_RE.test(locator)
  ) {
    return false;
  }
  for (const seg of locator.split("/")) {
    if (seg.length === 0 || seg === "." || seg === "..") return false;
  }
  return true;
}

function hasDepSourceField(obj: SafeParsedObject): boolean {
  for (const field of DEP_SOURCE_FIELDS) {
    if (Object.hasOwn(obj, field)) return true;
  }
  return false;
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
    return !scope.startsWith("@") && !pkg.startsWith("@") && isValidNameSegment(scope) && isValidNameSegment(pkg);
  }

  if (value.includes("/")) return false;
  return isValidNameSegment(value);
}

function deriveNpmPackageName(locator: string): string | null {
  if (!isCleanRelativePosixPath(locator)) {
    return null;
  }
  const segs = locator.split("/");
  const firstNm = segs.indexOf("node_modules");
  if (firstNm === -1) {
    return null;
  }
  let i = firstNm;
  let lastPkgName: string | null = null;
  while (i < segs.length) {
    if (segs[i] !== "node_modules") {
      return null;
    }
    i += 1;
    if (i >= segs.length) {
      return null;
    }
    const seg = segs[i]!;
    if (seg.startsWith("@")) {
      if (i + 1 >= segs.length) {
        return null;
      }
      const pkgSeg = segs[i + 1]!;
      if (pkgSeg === "node_modules") {
        return null;
      }
      const candidate = `${seg}/${pkgSeg}`;
      if (!isValidNpmPackageName(candidate)) {
        return null;
      }
      lastPkgName = candidate;
      i += 2;
    } else {
      if (seg === "node_modules" || !isValidNpmPackageName(seg)) {
        return null;
      }
      lastPkgName = seg;
      i += 1;
    }
  }
  return lastPkgName;
}

function isBareLocalPath(value: string): boolean {
  return (
    value.startsWith("/") ||
    value.startsWith("\\") ||
    value.startsWith("./") ||
    value.startsWith("../") ||
    value.startsWith(".\\") ||
    value.startsWith("..\\") ||
    BARE_DRIVE_LOCAL_RE.test(value)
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

function parseOptionalBooleanField(
  raw: SafeParsedObject,
  field: string,
  file: string,
  locator: string,
  diagnostics: Diagnostic[],
): Evidence<boolean> {
  if (!Object.hasOwn(raw, field)) return evidenceAbsent();
  const value = raw[field];
  if (typeof value === "boolean") return evidencePresent(value);
  pushError(diagnostics, "NPM_INVALID_FIELD", file, locator, `Invalid boolean field "${field}"`);
  return evidenceUnknown(`Invalid boolean field "${field}"`, "NPM_INVALID_FIELD");
}

function parseNpmLayerA(
  text: string,
  file: string,
  options: ParseOptions | undefined,
  diagnostics: Diagnostic[],
): SafeParsedObject | null {
  const parsed = parseSafeJson(text, file, options);
  if (!parsed.ok) {
    diagnostics.push(parsed.diagnostic);
    return null;
  }
  const root = parsed.value;
  if (!isSafeObject(root)) {
    pushError(diagnostics, "NPM_INVALID_DOCUMENT", file, null, "npm lockfile root must be an object");
    return null;
  }
  if (!Object.hasOwn(root, "lockfileVersion") || root["lockfileVersion"] !== 3) {
    pushError(
      diagnostics,
      "NPM_UNSUPPORTED_LOCKFILE_VERSION",
      file,
      null,
      "Unsupported npm lockfileVersion; only v3 is supported",
    );
    return null;
  }
  if (!Object.hasOwn(root, "packages") || !isSafeObject(root["packages"])) {
    pushError(
      diagnostics,
      "NPM_INVALID_PACKAGES_MAP",
      file,
      null,
      "npm lockfile packages must be an object map",
    );
    return null;
  }
  return root["packages"];
}

function makeUnknownNpmEntry(locator: string, derivedName: Evidence<string>): NormalizedPackageEntry {
  const unknownReason = "Invalid npm package entry";
  return {
    locator,
    effectiveName: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    explicitName: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    derivedName,
    version: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    sourceKind: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    resolvedUrl: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    localPath: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    integrity: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    hasInstallScript: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    prepare: evidenceUnsupported(UNSUPPORTED_PREPARE_REASON),
    bin: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    hasBin: evidenceUnsupported(UNSUPPORTED_HAS_BIN_REASON),
    inBundle: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    patched: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    isLink: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
    gitHosted: evidenceUnknown(unknownReason, "NPM_INVALID_ENTRY"),
  };
}

function normalizeNpmEntry(
  locator: string,
  raw: SafeParsedValue,
  lockfileDir: string,
  file: string,
  diagnostics: Diagnostic[],
): NormalizedPackageEntry {
  const derivedRaw = deriveNpmPackageName(locator);
  let derivedName: Evidence<string>;
  if (derivedRaw === null) {
    pushError(diagnostics, "NPM_INVALID_LOCATOR", file, locator, "Invalid package locator");
    derivedName = evidenceUnknown("Invalid package locator", "NPM_INVALID_LOCATOR");
  } else {
    derivedName = evidencePresent(derivedRaw);
  }

  if (!isSafeObject(raw)) {
    pushError(diagnostics, "NPM_INVALID_ENTRY", file, locator, "Package entry must be an object");
    return makeUnknownNpmEntry(locator, derivedName);
  }

  let explicitName: Evidence<string>;
  if (!Object.hasOwn(raw, "name")) {
    explicitName = evidenceAbsent();
  } else {
    const rawName = raw["name"];
    if (typeof rawName === "string" && isValidNpmPackageName(rawName)) {
      explicitName = evidencePresent(rawName);
    } else {
      pushError(diagnostics, "NPM_INVALID_FIELD", file, locator, "Invalid package name field");
      explicitName = evidenceUnknown("Invalid package name field", "NPM_INVALID_FIELD");
    }
  }

  const effectiveName: Evidence<string> =
    explicitName.status === "absent" ? derivedName : explicitName;

  let version: Evidence<string>;
  if (!Object.hasOwn(raw, "version")) {
    version = evidenceAbsent();
  } else {
    const rawVersion = raw["version"];
    if (
      typeof rawVersion === "string" &&
      rawVersion.length > 0 &&
      !CONTROL_CHAR_RE.test(rawVersion) &&
      checkScalarBytes(rawVersion, MAX_SCALAR_BYTES).ok
    ) {
      version = evidencePresent(rawVersion);
    } else {
      pushError(diagnostics, "NPM_INVALID_FIELD", file, locator, "Invalid package version field");
      version = evidenceUnknown("Invalid package version field", "NPM_INVALID_FIELD");
    }
  }

  const isLink = parseOptionalBooleanField(raw, "link", file, locator, diagnostics);
  const inBundle = parseOptionalBooleanField(raw, "inBundle", file, locator, diagnostics);
  const patched = parseOptionalBooleanField(raw, "patched", file, locator, diagnostics);
  const hasInstallScript = parseOptionalBooleanField(
    raw,
    "hasInstallScript",
    file,
    locator,
    diagnostics,
  );

  let bin: Evidence<BinMap>;
  if (!Object.hasOwn(raw, "bin")) {
    bin = evidenceAbsent();
  } else {
    const rawBin = raw["bin"];
    if (typeof rawBin === "string" && effectiveName.status !== "present") {
      pushError(
        diagnostics,
        "NPM_INVALID_BIN",
        file,
        locator,
        "Cannot canonicalize string bin without valid package name",
      );
      bin = evidenceUnknown(
        "Cannot canonicalize string bin without valid package name",
        "NPM_INVALID_BIN",
      );
    } else {
      const binRes = canonicalizeBin(
        rawBin,
        effectiveName.status === "present" ? effectiveName.value : "",
      );
      if (binRes.ok) {
        bin = evidencePresent(binRes.value);
      } else {
        pushError(diagnostics, binRes.code, file, locator, "Invalid package bin field");
        bin = evidenceUnknown("Invalid package bin field", binRes.code);
      }
    }
  }

  let integrity: Evidence<SriSet>;
  if (!Object.hasOwn(raw, "integrity")) {
    integrity = evidenceAbsent();
  } else {
    const rawIntegrity = raw["integrity"];
    if (typeof rawIntegrity === "string") {
      const sriRes = canonicalizeSriSet(rawIntegrity);
      if (sriRes.ok) {
        integrity = evidencePresent(sriRes.value);
      } else {
        pushError(diagnostics, sriRes.code, file, locator, "Invalid package integrity field");
        integrity = evidenceUnknown("Invalid package integrity field", sriRes.code);
      }
    } else {
      pushError(diagnostics, "NPM_INVALID_INTEGRITY", file, locator, "Invalid integrity field type");
      integrity = evidenceUnknown("Invalid integrity field type", "NPM_INVALID_INTEGRITY");
    }
  }

  let sourceKind: Evidence<SourceKind>;
  let resolvedUrl: Evidence<CanonicalUrl>;
  let localPath: Evidence<LocalPathClassification>;
  let gitHosted: Evidence<boolean>;

  const hasResolved = Object.hasOwn(raw, "resolved");
  const rawResolved = hasResolved ? raw["resolved"] : undefined;

  const classifyLocal = (value: string): void => {
    const cls = canonicalizeLocalPath(value, lockfileDir);
    if (cls.kind === "within_repo" || cls.kind === "unsafe_escape") {
      sourceKind = evidencePresent("directory");
      localPath = evidencePresent(cls);
      resolvedUrl = evidenceAbsent();
      gitHosted = evidencePresent(false);
    } else {
      const code = cls.code ?? "NPM_INVALID_LOCAL_PATH";
      pushError(diagnostics, code, file, locator, "Invalid local resolved path");
      sourceKind = evidenceUnknown("Invalid local resolved path", code);
      localPath = evidenceUnknown("Invalid local resolved path", code);
      resolvedUrl = evidenceAbsent();
      gitHosted = evidencePresent(false);
    }
  };

  if (isLink.status === "unknown") {
    sourceKind = evidenceUnknown("Cannot classify resolved source with invalid link flag", "NPM_INVALID_FIELD");
    resolvedUrl = evidenceUnknown("Cannot classify resolved source with invalid link flag", "NPM_INVALID_FIELD");
    localPath = evidenceAbsent();
    gitHosted = evidenceUnknown("Cannot classify resolved source with invalid link flag", "NPM_INVALID_FIELD");
  } else if (!hasResolved) {
    if (isLink.status === "present" && isLink.value) {
      pushError(diagnostics, "NPM_INVALID_LINK", file, locator, "Linked entry missing resolved path");
      sourceKind = evidenceUnknown("Linked entry missing resolved path", "NPM_INVALID_LINK");
      localPath = evidenceUnknown("Linked entry missing resolved path", "NPM_INVALID_LINK");
      resolvedUrl = evidenceAbsent();
      gitHosted = evidencePresent(false);
    } else {
      sourceKind = evidenceAbsent();
      resolvedUrl = evidenceAbsent();
      localPath = evidenceAbsent();
      gitHosted = evidenceAbsent();
    }
  } else if (typeof rawResolved !== "string" || rawResolved.length === 0) {
    pushError(diagnostics, "NPM_INVALID_RESOLVED", file, locator, "Invalid resolved field");
    sourceKind = evidenceUnknown("Invalid resolved field", "NPM_INVALID_RESOLVED");
    resolvedUrl = evidenceUnknown("Invalid resolved field", "NPM_INVALID_RESOLVED");
    localPath = evidenceAbsent();
    gitHosted = evidenceUnknown("Invalid resolved field", "NPM_INVALID_RESOLVED");
  } else if (isLink.status === "present" && isLink.value) {
    if (NETWORK_OR_GIT_SCHEME_RE.test(rawResolved)) {
      pushError(
        diagnostics,
        "NPM_INVALID_LINK",
        file,
        locator,
        "Linked entry must not use a network or git URL",
      );
      sourceKind = evidenceUnknown("Linked entry must not use a network or git URL", "NPM_INVALID_LINK");
      localPath = evidenceUnknown("Linked entry must not use a network or git URL", "NPM_INVALID_LINK");
      resolvedUrl = evidenceUnknown("Linked entry must not use a network or git URL", "NPM_INVALID_LINK");
      gitHosted = evidenceUnknown("Linked entry must not use a network or git URL", "NPM_INVALID_LINK");
    } else {
      classifyLocal(rawResolved);
    }
  } else if (FILE_SCHEME_RE.test(rawResolved) || isBareLocalPath(rawResolved)) {
    classifyLocal(rawResolved);
  } else {
    const urlRes = canonicalizeUrl(rawResolved);
    if (!urlRes.ok) {
      pushError(diagnostics, urlRes.code, file, locator, "Invalid resolved URL");
      sourceKind = evidenceUnknown("Invalid resolved URL", urlRes.code);
      resolvedUrl = evidenceUnknown("Invalid resolved URL", urlRes.code);
      localPath = evidenceAbsent();
      gitHosted = evidenceUnknown("Invalid resolved URL", urlRes.code);
    } else {
      const u = urlRes.value;
      resolvedUrl = evidencePresent(u);
      localPath = evidenceAbsent();
      gitHosted = evidencePresent(u.isGitHosted);
      if (GIT_SCHEMES.has(u.scheme)) {
        sourceKind = evidencePresent("git");
      } else if (u.isStandardRegistryTarball) {
        sourceKind = evidencePresent("registry");
      } else {
        sourceKind = evidencePresent("tarball");
      }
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
    integrity,
    hasInstallScript,
    prepare: evidenceUnsupported(UNSUPPORTED_PREPARE_REASON),
    bin,
    hasBin: evidenceUnsupported(UNSUPPORTED_HAS_BIN_REASON),
    inBundle,
    patched,
    isLink,
    gitHosted: gitHosted!,
  };
}

function isWorkspaceManifestSide(value: SafeParsedValue | undefined): boolean {
  return value === undefined || (isSafeObject(value) && !hasDepSourceField(value));
}

export function normalizeNpmPair(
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
      "NPM_MISSING_HEAD",
      file,
      null,
      "Head lockfile content is required; deleted lockfiles must be skipped before normalization",
    );
    return emptyDelta(file, changeKind, diagnostics);
  }

  let basePackages: SafeParsedObject | null = null;
  if (baseText !== null) {
    basePackages = parseNpmLayerA(baseText, file, options, diagnostics);
  }
  const headPackages = parseNpmLayerA(headText, file, options, diagnostics);

  if ((baseText !== null && basePackages === null) || headPackages === null) {
    return emptyDelta(file, changeKind, diagnostics);
  }

  const keySet = new Set<string>();
  if (basePackages !== null) {
    for (const key of Object.keys(basePackages)) keySet.add(key);
  }
  for (const key of Object.keys(headPackages)) keySet.add(key);
  const sortedKeys = [...keySet].sort(compareCodePoint);

  const lockfileDir = extractLockfileDir(file);
  const changedPairs: ChangedPair<NormalizedPackageEntry>[] = [];
  const added: NormalizedPackageEntry[] = [];
  const removed: NormalizedPackageEntry[] = [];
  let unchangedCount = 0;

  for (const locator of sortedKeys) {
    const inBase = basePackages !== null && Object.hasOwn(basePackages, locator);
    const inHead = Object.hasOwn(headPackages, locator);
    const rawBase = inBase ? basePackages![locator] : undefined;
    const rawHead = inHead ? headPackages[locator] : undefined;

    if (inBase && inHead && structuralDeepEqual(rawBase, rawHead)) {
      if (locator !== "" && hasNodeModulesSegment(locator)) {
        unchangedCount += 1;
      }
      continue;
    }

    if (locator === "") {
      if (inBase && !isSafeObject(rawBase)) {
        pushError(diagnostics, "NPM_INVALID_ENTRY", file, locator, "Root package entry must be an object");
      }
      if (inHead && !isSafeObject(rawHead)) {
        pushError(diagnostics, "NPM_INVALID_ENTRY", file, locator, "Root package entry must be an object");
      }
      continue;
    }

    if (
      !hasNodeModulesSegment(locator) &&
      isCleanRelativePosixPath(locator) &&
      isWorkspaceManifestSide(rawBase) &&
      isWorkspaceManifestSide(rawHead)
    ) {
      continue;
    }

    if (inBase && inHead) {
      const baseEntry = normalizeNpmEntry(locator, rawBase!, lockfileDir, file, diagnostics);
      const headEntry = normalizeNpmEntry(locator, rawHead!, lockfileDir, file, diagnostics);
      changedPairs.push({ key: locator, base: baseEntry, head: headEntry });
    } else if (inHead) {
      added.push(normalizeNpmEntry(locator, rawHead!, lockfileDir, file, diagnostics));
    } else if (inBase) {
      removed.push(normalizeNpmEntry(locator, rawBase!, lockfileDir, file, diagnostics));
    }
  }

  diagnostics.sort(compareDiagnostics);

  return {
    file,
    format: "npm-v3",
    changeKind,
    changedPairs,
    added,
    removed,
    unchangedCount,
    snapshotChangedPairs: [],
    snapshotAdded: [],
    snapshotRemoved: [],
    snapshotUnchangedCount: 0,
    overridesBase: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    overridesHead: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    patchedDependenciesBase: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    patchedDependenciesHead: evidenceUnsupported(UNSUPPORTED_TOP_LEVEL_REASON),
    diagnostics,
  };
}
