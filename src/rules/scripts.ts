import { compareCodePoint } from "../core/canonical.js";
import {
  SEVERITY_RANK,
  type CandidateFinding,
  type ChangeSet,
  type Evidence,
  type NormalizedPackageEntry,
  type Severity,
} from "../core/model.js";
import { sanitizePublicIdentifier } from "./sanitize.js";

export type RuleDefinition = {
  readonly id: string;
  readonly severity: Severity;
  readonly evaluate: (changeSet: ChangeSet) => readonly CandidateFinding[];
};

function compareCandidateFindings(a: CandidateFinding, b: CandidateFinding): number {
  return (
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
    compareCodePoint(a.file, b.file) ||
    compareCodePoint(a.ruleId, b.ruleId) ||
    compareCodePoint(a.subject, b.subject) ||
    compareCodePoint(a.entryKey, b.entryKey) ||
    compareCodePoint(a.changeKey, b.changeKey) ||
    compareCodePoint(a.message, b.message) ||
    compareCodePoint(a.before ?? "", b.before ?? "") ||
    compareCodePoint(a.after ?? "", b.after ?? "")
  );
}

function sortFindings(findings: CandidateFinding[]): readonly CandidateFinding[] {
  return findings.sort(compareCandidateFindings);
}

function isAbsentOrFalse(ev: Evidence<boolean>): boolean {
  return ev.status === "absent" || (ev.status === "present" && ev.value === false);
}

function isPresentTrue(ev: Evidence<boolean>): boolean {
  return ev.status === "present" && ev.value === true;
}

function isGitOrTarballSource(entry: NormalizedPackageEntry): boolean {
  return (
    entry.sourceKind.status === "present" &&
    (entry.sourceKind.value === "git" || entry.sourceKind.value === "tarball")
  );
}

function formatPackageSubject(entry: NormalizedPackageEntry): string {
  const rawName =
    entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator;
  const name = sanitizePublicIdentifier(rawName);
  if (entry.version.status === "present" && entry.version.value.length > 0) {
    const version = sanitizePublicIdentifier(entry.version.value);
    return `${name}@${version}`;
  }
  return name;
}

function countTrueEvidence(
  entries: readonly NormalizedPackageEntry[],
  pick: (entry: NormalizedPackageEntry) => Evidence<boolean>,
): number {
  let trueCount = 0;
  for (let i = 0; i < entries.length; i += 1) {
    const ev = pick(entries[i]!);
    if (ev.status === "present" && ev.value === true) {
      trueCount += 1;
    }
  }
  return trueCount;
}

export function evaluateLd001(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;

    for (const pair of lock.modified) {
      if (!isAbsentOrFalse(pair.base.hasInstallScript) || !isPresentTrue(pair.head.hasInstallScript)) {
        continue;
      }
      const before = pair.base.hasInstallScript.status === "absent" ? "absent" : "false";
      const message =
        before === "absent"
          ? "Install script flag appeared on existing package"
          : "Install script flag changed from false to true on existing package";
      findings.push({
        ruleId: "LD001",
        severity: "high",
        file: lock.file,
        subject: formatPackageSubject(pair.head),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:script`,
        before,
        after: "true",
        message,
        action: "Review the package lifecycle script changes before approving.",
      });
    }

    for (const group of lock.ambiguousGroups) {
      const removedTrue = countTrueEvidence(group.removed, (e) => e.hasInstallScript);
      const addedTrue = countTrueEvidence(group.added, (e) => e.hasInstallScript);
      if (addedTrue > removedTrue) {
        const displayName = sanitizePublicIdentifier(group.effectiveName);
        findings.push({
          ruleId: "LD001",
          severity: "high",
          file: lock.file,
          subject: displayName,
          entryKey: displayName,
          changeKey: `ambig:${group.effectiveName}:script`,
          before: String(removedTrue),
          after: String(addedTrue),
          message: "Install script flag count increased across ambiguous package group",
          action: "Inspect all changed versions of this package for newly added install scripts.",
        });
      }
    }
  }

  return sortFindings(findings);
}

export function evaluateLd002(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;

    for (const entry of lock.added) {
      if (!isPresentTrue(entry.hasInstallScript)) continue;
      findings.push({
        ruleId: "LD002",
        severity: "medium",
        file: lock.file,
        subject: formatPackageSubject(entry),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:script`,
        before: null,
        after: "true",
        message: "Newly added package declares an install script flag",
        action: "Verify whether this new package requires install scripts to execute.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd003(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "pnpm-v9") continue;

    for (const entry of lock.added) {
      if (!isGitOrTarballSource(entry) || !isPresentTrue(entry.prepare)) continue;
      findings.push({
        ruleId: "LD003",
        severity: "high",
        file: lock.file,
        subject: formatPackageSubject(entry),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:script`,
        before: null,
        after: "true",
        message: "Newly added pnpm package declares prepare: true",
        action: "Review the package source and confirm the prepare lifecycle script is expected.",
      });
    }

    for (const pair of lock.modified) {
      if (!isGitOrTarballSource(pair.head) || !isPresentTrue(pair.head.prepare)) {
        continue;
      }
      const before =
        pair.base.prepare.status === "absent"
          ? "absent"
          : pair.base.prepare.status === "present"
            ? pair.base.prepare.value
              ? "true"
              : "false"
            : null;
      const message =
        before === "true"
          ? "Changed pnpm git/tarball package carries prepare: true"
          : before === "false"
            ? "prepare flag changed from false to true on existing pnpm git/tarball package"
            : "prepare: true flag appeared on pnpm git/tarball package";
      findings.push({
        ruleId: "LD003",
        severity: "high",
        file: lock.file,
        subject: formatPackageSubject(pair.head),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:script`,
        before,
        after: "true",
        message,
        action: "Review the package source and confirm the prepare lifecycle script is expected.",
      });
    }

    for (const group of lock.ambiguousGroups) {
      const removedTrue = countTrueEvidence(group.removed, (e) => e.prepare);
      const addedTrue = countTrueEvidence(group.added, (e) => e.prepare);
      if (addedTrue > removedTrue) {
        const displayName = sanitizePublicIdentifier(group.effectiveName);
        findings.push({
          ruleId: "LD003",
          severity: "high",
          file: lock.file,
          subject: displayName,
          entryKey: displayName,
          changeKey: `ambig:${group.effectiveName}:script`,
          before: String(removedTrue),
          after: String(addedTrue),
          message: "prepare: true flag count increased across ambiguous pnpm package group",
          action: "Inspect all changed versions of this package for newly enabled prepare scripts.",
        });
      }
    }
  }

  return sortFindings(findings);
}

export const LD001_RULE: RuleDefinition = Object.freeze({
  id: "LD001",
  severity: "high",
  evaluate: evaluateLd001,
});

export const LD002_RULE: RuleDefinition = Object.freeze({
  id: "LD002",
  severity: "medium",
  evaluate: evaluateLd002,
});

export const LD003_RULE: RuleDefinition = Object.freeze({
  id: "LD003",
  severity: "high",
  evaluate: evaluateLd003,
});

export const SCRIPT_RULES: readonly RuleDefinition[] = Object.freeze([
  LD001_RULE,
  LD002_RULE,
  LD003_RULE,
]);

export function evaluateScriptRules(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];
  for (const rule of SCRIPT_RULES) {
    const evaluated = rule.evaluate(changeSet);
    for (let i = 0; i < evaluated.length; i += 1) {
      findings.push(evaluated[i]!);
    }
  }
  return sortFindings(findings);
}
