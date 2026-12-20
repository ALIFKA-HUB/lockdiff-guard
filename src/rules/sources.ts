import { compareCodePoint } from "../core/canonical.js";
import {
  SEVERITY_RANK,
  type CandidateFinding,
  type CanonicalUrl,
  type ChangeSet,
  type Evidence,
  type NormalizedPackageEntry,
  type Severity,
} from "../core/model.js";
import { safePublicUrl, sanitizePublicIdentifier } from "./sanitize.js";

export type RuleDefinition = {
  readonly id: string;
  readonly severity: Severity;
  readonly evaluate: (changeSet: ChangeSet) => readonly CandidateFinding[];
};

const DEFAULT_NPM_REGISTRY_HOST_PORT = "registry.npmjs.org:443";

function sortCandidateFindings(findings: CandidateFinding[]): readonly CandidateFinding[] {
  return Object.freeze(
    findings.sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        compareCodePoint(a.file, b.file) ||
        compareCodePoint(a.ruleId, b.ruleId) ||
        compareCodePoint(a.subject, b.subject) ||
        compareCodePoint(a.entryKey, b.entryKey) ||
        compareCodePoint(a.changeKey, b.changeKey) ||
        compareCodePoint(a.message, b.message) ||
        compareCodePoint(a.before ?? "", b.before ?? "") ||
        compareCodePoint(a.after ?? "", b.after ?? ""),
    ),
  );
}

type FindingInput = {
  readonly ruleId: string;
  readonly severity: Severity;
  readonly file: string;
  readonly subject: string;
  readonly entryKey: string;
  readonly changeKey: string;
  readonly before: string | null;
  readonly after: string | null;
  readonly message: string;
  readonly action: string;
  readonly allowHostTarget?: string | undefined;
};

function makeFinding(input: FindingInput): CandidateFinding {
  const base: CandidateFinding = {
    ruleId: input.ruleId,
    severity: input.severity,
    file: input.file,
    subject: input.subject,
    entryKey: input.entryKey,
    changeKey: input.changeKey,
    before: input.before,
    after: input.after,
    message: input.message,
    action: input.action,
  };
  if (input.allowHostTarget !== undefined) {
    return Object.freeze({ ...base, allowHostTarget: input.allowHostTarget });
  }
  return Object.freeze(base);
}

function httpsAllowHostTarget(url: CanonicalUrl): string | undefined {
  return url.scheme === "https" ? url.hostPort : undefined;
}

function isDefaultNpmRegistry(url: CanonicalUrl): boolean {
  return (
    url.scheme === "https" &&
    url.hostPort === DEFAULT_NPM_REGISTRY_HOST_PORT &&
    (url.pathQuery === "/" || url.pathQuery === "")
  );
}

function sameCanonicalUrl(a: CanonicalUrl, b: CanonicalUrl): boolean {
  return a.scheme === b.scheme && a.hostPort === b.hostPort && a.pathQuery === b.pathQuery;
}

function subjectOf(entry: NormalizedPackageEntry): string {
  return sanitizePublicIdentifier(
    entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator,
  );
}

function isGitHostedEntry(entry: NormalizedPackageEntry): boolean {
  if (entry.sourceKind.status === "present" && entry.sourceKind.value === "git") {
    return true;
  }
  if (entry.gitHosted.status === "present" && entry.gitHosted.value) {
    return true;
  }
  if (entry.resolvedUrl.status === "present" && entry.resolvedUrl.value.isGitHosted) {
    return true;
  }
  return false;
}

function isExternalSource(entry: NormalizedPackageEntry): boolean {
  return (
    entry.sourceKind.status === "present" &&
    (entry.sourceKind.value === "registry" ||
      entry.sourceKind.value === "tarball" ||
      entry.sourceKind.value === "git")
  );
}

function isWithinRepoDirectory(entry: NormalizedPackageEntry): boolean {
  return (
    entry.sourceKind.status === "present" &&
    entry.sourceKind.value === "directory" &&
    entry.localPath.status === "present" &&
    entry.localPath.value.kind === "within_repo"
  );
}

function describeBaseLocalSource(entry: NormalizedPackageEntry): string | null {
  if (entry.localPath.status === "present") {
    if (entry.localPath.value.kind === "within_repo") {
      return sanitizePublicIdentifier(entry.localPath.value.normalizedPath);
    }
    if (entry.localPath.value.kind === "unsafe_escape") {
      return `unsafe_escape:${entry.localPath.value.reason}`;
    }
  }
  if (entry.sourceKind.status === "present") {
    return entry.sourceKind.value;
  }
  return null;
}

function describeNonRegistryTarget(entry: NormalizedPackageEntry): string {
  if (entry.sourceKind.status === "present" && entry.sourceKind.value === "git") {
    if (entry.resolvedUrl.status === "present") {
      return entry.resolvedUrl.value.gitRepoKey ?? safePublicUrl(entry.resolvedUrl.value);
    }
    return "git";
  }
  if (entry.resolvedUrl.status === "present") {
    return safePublicUrl(entry.resolvedUrl.value);
  }
  if (entry.sourceKind.status === "present") {
    return entry.sourceKind.value;
  }
  return "non-registry";
}

function httpChangeDetail(base: Evidence<CanonicalUrl>, head: CanonicalUrl): string {
  const headPub = safePublicUrl(head);
  if (base.status === "present" && safePublicUrl(base.value) === headPub) {
    return "HTTP resolved query parameters changed (values redacted)";
  }
  return `Package resolved URL uses insecure http:// (${headPub})`;
}

export function evaluateLd010(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;

    for (const pair of lock.modified) {
      if (pair.base.resolvedUrl.status !== "present" || pair.head.resolvedUrl.status !== "present") {
        continue;
      }
      const baseUrl = pair.base.resolvedUrl.value;
      const headUrl = pair.head.resolvedUrl.value;
      if (baseUrl.hostPort === headUrl.hostPort) continue;

      const subject = subjectOf(pair.head);
      const allowHostTarget = httpsAllowHostTarget(headUrl);
      findings.push(
        makeFinding({
          ruleId: "LD010",
          severity: "high",
          file: lock.file,
          subject,
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-host`,
          before: baseUrl.hostPort,
          after: headUrl.hostPort,
          message: `Resolved host changed from ${baseUrl.hostPort} to ${headUrl.hostPort}`,
          action:
            allowHostTarget !== undefined
              ? "Confirm the new resolved host is expected, or pass --allow-host <host[:port]> for an approved HTTPS host."
              : "Confirm the new resolved host is expected and prefer HTTPS sources.",
          allowHostTarget,
        }),
      );
    }

    for (const group of lock.ambiguousGroups) {
      const removedHosts = new Set<string>();
      for (const entry of group.removed) {
        if (entry.resolvedUrl.status === "present") {
          removedHosts.add(entry.resolvedUrl.value.hostPort);
        }
      }

      const addedByHost = new Map<string, CanonicalUrl[]>();
      for (const entry of group.added) {
        if (entry.resolvedUrl.status !== "present") continue;
        const url = entry.resolvedUrl.value;
        const list = addedByHost.get(url.hostPort);
        if (list === undefined) {
          addedByHost.set(url.hostPort, [url]);
        } else {
          list.push(url);
        }
      }

      const sortedHosts = [...addedByHost.keys()].sort(compareCodePoint);
      const removedSummary =
        removedHosts.size > 0 ? [...removedHosts].sort(compareCodePoint).join(", ") : null;

      for (const hostPort of sortedHosts) {
        if (removedHosts.has(hostPort)) continue;
        const urls = addedByHost.get(hostPort)!;
        const allHttps = urls.every((u) => u.scheme === "https");
        const allowHostTarget = allHttps ? hostPort : undefined;
        const publicName = sanitizePublicIdentifier(group.effectiveName);

        findings.push(
          makeFinding({
            ruleId: "LD010",
            severity: "high",
            file: lock.file,
            subject: publicName,
            entryKey: publicName,
            changeKey: `ambig:${group.effectiveName}:source-host:${hostPort}`,
            before: removedSummary,
            after: hostPort,
            message: `New resolved host ${hostPort} appeared across ambiguous entries for ${publicName}`,
            action:
              allowHostTarget !== undefined
                ? "Inspect the ambiguous entries and confirm the new resolved host, or pass --allow-host <host[:port]> for an approved HTTPS host."
                : "Inspect the ambiguous entries and confirm the new resolved host.",
            allowHostTarget,
          }),
        );
      }
    }
  }

  return sortCandidateFindings(findings);
}

export function evaluateLd011(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "pnpm-v9") continue;

    for (const pair of lock.modified) {
      if (pair.base.sourceKind.status !== "present" || pair.base.sourceKind.value !== "registry") {
        continue;
      }
      if (pair.head.sourceKind.status !== "present" || pair.head.sourceKind.value !== "tarball") {
        continue;
      }

      const headUrl = pair.head.resolvedUrl.status === "present" ? pair.head.resolvedUrl.value : undefined;
      const subject = subjectOf(pair.head);
      const allowHostTarget = headUrl !== undefined ? httpsAllowHostTarget(headUrl) : undefined;

      findings.push(
        makeFinding({
          ruleId: "LD011",
          severity: "high",
          file: lock.file,
          subject,
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-host`,
          before: "registry",
          after: headUrl !== undefined ? safePublicUrl(headUrl) : "tarball",
          message: "Package source changed from registry resolution to tarball resolution",
          action:
            allowHostTarget !== undefined
              ? "Confirm the tarball source is expected, or pass --allow-host <host[:port]> for an approved HTTPS host."
              : "Confirm the tarball source is expected and prefer HTTPS sources.",
          allowHostTarget,
        }),
      );
    }

    for (const group of lock.ambiguousGroups) {
      const removedTarballs = group.removed.filter(
        (e) => e.sourceKind.status === "present" && e.sourceKind.value === "tarball",
      );
      const addedTarballs = group.added.filter(
        (e) => e.sourceKind.status === "present" && e.sourceKind.value === "tarball",
      );
      if (addedTarballs.length <= removedTarballs.length) continue;

      let singleHttpsHost: string | undefined;
      let eligible = true;
      for (const entry of addedTarballs) {
        if (entry.resolvedUrl.status !== "present") {
          eligible = false;
          break;
        }
        const url = entry.resolvedUrl.value;
        if (url.scheme !== "https") {
          eligible = false;
          break;
        }
        if (singleHttpsHost === undefined) {
          singleHttpsHost = url.hostPort;
        } else if (singleHttpsHost !== url.hostPort) {
          eligible = false;
          break;
        }
      }

      const allowHostTarget = eligible ? singleHttpsHost : undefined;
      const publicName = sanitizePublicIdentifier(group.effectiveName);
      findings.push(
        makeFinding({
          ruleId: "LD011",
          severity: "high",
          file: lock.file,
          subject: publicName,
          entryKey: publicName,
          changeKey: `ambig:${group.effectiveName}:source-tarball`,
          before: `${removedTarballs.length} tarball`,
          after: `${addedTarballs.length} tarball`,
          message: `Tarball resolution count increased across ambiguous entries for ${publicName}`,
          action:
            allowHostTarget !== undefined
              ? "Inspect the ambiguous entries and verify the tarball source, or pass --allow-host <host[:port]> for an approved single HTTPS host."
              : "Inspect the ambiguous entries and verify the tarball sources.",
          allowHostTarget,
        }),
      );
    }
  }

  return sortCandidateFindings(findings);
}

export function evaluateLd012(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (pair.base.sourceKind.status !== "present" || pair.base.sourceKind.value !== "registry") {
        continue;
      }
      if (pair.head.sourceKind.status !== "present" || pair.head.sourceKind.value !== "git") {
        continue;
      }

      const subject = subjectOf(pair.head);
      const after =
        pair.head.resolvedUrl.status === "present"
          ? (pair.head.resolvedUrl.value.gitRepoKey ?? safePublicUrl(pair.head.resolvedUrl.value))
          : "git";

      findings.push(
        makeFinding({
          ruleId: "LD012",
          severity: "high",
          file: lock.file,
          subject,
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-integrity`,
          before: "registry",
          after,
          message: "Package source changed from registry to git",
          action: "Confirm that replacing the registry package with a git source is intentional.",
        }),
      );
    }

    for (const group of lock.ambiguousGroups) {
      const removedCount = group.removed.filter(
        (e) => e.sourceKind.status === "present" && e.sourceKind.value === "git",
      ).length;
      const addedCount = group.added.filter(
        (e) => e.sourceKind.status === "present" && e.sourceKind.value === "git",
      ).length;
      if (addedCount <= removedCount) continue;

      const publicName = sanitizePublicIdentifier(group.effectiveName);
      findings.push(
        makeFinding({
          ruleId: "LD012",
          severity: "high",
          file: lock.file,
          subject: publicName,
          entryKey: publicName,
          changeKey: `ambig:${group.effectiveName}:source-git`,
          before: `${removedCount} git`,
          after: `${addedCount} git`,
          message: `Git source count increased across ambiguous entries for ${publicName}`,
          action: "Inspect the ambiguous entries and confirm the git source is intentional.",
        }),
      );
    }
  }

  return sortCandidateFindings(findings);
}

export function evaluateLd013(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      if (entry.localPath.status !== "present" || entry.localPath.value.kind !== "unsafe_escape") {
        continue;
      }
      const reason = entry.localPath.value.reason;
      findings.push(
        makeFinding({
          ruleId: "LD013",
          severity: "critical",
          file: lock.file,
          subject: subjectOf(entry),
          entryKey: sanitizePublicIdentifier(entry.locator),
          changeKey: `pkg:${entry.locator}:unsafe-path`,
          before: null,
          after: `unsafe_escape:${reason}`,
          message: `Local package path escapes repository boundaries (${reason})`,
          action: "Replace the unsafe local path with a repository-relative path or registry package.",
        }),
      );
    }

    for (const pair of lock.modified) {
      if (
        pair.head.localPath.status !== "present" ||
        pair.head.localPath.value.kind !== "unsafe_escape"
      ) {
        continue;
      }
      const reason = pair.head.localPath.value.reason;
      findings.push(
        makeFinding({
          ruleId: "LD013",
          severity: "critical",
          file: lock.file,
          subject: subjectOf(pair.head),
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:unsafe-path`,
          before: describeBaseLocalSource(pair.base),
          after: `unsafe_escape:${reason}`,
          message: `Local package path escapes repository boundaries (${reason})`,
          action: "Replace the unsafe local path with a repository-relative path or registry package.",
        }),
      );
    }

    for (const group of lock.ambiguousGroups) {
      for (const entry of group.added) {
        if (entry.localPath.status !== "present" || entry.localPath.value.kind !== "unsafe_escape") {
          continue;
        }
        const reason = entry.localPath.value.reason;
        findings.push(
          makeFinding({
            ruleId: "LD013",
            severity: "critical",
            file: lock.file,
            subject: subjectOf(entry),
            entryKey: sanitizePublicIdentifier(entry.locator),
            changeKey: `ambig:${group.effectiveName}:unsafe-path:${entry.locator}`,
            before: null,
            after: `unsafe_escape:${reason}`,
            message: `Local package path escapes repository boundaries (${reason})`,
            action: "Replace the unsafe local path with a repository-relative path or registry package.",
          }),
        );
      }
    }
  }

  return sortCandidateFindings(findings);
}

export function evaluateLd014(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      if (entry.resolvedUrl.status !== "present" || entry.resolvedUrl.value.scheme !== "http") {
        continue;
      }
      const headUrl = entry.resolvedUrl.value;
      findings.push(
        makeFinding({
          ruleId: "LD014",
          severity: "high",
          file: lock.file,
          subject: subjectOf(entry),
          entryKey: sanitizePublicIdentifier(entry.locator),
          changeKey: `pkg:${entry.locator}:http`,
          before: null,
          after: safePublicUrl(headUrl),
          message: `New package resolved URL uses insecure http:// (${safePublicUrl(headUrl)})`,
          action: "Switch the package URL to HTTPS.",
        }),
      );
    }

    for (const pair of lock.modified) {
      if (
        pair.head.resolvedUrl.status !== "present" ||
        pair.head.resolvedUrl.value.scheme !== "http"
      ) {
        continue;
      }
      const headUrl = pair.head.resolvedUrl.value;
      if (pair.base.resolvedUrl.status === "present" && sameCanonicalUrl(pair.base.resolvedUrl.value, headUrl)) {
        continue;
      }

      findings.push(
        makeFinding({
          ruleId: "LD014",
          severity: "high",
          file: lock.file,
          subject: subjectOf(pair.head),
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:http`,
          before: pair.base.resolvedUrl.status === "present" ? safePublicUrl(pair.base.resolvedUrl.value) : null,
          after: safePublicUrl(headUrl),
          message: httpChangeDetail(pair.base.resolvedUrl, headUrl),
          action: "Switch the package URL to HTTPS.",
        }),
      );
    }

    for (const group of lock.ambiguousGroups) {
      const removedCount = group.removed.filter(
        (e) => e.resolvedUrl.status === "present" && e.resolvedUrl.value.scheme === "http",
      ).length;
      const addedCount = group.added.filter(
        (e) => e.resolvedUrl.status === "present" && e.resolvedUrl.value.scheme === "http",
      ).length;
      if (addedCount <= removedCount) continue;

      const publicName = sanitizePublicIdentifier(group.effectiveName);
      findings.push(
        makeFinding({
          ruleId: "LD014",
          severity: "high",
          file: lock.file,
          subject: publicName,
          entryKey: publicName,
          changeKey: `ambig:${group.effectiveName}:http`,
          before: `${removedCount} http`,
          after: `${addedCount} http`,
          message: `Insecure http:// resolved URL count increased across ambiguous entries for ${publicName}`,
          action: "Inspect the ambiguous entries and switch HTTP URLs to HTTPS.",
        }),
      );
    }
  }

  for (const policy of changeSet.policies) {
    if (policy.format !== "npmrc") continue;

    if (
      policy.head.defaultRegistry.status === "present" &&
      policy.head.defaultRegistry.value.scheme === "http" &&
      policy.base.defaultRegistry.status !== "unknown"
    ) {
      const headUrl = policy.head.defaultRegistry.value;
      const baseUrl =
        policy.base.defaultRegistry.status === "present"
          ? policy.base.defaultRegistry.value
          : undefined;

      if (baseUrl === undefined || !sameCanonicalUrl(baseUrl, headUrl)) {
        const headPub = safePublicUrl(headUrl);
        const basePub = baseUrl !== undefined ? safePublicUrl(baseUrl) : null;
        const msg =
          basePub !== null && basePub === headPub
            ? "Default registry HTTP query parameters changed (values redacted)"
            : `Registry URL uses insecure http:// (${headPub})`;
        findings.push(
          makeFinding({
            ruleId: "LD014",
            severity: "high",
            file: policy.file,
            subject: "registry",
            entryKey: "registry",
            changeKey: "policy:npmrc:http:registry",
            before: basePub,
            after: headPub,
            message: msg,
            action: "Use an HTTPS registry URL in .npmrc.",
          }),
        );
      }
    }

    if (
      policy.head.scopedRegistries.status === "present" &&
      policy.base.scopedRegistries.status !== "unknown"
    ) {
      const baseMap =
        policy.base.scopedRegistries.status === "present" ? policy.base.scopedRegistries.value : null;
      const headMap = policy.head.scopedRegistries.value;
      const scopes = Object.keys(headMap).sort(compareCodePoint);

      for (const scope of scopes) {
        const headUrl = headMap[scope]!;
        if (headUrl.scheme !== "http") continue;
        const baseUrl =
          baseMap !== null && Object.hasOwn(baseMap, scope) ? baseMap[scope]! : undefined;
        if (baseUrl !== undefined && sameCanonicalUrl(baseUrl, headUrl)) continue;

        const rawEntryKey = `${scope}:registry`;
        const entryKey = sanitizePublicIdentifier(rawEntryKey);
        const headPub = safePublicUrl(headUrl);
        const basePub = baseUrl !== undefined ? safePublicUrl(baseUrl) : null;
        const msg =
          basePub !== null && basePub === headPub
            ? `Scoped registry ${entryKey} HTTP query parameters changed (values redacted)`
            : `Scoped registry ${entryKey} uses insecure http:// (${headPub})`;
        findings.push(
          makeFinding({
            ruleId: "LD014",
            severity: "high",
            file: policy.file,
            subject: entryKey,
            entryKey,
            changeKey: `policy:npmrc:http:${rawEntryKey}`,
            before: basePub,
            after: headPub,
            message: msg,
            action: "Use an HTTPS registry URL in .npmrc.",
          }),
        );
      }
    }
  }

  return sortCandidateFindings(findings);
}

function evaluateRegistryChange(
  findings: CandidateFinding[],
  file: string,
  entryKey: string,
  baseUrl: CanonicalUrl | undefined,
  headUrl: CanonicalUrl | undefined,
): void {
  const changeKey = `policy:npmrc:registry:${entryKey}`;
  const publicEntryKey = sanitizePublicIdentifier(entryKey);

  if (baseUrl === undefined && headUrl !== undefined) {
    if (isDefaultNpmRegistry(headUrl)) return;
    const allowHostTarget = httpsAllowHostTarget(headUrl);
    findings.push(
      makeFinding({
        ruleId: "LD015",
        severity: "high",
        file,
        subject: publicEntryKey,
        entryKey: publicEntryKey,
        changeKey,
        before: null,
        after: safePublicUrl(headUrl),
        message: `Custom registry configured for ${publicEntryKey}`,
        action:
          allowHostTarget !== undefined
            ? "Confirm the registry URL is expected, or pass --allow-host <host[:port]> for an approved HTTPS host."
            : "Confirm the registry URL is expected and prefer HTTPS registries.",
        allowHostTarget,
      }),
    );
    return;
  }

  if (baseUrl !== undefined && headUrl !== undefined) {
    if (sameCanonicalUrl(baseUrl, headUrl)) return;
    const allowHostTarget = httpsAllowHostTarget(headUrl);
    const basePub = safePublicUrl(baseUrl);
    const headPub = safePublicUrl(headUrl);
    const message =
      basePub === headPub
        ? `Registry query parameters changed for ${publicEntryKey} (values redacted)`
        : `Registry URL changed for ${publicEntryKey}`;
    findings.push(
      makeFinding({
        ruleId: "LD015",
        severity: "high",
        file,
        subject: publicEntryKey,
        entryKey: publicEntryKey,
        changeKey,
        before: basePub,
        after: headPub,
        message,
        action:
          allowHostTarget !== undefined
            ? "Confirm the registry URL is expected, or pass --allow-host <host[:port]> for an approved HTTPS host."
            : "Confirm the registry URL is expected and prefer HTTPS registries.",
        allowHostTarget,
      }),
    );
    return;
  }

  if (baseUrl !== undefined && headUrl === undefined) {
    if (isDefaultNpmRegistry(baseUrl)) return;
    findings.push(
      makeFinding({
        ruleId: "LD015",
        severity: "high",
        file,
        subject: publicEntryKey,
        entryKey: publicEntryKey,
        changeKey,
        before: safePublicUrl(baseUrl),
        after: null,
        message: `Custom registry configuration removed for ${publicEntryKey}`,
        action: "Confirm removing the custom registry configuration is intentional.",
      }),
    );
  }
}

export function evaluateLd015(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const policy of changeSet.policies) {
    if (policy.format !== "npmrc") continue;

    if (
      policy.base.defaultRegistry.status !== "unknown" &&
      policy.head.defaultRegistry.status !== "unknown"
    ) {
      const baseUrl =
        policy.base.defaultRegistry.status === "present"
          ? policy.base.defaultRegistry.value
          : undefined;
      const headUrl =
        policy.head.defaultRegistry.status === "present"
          ? policy.head.defaultRegistry.value
          : undefined;
      evaluateRegistryChange(findings, policy.file, "registry", baseUrl, headUrl);
    }

    if (
      policy.base.scopedRegistries.status !== "unknown" &&
      policy.head.scopedRegistries.status !== "unknown"
    ) {
      const baseMap =
        policy.base.scopedRegistries.status === "present" ? policy.base.scopedRegistries.value : null;
      const headMap =
        policy.head.scopedRegistries.status === "present" ? policy.head.scopedRegistries.value : null;

      const scopeSet = new Set<string>();
      if (baseMap !== null) {
        for (const key of Object.keys(baseMap)) scopeSet.add(key);
      }
      if (headMap !== null) {
        for (const key of Object.keys(headMap)) scopeSet.add(key);
      }

      const sortedScopes = [...scopeSet].sort(compareCodePoint);
      for (const scope of sortedScopes) {
        const baseUrl =
          baseMap !== null && Object.hasOwn(baseMap, scope) ? baseMap[scope]! : undefined;
        const headUrl =
          headMap !== null && Object.hasOwn(headMap, scope) ? headMap[scope]! : undefined;
        evaluateRegistryChange(findings, policy.file, `${scope}:registry`, baseUrl, headUrl);
      }
    }
  }

  return sortCandidateFindings(findings);
}

export function evaluateLd016(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      if (entry.sourceKind.status !== "present") continue;
      const kind = entry.sourceKind.value;
      if (kind !== "git" && kind !== "tarball") continue;

      let allowHostTarget: string | undefined;
      if (
        kind === "tarball" &&
        entry.gitHosted.status !== "unknown" &&
        !(entry.gitHosted.status === "present" && entry.gitHosted.value) &&
        entry.resolvedUrl.status === "present" &&
        entry.resolvedUrl.value.scheme === "https" &&
        !entry.resolvedUrl.value.isGitHosted
      ) {
        allowHostTarget = entry.resolvedUrl.value.hostPort;
      }

      const message =
        kind === "git"
          ? "New package resolves from a git source"
          : "New package resolves from a non-registry tarball URL";
      const action =
        allowHostTarget !== undefined
          ? "Confirm the tarball source is expected, or pass --allow-host <host[:port]> for an approved HTTPS host."
          : "Confirm the new non-registry package source is intentional.";

      findings.push(
        makeFinding({
          ruleId: "LD016",
          severity: "medium",
          file: lock.file,
          subject: subjectOf(entry),
          entryKey: sanitizePublicIdentifier(entry.locator),
          changeKey: `pkg:${entry.locator}:new-non-registry`,
          before: null,
          after: describeNonRegistryTarget(entry),
          message,
          action,
          allowHostTarget,
        }),
      );
    }
  }

  return sortCandidateFindings(findings);
}

function registryPkgMismatch(entry: NormalizedPackageEntry): {
  readonly registryPkg: string;
  readonly effectiveName: string;
  readonly publicUrl: string;
} | null {
  if (entry.resolvedUrl.status !== "present") return null;
  const url = entry.resolvedUrl.value;
  if (!url.isStandardRegistryTarball || url.registryPkg === null) return null;
  if (entry.effectiveName.status !== "present") return null;
  if (url.registryPkg === entry.effectiveName.value) return null;
  return {
    registryPkg: url.registryPkg,
    effectiveName: entry.effectiveName.value,
    publicUrl: safePublicUrl(url),
  };
}

export function evaluateLd019(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      const mismatch = registryPkgMismatch(entry);
      if (mismatch === null) continue;
      const publicEffectiveName = sanitizePublicIdentifier(mismatch.effectiveName);
      const publicRegistryPkg = sanitizePublicIdentifier(mismatch.registryPkg);
      findings.push(
        makeFinding({
          ruleId: "LD019",
          severity: "high",
          file: lock.file,
          subject: publicEffectiveName,
          entryKey: sanitizePublicIdentifier(entry.locator),
          changeKey: `pkg:${entry.locator}:source-integrity`,
          before: null,
          after: mismatch.publicUrl,
          message: `Registry tarball package '${publicRegistryPkg}' does not match package '${publicEffectiveName}'`,
          action: "Verify why the registry tarball path does not match the declared package name.",
        }),
      );
    }

    for (const pair of lock.modified) {
      const reasons: string[] = [];
      let triggeredGitRepoChange = false;

      const baseUrl =
        pair.base.resolvedUrl.status === "present" ? pair.base.resolvedUrl.value : undefined;
      const headUrl =
        pair.head.resolvedUrl.status === "present" ? pair.head.resolvedUrl.value : undefined;

      // (a) pathQuery changed on same hostPort and same version
      if (
        baseUrl !== undefined &&
        headUrl !== undefined &&
        pair.base.version.status === "present" &&
        pair.head.version.status === "present" &&
        pair.base.version.value === pair.head.version.value &&
        baseUrl.hostPort === headUrl.hostPort &&
        baseUrl.pathQuery !== headUrl.pathQuery
      ) {
        if (safePublicUrl(baseUrl) === safePublicUrl(headUrl)) {
          reasons.push("Resolved query parameters changed (values redacted)");
        } else {
          reasons.push("Resolved path or query changed on same host and version");
        }
      }

      // (b) standard registry tarball package name mismatch
      const mismatch = registryPkgMismatch(pair.head);
      if (mismatch !== null) {
        const publicRegistryPkg = sanitizePublicIdentifier(mismatch.registryPkg);
        const publicEffectiveName = sanitizePublicIdentifier(mismatch.effectiveName);
        reasons.push(
          `Registry tarball package '${publicRegistryPkg}' does not match package '${publicEffectiveName}'`,
        );
      }

      // (c) npm standard registry tarball -> non-registry tarball
      if (
        lock.format === "npm-v3" &&
        baseUrl !== undefined &&
        baseUrl.isStandardRegistryTarball &&
        pair.head.sourceKind.status === "present" &&
        pair.head.sourceKind.value === "tarball" &&
        headUrl !== undefined &&
        !headUrl.isStandardRegistryTarball
      ) {
        reasons.push("Source changed from standard registry tarball to non-registry tarball");
      }

      // (d) git / gitHosted repository target changed
      if (
        isGitHostedEntry(pair.base) &&
        isGitHostedEntry(pair.head) &&
        baseUrl !== undefined &&
        headUrl !== undefined &&
        baseUrl.gitRepoKey !== null &&
        headUrl.gitRepoKey !== null &&
        baseUrl.gitRepoKey !== headUrl.gitRepoKey
      ) {
        triggeredGitRepoChange = true;
        reasons.push("Git repository target changed");
      }

      if (reasons.length === 0) continue;

      let before: string | null;
      let after: string | null;
      if (triggeredGitRepoChange && baseUrl?.gitRepoKey != null && headUrl?.gitRepoKey != null) {
        before = baseUrl.gitRepoKey;
        after = headUrl.gitRepoKey;
      } else {
        before = baseUrl !== undefined ? safePublicUrl(baseUrl) : null;
        after = headUrl !== undefined ? safePublicUrl(headUrl) : null;
      }

      findings.push(
        makeFinding({
          ruleId: "LD019",
          severity: "high",
          file: lock.file,
          subject: subjectOf(pair.head),
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-integrity`,
          before,
          after,
          message: reasons.join("; "),
          action: "Inspect the resolved URL and verify the package source integrity change.",
        }),
      );
    }

    for (const group of lock.ambiguousGroups) {
      // (b) registry tarball package mismatch in ambiguous added entries
      for (const entry of group.added) {
        const mismatch = registryPkgMismatch(entry);
        if (mismatch === null) continue;
        const publicEffectiveName = sanitizePublicIdentifier(mismatch.effectiveName);
        const publicRegistryPkg = sanitizePublicIdentifier(mismatch.registryPkg);
        findings.push(
          makeFinding({
            ruleId: "LD019",
            severity: "high",
            file: lock.file,
            subject: publicEffectiveName,
            entryKey: sanitizePublicIdentifier(entry.locator),
            changeKey: `ambig:${group.effectiveName}:registry-pkg-mismatch:${entry.locator}`,
            before: null,
            after: mismatch.publicUrl,
            message: `Registry tarball package '${publicRegistryPkg}' does not match package '${publicEffectiveName}'`,
            action: "Verify why the registry tarball path does not match the declared package name.",
          }),
        );
      }

      // (c) npm non-registry tarball count increase in ambiguous groups
      if (lock.format === "npm-v3") {
        const removedCount = group.removed.filter(
          (e) =>
            e.sourceKind.status === "present" &&
            e.sourceKind.value === "tarball" &&
            e.resolvedUrl.status === "present" &&
            !e.resolvedUrl.value.isStandardRegistryTarball,
        ).length;
        const addedCount = group.added.filter(
          (e) =>
            e.sourceKind.status === "present" &&
            e.sourceKind.value === "tarball" &&
            e.resolvedUrl.status === "present" &&
            !e.resolvedUrl.value.isStandardRegistryTarball,
        ).length;
        if (addedCount > removedCount) {
          const publicName = sanitizePublicIdentifier(group.effectiveName);
          findings.push(
            makeFinding({
              ruleId: "LD019",
              severity: "high",
              file: lock.file,
              subject: publicName,
              entryKey: publicName,
              changeKey: `ambig:${group.effectiveName}:source-tarball`,
              before: `${removedCount} tarball`,
              after: `${addedCount} tarball`,
              message: `Non-registry tarball count increased across ambiguous entries for ${publicName}`,
              action: "Inspect the ambiguous entries and verify the non-registry tarball source.",
            }),
          );
        }
      }
    }
  }

  return sortCandidateFindings(findings);
}

export function evaluateLd023(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (!isExternalSource(pair.base) || !isWithinRepoDirectory(pair.head)) continue;
      if (pair.base.sourceKind.status !== "present" || pair.head.localPath.status !== "present") {
        continue;
      }
      if (pair.head.localPath.value.kind !== "within_repo") continue;

      findings.push(
        makeFinding({
          ruleId: "LD023",
          severity: "high",
          file: lock.file,
          subject: subjectOf(pair.head),
          entryKey: sanitizePublicIdentifier(pair.head.locator),
          changeKey: `pkg:${pair.head.locator}:source-integrity`,
          before: pair.base.sourceKind.value,
          after: sanitizePublicIdentifier(pair.head.localPath.value.normalizedPath),
          message: `Package source changed from ${pair.base.sourceKind.value} to local workspace directory`,
          action: "Confirm that replacing the external package with a local directory is intentional.",
        }),
      );
    }

    for (const group of lock.ambiguousGroups) {
      const removedCount = group.removed.filter(isWithinRepoDirectory).length;
      const addedCount = group.added.filter(isWithinRepoDirectory).length;
      if (addedCount <= removedCount) continue;

      const publicName = sanitizePublicIdentifier(group.effectiveName);
      findings.push(
        makeFinding({
          ruleId: "LD023",
          severity: "high",
          file: lock.file,
          subject: publicName,
          entryKey: publicName,
          changeKey: `ambig:${group.effectiveName}:source-directory`,
          before: `${removedCount} directory`,
          after: `${addedCount} directory`,
          message: `Local workspace directory source count increased across ambiguous entries for ${publicName}`,
          action: "Inspect the ambiguous entries and confirm the local directory source is intentional.",
        }),
      );
    }
  }

  return sortCandidateFindings(findings);
}

export const LD010_RULE: RuleDefinition = Object.freeze({
  id: "LD010",
  severity: "high",
  evaluate: evaluateLd010,
});

export const LD011_RULE: RuleDefinition = Object.freeze({
  id: "LD011",
  severity: "high",
  evaluate: evaluateLd011,
});

export const LD012_RULE: RuleDefinition = Object.freeze({
  id: "LD012",
  severity: "high",
  evaluate: evaluateLd012,
});

export const LD013_RULE: RuleDefinition = Object.freeze({
  id: "LD013",
  severity: "critical",
  evaluate: evaluateLd013,
});

export const LD014_RULE: RuleDefinition = Object.freeze({
  id: "LD014",
  severity: "high",
  evaluate: evaluateLd014,
});

export const LD015_RULE: RuleDefinition = Object.freeze({
  id: "LD015",
  severity: "high",
  evaluate: evaluateLd015,
});

export const LD016_RULE: RuleDefinition = Object.freeze({
  id: "LD016",
  severity: "medium",
  evaluate: evaluateLd016,
});

export const LD019_RULE: RuleDefinition = Object.freeze({
  id: "LD019",
  severity: "high",
  evaluate: evaluateLd019,
});

export const LD023_RULE: RuleDefinition = Object.freeze({
  id: "LD023",
  severity: "high",
  evaluate: evaluateLd023,
});

export const SOURCE_RULES: readonly RuleDefinition[] = Object.freeze([
  LD010_RULE,
  LD011_RULE,
  LD012_RULE,
  LD013_RULE,
  LD014_RULE,
  LD015_RULE,
  LD016_RULE,
  LD019_RULE,
  LD023_RULE,
]);

export function evaluateSourceRules(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];
  for (const rule of SOURCE_RULES) {
    const evaluated = rule.evaluate(changeSet);
    for (let i = 0; i < evaluated.length; i += 1) {
      findings.push(evaluated[i]!);
    }
  }
  return sortCandidateFindings(findings);
}
