import { compareCodePoint } from "../core/canonical.js";
import {
  SEVERITY_RANK,
  type CandidateFinding,
  type ChangeSet,
  type Evidence,
  type Severity,
} from "../core/model.js";
import { sanitizePublicIdentifier } from "./sanitize.js";

export type RuleDefinition = {
  readonly id: string;
  readonly severity: Severity;
  readonly evaluate: (changeSet: ChangeSet) => readonly CandidateFinding[];
};

const STANDALONE_SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]+:/;
const SEMVER_IDENT_RE = /^[0-9A-Za-z-]+$/;
const DIGITS_ONLY_RE = /^\d+$/;
const SEMVER_CORE_SEG_RE = /^(?:0|[1-9]\d*)$/;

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

function isUnreadable<T>(ev: Evidence<T>): boolean {
  return ev.status === "unknown" || ev.status === "unsupported";
}

function isValidNpmPackageName(name: string): boolean {
  if (name.length === 0) return false;
  for (let i = 0; i < name.length; i += 1) {
    const code = name.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f || code === 0x3a) return false;
  }
  if (name.startsWith("@")) {
    const slashIdx = name.indexOf("/");
    if (slashIdx <= 1 || slashIdx === name.length - 1) return false;
    if (name.indexOf("/", slashIdx + 1) !== -1) return false;
    if (name.indexOf("@", 1) !== -1) return false;
    return true;
  }
  return !name.includes("/") && !name.includes("@");
}

function isExactSemver(versionPart: string): boolean {
  if (versionPart.length === 0) return false;
  let rest = versionPart.startsWith("v") ? versionPart.slice(1) : versionPart;
  if (rest.length === 0) return false;

  const plusIdx = rest.indexOf("+");
  if (plusIdx !== -1) {
    if (rest.indexOf("+", plusIdx + 1) !== -1) return false;
    const build = rest.slice(plusIdx + 1);
    rest = rest.slice(0, plusIdx);
    if (build.length === 0) return false;
    const buildSegs = build.split(".");
    for (let i = 0; i < buildSegs.length; i += 1) {
      const seg = buildSegs[i]!;
      if (seg.length === 0 || !SEMVER_IDENT_RE.test(seg)) return false;
    }
  }

  const dashIdx = rest.indexOf("-");
  if (dashIdx !== -1) {
    const prerelease = rest.slice(dashIdx + 1);
    rest = rest.slice(0, dashIdx);
    if (prerelease.length === 0) return false;
    const preSegs = prerelease.split(".");
    for (let i = 0; i < preSegs.length; i += 1) {
      const seg = preSegs[i]!;
      if (seg.length === 0 || !SEMVER_IDENT_RE.test(seg)) return false;
      if (DIGITS_ONLY_RE.test(seg) && seg.length > 1 && seg.startsWith("0")) {
        return false;
      }
    }
  }

  const coreSegs = rest.split(".");
  if (coreSegs.length !== 3) return false;
  for (let i = 0; i < 3; i += 1) {
    if (!SEMVER_CORE_SEG_RE.test(coreSegs[i]!)) return false;
  }
  return true;
}

function isExactSemverPin(spec: string): boolean {
  if (STANDALONE_SCHEME_RE.test(spec)) return false;
  const lastAt = spec.lastIndexOf("@");
  if (lastAt <= 0) return false;
  const namePart = spec.slice(0, lastAt);
  const versionPart = spec.slice(lastAt + 1);
  if (!isValidNpmPackageName(namePart)) return false;
  return isExactSemver(versionPart);
}

function collectAddedStringEntries(
  baseEv: Evidence<readonly string[]>,
  headEv: Evidence<readonly string[]>,
): readonly string[] {
  if (isUnreadable(baseEv) || isUnreadable(headEv)) return [];
  if (headEv.status !== "present") return [];
  const baseSet = new Set<string>(baseEv.status === "present" ? baseEv.value : []);
  const seen = new Set<string>();
  const added: string[] = [];
  for (const item of headEv.value) {
    if (baseSet.has(item) || seen.has(item)) continue;
    seen.add(item);
    added.push(item);
  }
  return added;
}

export function evaluateLd004(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const policy of changeSet.policies) {
    if (policy.format === "pnpm-workspace") {
      if (
        !isUnreadable(policy.base.allowBuilds) &&
        !isUnreadable(policy.head.allowBuilds) &&
        policy.head.allowBuilds.status === "present"
      ) {
        const baseMap =
          policy.base.allowBuilds.status === "present" ? policy.base.allowBuilds.value : null;
        const headMap = policy.head.allowBuilds.value;
        for (const key of Object.keys(headMap)) {
          if (!Object.hasOwn(headMap, key)) continue;
          const headVal = headMap[key];
          if (headVal !== true) continue;
          const baseHas = baseMap !== null && Object.hasOwn(baseMap, key);
          const baseVal = baseHas ? baseMap[key] : undefined;
          if (baseHas && baseVal !== false) continue;

          const displayKey = sanitizePublicIdentifier(key);
          findings.push({
            ruleId: "LD004",
            severity: "high",
            file: policy.file,
            subject: displayKey,
            entryKey: `allowBuilds:${displayKey}`,
            changeKey: `policy:pnpm-builds:${key}`,
            before: !baseHas ? "absent" : "false",
            after: "true",
            message: baseHas
              ? "Build allowlist entry enabled in allowBuilds"
              : "Build allowlist entry added in allowBuilds",
            action: "Review whether this package requires build scripts in pnpm-workspace.yaml.",
          });
        }
      }

      const addedOnlyBuilt = collectAddedStringEntries(
        policy.base.onlyBuiltDependencies,
        policy.head.onlyBuiltDependencies,
      );
      for (const pkg of addedOnlyBuilt) {
        const displayPkg = sanitizePublicIdentifier(pkg);
        findings.push({
          ruleId: "LD004",
          severity: "high",
          file: policy.file,
          subject: displayPkg,
          entryKey: `onlyBuiltDependencies:${displayPkg}`,
          changeKey: `policy:pnpm-only-built:${pkg}`,
          before: "absent",
          after: displayPkg,
          message: "Build allowlist entry added to onlyBuiltDependencies",
          action: "Review whether this package requires build scripts in pnpm-workspace.yaml.",
        });
      }
    } else if (policy.format === "package-json") {
      const addedOnlyBuilt = collectAddedStringEntries(
        policy.base.pnpmOnlyBuiltDependencies,
        policy.head.pnpmOnlyBuiltDependencies,
      );
      for (const pkg of addedOnlyBuilt) {
        const displayPkg = sanitizePublicIdentifier(pkg);
        findings.push({
          ruleId: "LD004",
          severity: "high",
          file: policy.file,
          subject: displayPkg,
          entryKey: `pnpm.onlyBuiltDependencies:${displayPkg}`,
          changeKey: `policy:pnpm-only-built:${pkg}`,
          before: "absent",
          after: displayPkg,
          message: "Build allowlist entry added to pnpm.onlyBuiltDependencies",
          action: "Review whether this package requires build scripts in package.json.",
        });
      }
    }
  }

  return sortFindings(findings);
}

export function evaluateLd005(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const policy of changeSet.policies) {
    if (policy.format !== "package-json") continue;
    if (isUnreadable(policy.base.allowScripts) || isUnreadable(policy.head.allowScripts)) {
      continue;
    }
    if (policy.head.allowScripts.status !== "present") continue;

    const baseMap =
      policy.base.allowScripts.status === "present" ? policy.base.allowScripts.value : null;
    const headMap = policy.head.allowScripts.value;

    for (const key of Object.keys(headMap)) {
      if (!Object.hasOwn(headMap, key)) continue;
      if (headMap[key] !== true) continue;
      const baseHas = baseMap !== null && Object.hasOwn(baseMap, key);
      const baseVal = baseHas ? baseMap[key] : undefined;
      if (baseVal === true) continue;

      const pinned = isExactSemverPin(key);
      const displayKey = sanitizePublicIdentifier(key);
      const message = pinned
        ? baseHas
          ? "Script allowlist entry changed from false to true"
          : "Script allowlist entry added"
        : baseHas
          ? "Unpinned script allowlist entry changed from false to true (no exact version pin)"
          : "Unpinned script allowlist entry added (no exact version pin)";

      findings.push({
        ruleId: "LD005",
        severity: "high",
        file: policy.file,
        subject: displayKey,
        entryKey: `allowScripts:${displayKey}`,
        changeKey: `policy:allow-scripts:${key}`,
        before: !baseHas ? "absent" : "false",
        after: pinned ? "true" : "true (unpinned)",
        message,
        action: pinned
          ? "Review whether this package requires install scripts in package.json."
          : "Pin this allowScripts entry to an exact semver version (pkg@x.y.z) and verify install scripts are required.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd006(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const policy of changeSet.policies) {
    if (policy.format !== "pnpm-workspace") continue;
    const baseEv = policy.base.dangerouslyAllowAllBuilds;
    const headEv = policy.head.dangerouslyAllowAllBuilds;
    if (isUnreadable(baseEv) || isUnreadable(headEv)) continue;

    const baseOff = baseEv.status === "absent" || (baseEv.status === "present" && baseEv.value === false);
    const headOn = headEv.status === "present" && headEv.value === true;
    if (!baseOff || !headOn) continue;

    const before = baseEv.status === "absent" ? "absent" : "false";
    findings.push({
      ruleId: "LD006",
      severity: "critical",
      file: policy.file,
      subject: "dangerouslyAllowAllBuilds",
      entryKey: "dangerouslyAllowAllBuilds",
      changeKey: "policy:dangerously-allow-all-builds",
      before,
      after: "true",
      message: "dangerouslyAllowAllBuilds enabled in pnpm-workspace.yaml",
      action: "Remove dangerouslyAllowAllBuilds or explicitly allowlist only required build packages.",
    });
  }

  return sortFindings(findings);
}

export function evaluateLd007(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const policy of changeSet.policies) {
    if (policy.format !== "npmrc") continue;
    const baseEv = policy.base.ignoreScripts;
    const headEv = policy.head.ignoreScripts;
    if (isUnreadable(baseEv) || isUnreadable(headEv)) continue;

    if (baseEv.status === "present" && baseEv.value === true) {
      if (headEv.status === "present" && headEv.value === false) {
        findings.push({
          ruleId: "LD007",
          severity: "high",
          file: policy.file,
          subject: "ignore-scripts",
          entryKey: "ignore-scripts",
          changeKey: "policy:npmrc:ignore-scripts",
          before: "true",
          after: "false",
          message: "ignore-scripts changed from true to false",
          action: "Keep ignore-scripts=true enabled in .npmrc or explicitly approve required lifecycle scripts.",
        });
      } else if (headEv.status === "absent") {
        findings.push({
          ruleId: "LD007",
          severity: "high",
          file: policy.file,
          subject: "ignore-scripts",
          entryKey: "ignore-scripts",
          changeKey: "policy:npmrc:ignore-scripts",
          before: "true",
          after: "absent",
          message:
            policy.changeKind === "deleted"
              ? ".npmrc with ignore-scripts=true was deleted"
              : "ignore-scripts=true was removed from .npmrc",
          action: "Restore ignore-scripts=true in .npmrc or explicitly approve required lifecycle scripts.",
        });
      }
    } else if (
      baseEv.status === "absent" &&
      headEv.status === "present" &&
      headEv.value === false
    ) {
      findings.push({
        ruleId: "LD007",
        severity: "high",
        file: policy.file,
        subject: "ignore-scripts",
        entryKey: "ignore-scripts",
        changeKey: "policy:npmrc:ignore-scripts",
        before: "absent",
        after: "false",
        message: "ignore-scripts explicitly set to false",
        action: "Keep ignore-scripts=true enabled in .npmrc or explicitly approve required lifecycle scripts.",
      });
    }
  }

  return sortFindings(findings);
}

export function evaluateLd008(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const policy of changeSet.policies) {
    if (policy.format !== "pnpm-workspace") continue;

    const addedExcludes = collectAddedStringEntries(
      policy.base.trustPolicyExclude,
      policy.head.trustPolicyExclude,
    );
    for (const entry of addedExcludes) {
      const displayEntry = sanitizePublicIdentifier(entry);
      findings.push({
        ruleId: "LD008",
        severity: "high",
        file: policy.file,
        subject: displayEntry,
        entryKey: `trustPolicyExclude:${displayEntry}`,
        changeKey: `policy:pnpm-trust-exclude:${entry}`,
        before: "absent",
        after: displayEntry,
        message: "Trust policy exclusion entry added to trustPolicyExclude",
        action: "Verify whether this exclusion from trustPolicy is required.",
      });
    }

    const baseTrust = policy.base.trustPolicy;
    const headTrust = policy.head.trustPolicy;
    if (
      !isUnreadable(baseTrust) &&
      !isUnreadable(headTrust) &&
      baseTrust.status === "present" &&
      baseTrust.value === "no-downgrade"
    ) {
      if (headTrust.status === "absent") {
        findings.push({
          ruleId: "LD008",
          severity: "high",
          file: policy.file,
          subject: "trustPolicy",
          entryKey: "trustPolicy",
          changeKey: "policy:pnpm-trust:trustPolicy",
          before: "no-downgrade",
          after: "absent",
          message:
            policy.changeKind === "deleted"
              ? "pnpm-workspace.yaml with trustPolicy: no-downgrade was deleted"
              : "trustPolicy: no-downgrade was removed",
          action: "Restore trustPolicy: no-downgrade in pnpm-workspace.yaml unless explicitly approved.",
        });
      } else if (headTrust.status === "present" && headTrust.value !== "no-downgrade") {
        findings.push({
          ruleId: "LD008",
          severity: "high",
          file: policy.file,
          subject: "trustPolicy",
          entryKey: "trustPolicy",
          changeKey: "policy:pnpm-trust:trustPolicy",
          before: "no-downgrade",
          after: headTrust.value === "off" ? "off" : "<custom-value>",
          message: "trustPolicy changed from no-downgrade",
          action: "Restore trustPolicy: no-downgrade in pnpm-workspace.yaml unless explicitly approved.",
        });
      }
    }
  }

  return sortFindings(findings);
}

export function evaluateLd009(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const policy of changeSet.policies) {
    if (policy.format !== "pnpm-workspace") continue;
    const baseAge = policy.base.minimumReleaseAge;
    const headAge = policy.head.minimumReleaseAge;
    if (isUnreadable(baseAge) || isUnreadable(headAge)) continue;
    if (baseAge.status !== "present" || baseAge.value <= 0) continue;

    if (headAge.status === "absent") {
      findings.push({
        ruleId: "LD009",
        severity: "medium",
        file: policy.file,
        subject: "minimumReleaseAge",
        entryKey: "minimumReleaseAge",
        changeKey: "policy:pnpm-release-age",
        before: String(baseAge.value),
        after: "absent",
        message:
          policy.changeKind === "deleted"
            ? "pnpm-workspace.yaml with minimumReleaseAge was deleted"
            : "minimumReleaseAge was removed",
        action: "Review the removal of minimumReleaseAge in pnpm-workspace.yaml.",
      });
    } else if (headAge.status === "present" && headAge.value < baseAge.value) {
      findings.push({
        ruleId: "LD009",
        severity: "medium",
        file: policy.file,
        subject: "minimumReleaseAge",
        entryKey: "minimumReleaseAge",
        changeKey: "policy:pnpm-release-age",
        before: String(baseAge.value),
        after: String(headAge.value),
        message: "minimumReleaseAge was lowered",
        action: "Review the reduction of minimumReleaseAge in pnpm-workspace.yaml.",
      });
    }
  }

  return sortFindings(findings);
}

export const LD004_RULE: RuleDefinition = Object.freeze({
  id: "LD004",
  severity: "high",
  evaluate: evaluateLd004,
});

export const LD005_RULE: RuleDefinition = Object.freeze({
  id: "LD005",
  severity: "high",
  evaluate: evaluateLd005,
});

export const LD006_RULE: RuleDefinition = Object.freeze({
  id: "LD006",
  severity: "critical",
  evaluate: evaluateLd006,
});

export const LD007_RULE: RuleDefinition = Object.freeze({
  id: "LD007",
  severity: "high",
  evaluate: evaluateLd007,
});

export const LD008_RULE: RuleDefinition = Object.freeze({
  id: "LD008",
  severity: "high",
  evaluate: evaluateLd008,
});

export const LD009_RULE: RuleDefinition = Object.freeze({
  id: "LD009",
  severity: "medium",
  evaluate: evaluateLd009,
});

export const POLICY_RULES: readonly RuleDefinition[] = Object.freeze([
  LD004_RULE,
  LD005_RULE,
  LD006_RULE,
  LD007_RULE,
  LD008_RULE,
  LD009_RULE,
]);

export function evaluatePolicyRules(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];
  for (const rule of POLICY_RULES) {
    const evaluated = rule.evaluate(changeSet);
    for (let i = 0; i < evaluated.length; i += 1) {
      findings.push(evaluated[i]!);
    }
  }
  return sortFindings(findings);
}
