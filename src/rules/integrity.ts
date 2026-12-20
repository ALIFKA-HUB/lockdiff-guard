import { compareCodePoint, compareSriSets } from "../core/canonical.js";
import {
  SEVERITY_RANK,
  type CandidateFinding,
  type ChangeSet,
  type Evidence,
  type NormalizedPackageEntry,
  type Severity,
  type SriSet,
} from "../core/model.js";
import { safePublicUrl, sanitizePublicIdentifier } from "./sanitize.js";

export type RuleDefinition = {
  readonly id: string;
  readonly severity: Severity;
  readonly evaluate: (changeSet: ChangeSet) => readonly CandidateFinding[];
};

function sortFindings(findings: CandidateFinding[]): readonly CandidateFinding[] {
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
  );
  return findings;
}

function formatEntrySubject(entry: NormalizedPackageEntry): string {
  return entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator;
}

function formatSriSet(entries: SriSet): string {
  const sorted = [...entries].sort(
    (a, b) => compareCodePoint(a.alg, b.alg) || compareCodePoint(a.digest, b.digest),
  );
  return sorted.map((e) => `${e.alg}-${e.digest}`).join(" ");
}

function hasNonEmptySri(
  ev: Evidence<SriSet>,
): ev is { readonly status: "present"; readonly value: SriSet } {
  return ev.status === "present" && ev.value.length > 0;
}

function isAbsentOrEmptySri(ev: Evidence<SriSet>): boolean {
  return ev.status === "absent" || (ev.status === "present" && ev.value.length === 0);
}

function sameCanonicalIdentityAndUrl(
  base: NormalizedPackageEntry,
  head: NormalizedPackageEntry,
): boolean {
  if (
    base.effectiveName.status !== "present" ||
    head.effectiveName.status !== "present" ||
    base.effectiveName.value !== head.effectiveName.value
  ) {
    return false;
  }

  if (
    base.version.status !== "present" ||
    head.version.status !== "present" ||
    base.version.value !== head.version.value
  ) {
    return false;
  }

  if (
    base.sourceKind.status !== "present" ||
    head.sourceKind.status !== "present" ||
    base.sourceKind.value !== head.sourceKind.value
  ) {
    return false;
  }

  if (base.resolvedUrl.status === "present" && head.resolvedUrl.status === "present") {
    return (
      base.resolvedUrl.value.scheme === head.resolvedUrl.value.scheme &&
      base.resolvedUrl.value.hostPort === head.resolvedUrl.value.hostPort &&
      base.resolvedUrl.value.pathQuery === head.resolvedUrl.value.pathQuery
    );
  }

  if (base.resolvedUrl.status === "absent" && head.resolvedUrl.status === "absent") {
    return base.sourceKind.value === "registry";
  }

  return false;
}

export function evaluateLd020(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (
        pair.base.effectiveName.status === "unknown" ||
        pair.head.effectiveName.status === "unknown"
      ) {
        continue;
      }
      if (!hasNonEmptySri(pair.base.integrity) || !isAbsentOrEmptySri(pair.head.integrity)) {
        continue;
      }

      findings.push({
        ruleId: "LD020",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:source-integrity`,
        before: formatSriSet(pair.base.integrity.value),
        after: pair.head.integrity.status === "absent" ? "absent" : "(empty)",
        message: "Package integrity hash was removed.",
        action: "Verify why the integrity field is no longer present for this package.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd021(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (
        pair.base.effectiveName.status === "unknown" ||
        pair.head.effectiveName.status === "unknown"
      ) {
        continue;
      }
      if (!hasNonEmptySri(pair.base.integrity) || !hasNonEmptySri(pair.head.integrity)) continue;
      if (
        compareSriSets(pair.base.integrity.value, pair.head.integrity.value) !==
        "downgraded_to_sha1"
      ) {
        continue;
      }

      let message: string;
      if (sameCanonicalIdentityAndUrl(pair.base, pair.head)) {
        const sourceDesc =
          pair.head.resolvedUrl.status === "present"
            ? `identical source (${safePublicUrl(pair.head.resolvedUrl.value)})`
            : "identical registry package";
        message = `Integrity downgraded to sha1 only for ${sourceDesc}.`;
      } else if (pair.head.resolvedUrl.status === "present") {
        message = `Integrity downgraded from sha512 to sha1 only (${safePublicUrl(pair.head.resolvedUrl.value)}).`;
      } else {
        message = "Integrity downgraded from sha512 to sha1 only.";
      }

      findings.push({
        ruleId: "LD021",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:source-integrity`,
        before: formatSriSet(pair.base.integrity.value),
        after: formatSriSet(pair.head.integrity.value),
        message,
        action: "Confirm why stronger SHA-512 integrity hashes were removed.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd022(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const pair of lock.modified) {
      if (!sameCanonicalIdentityAndUrl(pair.base, pair.head)) continue;
      if (!hasNonEmptySri(pair.base.integrity) || !hasNonEmptySri(pair.head.integrity)) continue;
      if (compareSriSets(pair.base.integrity.value, pair.head.integrity.value) !== "changed") {
        continue;
      }

      const sourceDesc =
        pair.head.resolvedUrl.status === "present"
          ? `identical name, version, and source (${safePublicUrl(pair.head.resolvedUrl.value)})`
          : "identical registry package name and version";

      findings.push({
        ruleId: "LD022",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:source-integrity`,
        before: formatSriSet(pair.base.integrity.value),
        after: formatSriSet(pair.head.integrity.value),
        message: `Integrity hash set changed for ${sourceDesc}.`,
        action: "Verify why the integrity hash changed without a name, version, or source change.",
      });
    }
  }

  return sortFindings(findings);
}

export const LD020_RULE: RuleDefinition = Object.freeze({
  id: "LD020",
  severity: "high",
  evaluate: evaluateLd020,
});

export const LD021_RULE: RuleDefinition = Object.freeze({
  id: "LD021",
  severity: "high",
  evaluate: evaluateLd021,
});

export const LD022_RULE: RuleDefinition = Object.freeze({
  id: "LD022",
  severity: "high",
  evaluate: evaluateLd022,
});

export const INTEGRITY_RULES: readonly RuleDefinition[] = Object.freeze([
  LD020_RULE,
  LD021_RULE,
  LD022_RULE,
]);

export function evaluateIntegrityRules(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];
  for (const rule of INTEGRITY_RULES) {
    const evaluated = rule.evaluate(changeSet);
    for (let i = 0; i < evaluated.length; i += 1) {
      findings.push(evaluated[i]!);
    }
  }
  return sortFindings(findings);
}
