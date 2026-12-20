import { compareCodePoint } from "../core/canonical.js";
import {
  SEVERITY_RANK,
  type BinMap,
  type CandidateFinding,
  type ChangeSet,
  type Evidence,
  type NormalizedPackageEntry,
  type Severity,
  type SourceKind,
} from "../core/model.js";
import { sanitizePublicIdentifier } from "./sanitize.js";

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

function formatBinMap(map: BinMap): string {
  const keys = Object.keys(map).sort(compareCodePoint);
  return keys.map((k) => `${k}=${sanitizePublicIdentifier(map[k]!)}`).join(", ");
}

function isPresentTrue(ev: Evidence<boolean>): boolean {
  return ev.status === "present" && ev.value === true;
}

function isAbsentOrFalse(ev: Evidence<boolean>): boolean {
  return ev.status === "absent" || (ev.status === "present" && ev.value === false);
}

function isBinarySource(ev: Evidence<SourceKind>): boolean {
  return ev.status === "present" && ev.value === "binary";
}

function isAbsentOrNonBinarySource(ev: Evidence<SourceKind>): boolean {
  return ev.status === "absent" || (ev.status === "present" && ev.value !== "binary");
}

export function evaluateLd030(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;

    for (const entry of lock.added) {
      if (entry.bin.status !== "present") continue;
      const keys = Object.keys(entry.bin.value).sort(compareCodePoint);
      if (keys.length === 0) continue;

      findings.push({
        ruleId: "LD030",
        severity: "medium",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(entry)),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:bin`,
        before: null,
        after: formatBinMap(entry.bin.value),
        message: `Package introduces bin command(s): ${keys.join(", ")}.`,
        action: "Review the executable binary entries declared by this package.",
      });
    }

    for (const pair of lock.modified) {
      if (pair.head.bin.status !== "present") continue;
      if (pair.base.bin.status === "unknown" || pair.base.bin.status === "unsupported") continue;

      const baseMap: BinMap =
        pair.base.bin.status === "present"
          ? pair.base.bin.value
          : (Object.create(null) as Record<string, string>);
      const headMap = pair.head.bin.value;

      const addedCmds: string[] = [];
      const changedCmds: string[] = [];
      for (const cmd of Object.keys(headMap).sort(compareCodePoint)) {
        if (!Object.hasOwn(baseMap, cmd)) {
          addedCmds.push(cmd);
        } else if (baseMap[cmd] !== headMap[cmd]) {
          changedCmds.push(cmd);
        }
      }

      if (addedCmds.length === 0 && changedCmds.length === 0) continue;

      const parts: string[] = [];
      if (addedCmds.length > 0) parts.push(`added ${addedCmds.join(", ")}`);
      if (changedCmds.length > 0) parts.push(`changed target for ${changedCmds.join(", ")}`);

      findings.push({
        ruleId: "LD030",
        severity: "medium",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:bin`,
        before: pair.base.bin.status === "present" ? formatBinMap(pair.base.bin.value) : "absent",
        after: formatBinMap(headMap),
        message: `Bin entries updated: ${parts.join("; ")}.`,
        action: "Review the added or modified executable binary entries.",
      });
    }

    for (const group of lock.ambiguousGroups) {
      const removedCounts = new Map<string, number>();
      const addedCounts = new Map<string, number>();

      for (const entry of group.removed) {
        if (entry.bin.status !== "present") continue;
        for (const cmd of Object.keys(entry.bin.value)) {
          removedCounts.set(cmd, (removedCounts.get(cmd) ?? 0) + 1);
        }
      }

      for (const entry of group.added) {
        if (entry.bin.status !== "present") continue;
        for (const cmd of Object.keys(entry.bin.value)) {
          addedCounts.set(cmd, (addedCounts.get(cmd) ?? 0) + 1);
        }
      }

      const increasedCmds: string[] = [];
      for (const [cmd, addedCount] of addedCounts.entries()) {
        const removedCount = removedCounts.get(cmd) ?? 0;
        if (addedCount > removedCount) {
          increasedCmds.push(cmd);
        }
      }
      increasedCmds.sort(compareCodePoint);

      if (increasedCmds.length === 0) continue;

      const displayGroupName = sanitizePublicIdentifier(group.effectiveName);
      findings.push({
        ruleId: "LD030",
        severity: "medium",
        file: lock.file,
        subject: displayGroupName,
        entryKey: displayGroupName,
        changeKey: `ambig:${group.effectiveName}:bin`,
        before: increasedCmds.map((c) => `${c}:${removedCounts.get(c) ?? 0}`).join(", "),
        after: increasedCmds.map((c) => `${c}:${addedCounts.get(c) ?? 0}`).join(", "),
        message: `Bin command count increased across ambiguous entries for: ${increasedCmds.join(", ")}.`,
        action: "Review executable binary entries for this package name.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd031(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "pnpm-v9") continue;

    for (const entry of lock.added) {
      if (!isPresentTrue(entry.hasBin)) continue;

      findings.push({
        ruleId: "LD031",
        severity: "medium",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(entry)),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:has-bin`,
        before: null,
        after: "hasBin: true",
        message: "Package introduces executable binary flag (hasBin: true).",
        action: "Review that this package is expected to expose executable binaries.",
      });
    }

    for (const pair of lock.modified) {
      if (!isAbsentOrFalse(pair.base.hasBin) || !isPresentTrue(pair.head.hasBin)) continue;

      findings.push({
        ruleId: "LD031",
        severity: "medium",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:has-bin`,
        before: pair.base.hasBin.status === "present" ? "hasBin: false" : "absent",
        after: "hasBin: true",
        message: "Executable binary flag (hasBin: true) appeared.",
        action: "Review why this package now declares executable binaries.",
      });
    }

    for (const group of lock.ambiguousGroups) {
      let removedCount = 0;
      let addedCount = 0;

      for (const entry of group.removed) {
        if (isPresentTrue(entry.hasBin)) removedCount += 1;
      }
      for (const entry of group.added) {
        if (isPresentTrue(entry.hasBin)) addedCount += 1;
      }

      if (addedCount <= removedCount) continue;

      const displayGroupName = sanitizePublicIdentifier(group.effectiveName);
      findings.push({
        ruleId: "LD031",
        severity: "medium",
        file: lock.file,
        subject: displayGroupName,
        entryKey: displayGroupName,
        changeKey: `ambig:${group.effectiveName}:has-bin`,
        before: `hasBin count: ${removedCount}`,
        after: `hasBin count: ${addedCount}`,
        message: `Executable binary flag count increased from ${removedCount} to ${addedCount} across ambiguous entries.`,
        action: "Review executable binary declarations for this package name.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd032(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "pnpm-v9") continue;

    for (const entry of lock.added) {
      if (!isBinarySource(entry.sourceKind)) continue;

      findings.push({
        ruleId: "LD032",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(entry)),
        entryKey: sanitizePublicIdentifier(entry.locator),
        changeKey: `pkg:${entry.locator}:binary-resolution`,
        before: null,
        after: "binary",
        message: "Package uses binary resolution source.",
        action: "Verify the binary archive source and integrity for this package.",
      });
    }

    for (const pair of lock.modified) {
      if (!isAbsentOrNonBinarySource(pair.base.sourceKind) || !isBinarySource(pair.head.sourceKind)) {
        continue;
      }

      const before = pair.base.sourceKind.status === "present" ? pair.base.sourceKind.value : "absent";
      findings.push({
        ruleId: "LD032",
        severity: "high",
        file: lock.file,
        subject: sanitizePublicIdentifier(formatEntrySubject(pair.head)),
        entryKey: sanitizePublicIdentifier(pair.head.locator),
        changeKey: `pkg:${pair.head.locator}:binary-resolution`,
        before,
        after: "binary",
        message: `Package resolution source switched from ${before} to binary.`,
        action: "Verify the switch to binary resolution and confirm archive integrity.",
      });
    }

    for (const group of lock.ambiguousGroups) {
      let removedCount = 0;
      let addedCount = 0;

      for (const entry of group.removed) {
        if (isBinarySource(entry.sourceKind)) removedCount += 1;
      }
      for (const entry of group.added) {
        if (isBinarySource(entry.sourceKind)) addedCount += 1;
      }

      if (addedCount <= removedCount) continue;

      const displayGroupName = sanitizePublicIdentifier(group.effectiveName);
      findings.push({
        ruleId: "LD032",
        severity: "high",
        file: lock.file,
        subject: displayGroupName,
        entryKey: displayGroupName,
        changeKey: `ambig:${group.effectiveName}:binary-resolution`,
        before: `binary count: ${removedCount}`,
        after: `binary count: ${addedCount}`,
        message: `Binary resolution count increased from ${removedCount} to ${addedCount} across ambiguous entries.`,
        action: "Review binary resolution entries for this package name.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd040(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;

    for (const pair of lock.modified) {
      if (pair.matchLayer !== "exact") continue;
      if (
        pair.base.effectiveName.status !== "present" ||
        pair.head.effectiveName.status !== "present"
      ) {
        continue;
      }
      if (pair.base.effectiveName.value === pair.head.effectiveName.value) continue;

      const displayLocator = sanitizePublicIdentifier(pair.head.locator);
      const displayBaseName = sanitizePublicIdentifier(pair.base.effectiveName.value);
      const displayHeadName = sanitizePublicIdentifier(pair.head.effectiveName.value);

      findings.push({
        ruleId: "LD040",
        severity: "high",
        file: lock.file,
        subject: displayHeadName,
        entryKey: displayLocator,
        changeKey: `pkg:${pair.head.locator}:effective-name`,
        before: displayBaseName,
        after: displayHeadName,
        message: `Effective package name changed on locator "${displayLocator}" from "${displayBaseName}" to "${displayHeadName}".`,
        action: "Confirm that this package identity change at the same install path is intended.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd041(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    if (lock.format !== "npm-v3") continue;

    for (const entry of lock.added) {
      if (entry.explicitName.status !== "present" || entry.derivedName.status !== "present") {
        continue;
      }
      if (entry.explicitName.value === entry.derivedName.value) continue;

      const displayLocator = sanitizePublicIdentifier(entry.locator);
      const displayDerived = sanitizePublicIdentifier(entry.derivedName.value);
      const displayExplicit = sanitizePublicIdentifier(entry.explicitName.value);

      findings.push({
        ruleId: "LD041",
        severity: "info",
        file: lock.file,
        subject: displayExplicit,
        entryKey: displayLocator,
        changeKey: `pkg:${entry.locator}:alias`,
        before: displayDerived,
        after: displayExplicit,
        message: `Package alias detected: install path name "${displayDerived}" resolves to explicit name "${displayExplicit}".`,
        action: "Informational: verify that the package alias is intentional.",
      });
    }
  }

  return sortFindings(findings);
}

export const LD030_RULE: RuleDefinition = Object.freeze({
  id: "LD030",
  severity: "medium",
  evaluate: evaluateLd030,
});

export const LD031_RULE: RuleDefinition = Object.freeze({
  id: "LD031",
  severity: "medium",
  evaluate: evaluateLd031,
});

export const LD032_RULE: RuleDefinition = Object.freeze({
  id: "LD032",
  severity: "high",
  evaluate: evaluateLd032,
});

export const LD040_RULE: RuleDefinition = Object.freeze({
  id: "LD040",
  severity: "high",
  evaluate: evaluateLd040,
});

export const LD041_RULE: RuleDefinition = Object.freeze({
  id: "LD041",
  severity: "info",
  evaluate: evaluateLd041,
});

export const BINARY_RULES: readonly RuleDefinition[] = Object.freeze([
  LD030_RULE,
  LD031_RULE,
  LD032_RULE,
  LD040_RULE,
  LD041_RULE,
]);

export function evaluateBinaryRules(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];
  for (const rule of BINARY_RULES) {
    const evaluated = rule.evaluate(changeSet);
    for (let i = 0; i < evaluated.length; i += 1) {
      findings.push(evaluated[i]!);
    }
  }
  return sortFindings(findings);
}
