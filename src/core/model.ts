export type Evidence<T> =
  | { readonly status: "present"; readonly value: T }
  | { readonly status: "absent" }
  | { readonly status: "unsupported"; readonly reason?: string }
  | { readonly status: "unknown"; readonly reason: string; readonly code?: string };

export function evidencePresent<T>(value: T): Evidence<T> {
  return Object.freeze({ status: "present", value });
}

export function evidenceAbsent<T = never>(): Evidence<T> {
  return Object.freeze({ status: "absent" });
}

export function evidenceUnsupported<T = never>(reason?: string): Evidence<T> {
  return reason === undefined
    ? Object.freeze({ status: "unsupported" })
    : Object.freeze({ status: "unsupported", reason });
}

export function evidenceUnknown<T = never>(reason: string, code?: string): Evidence<T> {
  return code === undefined
    ? Object.freeze({ status: "unknown", reason })
    : Object.freeze({ status: "unknown", reason, code });
}

export type Severity = "critical" | "high" | "medium" | "info";
export type FailOnLevel = "critical" | "high" | "medium" | "none";
export type ScanStatus = "complete" | "incomplete";
export type ScanDecision = "pass" | "block" | "error";
export type FileRole = "lockfile" | "policy";
export type FileFormat =
  | "npm-v3"
  | "pnpm-v9"
  | "pnpm-workspace"
  | "package-json"
  | "npmrc"
  | "unknown";
export type FileChangeKind = "diff" | "baseline" | "deleted" | "ignored";
export type DiagnosticLevel = "error" | "info";

export const SEVERITY_RANK: Readonly<Record<Severity, number>> = Object.freeze({
  critical: 0,
  high: 1,
  medium: 2,
  info: 3,
});

export const DIAGNOSTIC_LEVEL_RANK: Readonly<Record<DiagnosticLevel, number>> = Object.freeze({
  error: 0,
  info: 1,
});

export type CanonicalUrl = {
  readonly scheme: string;
  readonly hostname: string;
  readonly effectivePort: number;
  readonly hostPort: string;
  readonly pathQuery: string;
  readonly publicUrl: string;
  readonly registryPkg: string | null;
  readonly isStandardRegistryTarball: boolean;
  readonly isGitHosted: boolean;
  readonly gitRepoKey: string | null;
};

export type SriAlgorithm = "sha512" | "sha384" | "sha256" | "sha1";

export type SriEntry = {
  readonly alg: SriAlgorithm;
  readonly digest: string;
};

export type SriSet = readonly SriEntry[];

export type SriComparisonOutcome =
  | "identical"
  | "weak_append_only"
  | "removed_all"
  | "downgraded_to_sha1"
  | "changed";

export type LocalPathUnsafeReason =
  | "posix_absolute"
  | "unc_path"
  | "windows_drive_absolute"
  | "windows_drive_relative"
  | "escapes_repo_root"
  | "double_encoded_escape";

export type LocalPathClassification =
  | { readonly kind: "within_repo"; readonly normalizedPath: string }
  | { readonly kind: "unsafe_escape"; readonly reason: LocalPathUnsafeReason }
  | { readonly kind: "unknown"; readonly reason: string; readonly code?: string };

export type BinMap = Readonly<Record<string, string>>;

export type CanonicalTreeValue =
  | string
  | number
  | boolean
  | null
  | readonly CanonicalTreeValue[]
  | { readonly [key: string]: CanonicalTreeValue };

export type SourceKind = "registry" | "tarball" | "git" | "directory" | "binary";

export type NormalizedPackageEntry = {
  readonly locator: string;
  readonly effectiveName: Evidence<string>;
  readonly explicitName: Evidence<string>;
  readonly derivedName: Evidence<string>;
  readonly version: Evidence<string>;
  readonly sourceKind: Evidence<SourceKind>;
  readonly resolvedUrl: Evidence<CanonicalUrl>;
  readonly localPath: Evidence<LocalPathClassification>;
  readonly integrity: Evidence<SriSet>;
  readonly hasInstallScript: Evidence<boolean>;
  readonly prepare: Evidence<boolean>;
  readonly bin: Evidence<BinMap>;
  readonly hasBin: Evidence<boolean>;
  readonly inBundle: Evidence<boolean>;
  readonly patched: Evidence<boolean>;
  readonly isLink: Evidence<boolean>;
  readonly gitHosted: Evidence<boolean>;
};

export type NormalizedPnpmSnapshotEntry = {
  readonly snapshotKey: string;
  readonly basePackageKey: string;
  readonly patched: Evidence<boolean>;
  readonly optional: Evidence<boolean>;
};

export type PatchedDependencyEntry = {
  readonly key: string;
  readonly path: Evidence<string>;
  readonly hash: Evidence<string>;
};

export type ChangedPair<T> = {
  readonly key: string;
  readonly base: T;
  readonly head: T;
};

export type Diagnostic = {
  readonly level: DiagnosticLevel;
  readonly code: string;
  readonly file: string | null;
  readonly entryKey: string | null;
  readonly message: string;
};

export type NormalizedLockDelta = {
  readonly file: string;
  readonly format: "npm-v3" | "pnpm-v9";
  readonly changeKind: "diff" | "baseline";
  readonly changedPairs: readonly ChangedPair<NormalizedPackageEntry>[];
  readonly added: readonly NormalizedPackageEntry[];
  readonly removed: readonly NormalizedPackageEntry[];
  readonly unchangedCount: number;
  readonly snapshotChangedPairs: readonly ChangedPair<NormalizedPnpmSnapshotEntry>[];
  readonly snapshotAdded: readonly NormalizedPnpmSnapshotEntry[];
  readonly snapshotRemoved: readonly NormalizedPnpmSnapshotEntry[];
  readonly snapshotUnchangedCount: number;
  readonly overridesBase: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  readonly overridesHead: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  readonly patchedDependenciesBase: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>;
  readonly patchedDependenciesHead: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>;
  readonly diagnostics: readonly Diagnostic[];
};

export type NpmrcPolicySnapshot = {
  readonly ignoreScripts: Evidence<boolean>;
  readonly defaultRegistry: Evidence<CanonicalUrl>;
  readonly scopedRegistries: Evidence<Readonly<Record<string, CanonicalUrl>>>;
};

export type PnpmWorkspacePolicySnapshot = {
  readonly allowBuilds: Evidence<Readonly<Record<string, boolean | string>>>;
  readonly onlyBuiltDependencies: Evidence<readonly string[]>;
  readonly ignoredBuiltDependencies: Evidence<readonly string[]>;
  readonly dangerouslyAllowAllBuilds: Evidence<boolean>;
  readonly trustPolicy: Evidence<string>;
  readonly trustPolicyExclude: Evidence<readonly string[]>;
  readonly minimumReleaseAge: Evidence<number>;
  readonly overrides: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  readonly patchedDependencies: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>;
};

export type PackageJsonPolicySnapshot = {
  readonly allowScripts: Evidence<Readonly<Record<string, boolean>>>;
  readonly overrides: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  readonly pnpmOnlyBuiltDependencies: Evidence<readonly string[]>;
  readonly pnpmNeverBuiltDependencies: Evidence<readonly string[]>;
  readonly pnpmOverrides: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  readonly pnpmPatchedDependencies: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>;
};

export type PolicyDelta =
  | {
      readonly file: string;
      readonly format: "npmrc";
      readonly changeKind: "diff" | "baseline" | "deleted";
      readonly base: NpmrcPolicySnapshot;
      readonly head: NpmrcPolicySnapshot;
      readonly diagnostics: readonly Diagnostic[];
    }
  | {
      readonly file: string;
      readonly format: "pnpm-workspace";
      readonly changeKind: "diff" | "baseline" | "deleted";
      readonly base: PnpmWorkspacePolicySnapshot;
      readonly head: PnpmWorkspacePolicySnapshot;
      readonly diagnostics: readonly Diagnostic[];
    }
  | {
      readonly file: string;
      readonly format: "package-json";
      readonly changeKind: "diff" | "baseline" | "deleted";
      readonly base: PackageJsonPolicySnapshot;
      readonly head: PackageJsonPolicySnapshot;
      readonly diagnostics: readonly Diagnostic[];
    };

export type MatchLayer = "exact" | "name_version" | "name_unique";

export type ModifiedPackagePair = {
  readonly matchLayer: MatchLayer;
  readonly base: NormalizedPackageEntry;
  readonly head: NormalizedPackageEntry;
};

export type AmbiguousGroup = {
  readonly effectiveName: string;
  readonly removed: readonly NormalizedPackageEntry[];
  readonly added: readonly NormalizedPackageEntry[];
  readonly tupleConserved: boolean;
};

export type PnpmPatchedAdded = {
  readonly basePackageKey: string;
  readonly addedContextCount: number;
  readonly totalHeadContextCount: number;
  readonly snapshotKeys: readonly string[];
};

export type LockChangeSet = {
  readonly file: string;
  readonly format: "npm-v3" | "pnpm-v9";
  readonly changeKind: "diff" | "baseline";
  readonly modified: readonly ModifiedPackagePair[];
  readonly added: readonly NormalizedPackageEntry[];
  readonly removed: readonly NormalizedPackageEntry[];
  readonly ambiguousGroups: readonly AmbiguousGroup[];
  readonly pnpmPatchedAdded: readonly PnpmPatchedAdded[];
  readonly overridesBase: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  readonly overridesHead: Evidence<Readonly<Record<string, CanonicalTreeValue>>>;
  readonly patchedDependenciesBase: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>;
  readonly patchedDependenciesHead: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>;
  readonly diagnostics: readonly Diagnostic[];
};

export type ScannedFile = {
  readonly path: string;
  readonly role: FileRole;
  readonly format: FileFormat;
  readonly changeKind: FileChangeKind;
};

export type ChangeSet = {
  readonly locks: readonly LockChangeSet[];
  readonly policies: readonly PolicyDelta[];
  readonly files: readonly ScannedFile[];
  readonly diagnostics: readonly Diagnostic[];
};

export type Finding = {
  readonly ruleId: string;
  readonly severity: Severity;
  readonly file: string;
  readonly subject: string;
  readonly entryKey: string;
  readonly before: string | null;
  readonly after: string | null;
  readonly message: string;
  readonly action: string;
};

export type CandidateFinding = Finding & {
  readonly changeKey: string;
  readonly allowHostTarget?: string;
};

export type ScanSummary = {
  readonly blockingCount: number;
  readonly warningCount: number;
  readonly diagnosticErrorCount: number;
  readonly bySeverity: Readonly<Record<Severity, number>>;
};

export type SuppressionsReport = {
  readonly allowHosts: readonly string[];
  readonly ignorePaths: readonly string[];
  readonly ignoreRules: readonly string[];
  readonly suppressedFindingCount: number;
  readonly ignoredFileCount: number;
};

export type OfflineScopeReport = {
  readonly npmV3: string;
  readonly pnpmV9: string;
  readonly provenanceAndCve: string;
};

export type ScanReport = {
  readonly toolVersion: string;
  readonly baseCommit: string | null;
  readonly headCommit: string | null;
  readonly status: ScanStatus;
  readonly decision: ScanDecision;
  readonly failOn: FailOnLevel;
  readonly summary: ScanSummary;
  readonly files: readonly ScannedFile[];
  readonly findings: readonly Finding[];
  readonly diagnostics: readonly Diagnostic[];
  readonly suppressions: SuppressionsReport;
  readonly offlineScope: OfflineScopeReport;
};

export type ScanReportJsonV1 = {
  schemaVersion: "1.0";
  toolVersion: string;
  mode: "offline";
  baseCommit: string | null;
  headCommit: string | null;
  status: ScanStatus;
  decision: ScanDecision;
  failOn: FailOnLevel;
  summary: {
    blockingCount: number;
    warningCount: number;
    diagnosticErrorCount: number;
    bySeverity: Record<Severity, number>;
  };
  files: Array<{
    path: string;
    role: FileRole;
    format: FileFormat;
    changeKind: FileChangeKind;
  }>;
  findings: Array<{
    ruleId: string;
    severity: Severity;
    file: string;
    subject: string;
    entryKey: string;
    before: string | null;
    after: string | null;
    message: string;
    action: string;
  }>;
  diagnostics: Array<{
    level: DiagnosticLevel;
    code: string;
    file: string | null;
    entryKey: string | null;
    message: string;
  }>;
  suppressions: {
    allowHosts: string[];
    ignorePaths: string[];
    ignoreRules: string[];
    suppressedFindingCount: number;
    ignoredFileCount: number;
  };
  offlineScope: {
    npmV3: string;
    pnpmV9: string;
    provenanceAndCve: string;
  };
};
