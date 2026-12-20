import {
  canonicalizeNestedTree,
  compareCodePoint,
} from "../core/canonical.js";
import { MAX_DEPTH } from "../core/limits.js";
import {
  SEVERITY_RANK,
  type CandidateFinding,
  type CanonicalTreeValue,
  type ChangeSet,
  type Evidence,
  type NormalizedPackageEntry,
  type PatchedDependencyEntry,
  type Severity,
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

function isPresentTrue(ev: Evidence<boolean>): boolean {
  return ev.status === "present" && ev.value === true;
}

function isAbsentOrFalse(ev: Evidence<boolean>): boolean {
  return ev.status === "absent" || (ev.status === "present" && ev.value === false);
}

function formatEntrySubject(entry: NormalizedPackageEntry): string {
  return entry.effectiveName.status === "present" ? entry.effectiveName.value : entry.locator;
}

function redactTreeForDisplay(root: CanonicalTreeValue): CanonicalTreeValue {
  if (typeof root === "string") return sanitizePublicIdentifier(root);
  if (root === null || typeof root !== "object") return root;

  type Frame =
    | {
        readonly kind: "array";
        readonly src: readonly CanonicalTreeValue[];
        readonly target: CanonicalTreeValue[];
        readonly depth: number;
        index: number;
      }
    | {
        readonly kind: "object";
        readonly src: Readonly<Record<string, CanonicalTreeValue>>;
        readonly keys: readonly string[];
        readonly target: Record<string, CanonicalTreeValue>;
        readonly usedKeys: Map<string, number>;
        readonly depth: number;
        index: number;
      };

  const makeContainer = (
    node: readonly CanonicalTreeValue[] | Readonly<Record<string, CanonicalTreeValue>>,
    depth: number,
  ): { value: CanonicalTreeValue; frame: Frame } => {
    if (Array.isArray(node)) {
      const target: CanonicalTreeValue[] = new Array(node.length);
      return {
        value: target,
        frame: { kind: "array", src: node, target, depth, index: 0 },
      };
    }
    const record = node as Readonly<Record<string, CanonicalTreeValue>>;
    const target = Object.create(null) as Record<string, CanonicalTreeValue>;
    return {
      value: target,
      frame: {
        kind: "object",
        src: record,
        keys: Object.keys(record).sort(compareCodePoint),
        target,
        usedKeys: new Map<string, number>(),
        depth,
        index: 0,
      },
    };
  };

  const rootContainer = makeContainer(root, 0);
  const stack: Frame[] = [rootContainer.frame];

  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    if (frame.kind === "array") {
      if (frame.index >= frame.src.length) {
        stack.pop();
        continue;
      }
      const idx = frame.index;
      frame.index += 1;
      const child = frame.src[idx]!;
      if (typeof child === "string") {
        frame.target[idx] = sanitizePublicIdentifier(child);
      } else if (child === null || typeof child !== "object") {
        frame.target[idx] = child;
      } else if (frame.depth >= MAX_DEPTH) {
        frame.target[idx] = "<truncated-depth>";
      } else {
        const sub = makeContainer(child, frame.depth + 1);
        frame.target[idx] = sub.value;
        stack.push(sub.frame);
      }
    } else {
      if (frame.index >= frame.keys.length) {
        stack.pop();
        continue;
      }
      const key = frame.keys[frame.index]!;
      frame.index += 1;
      const safeBase = sanitizePublicIdentifier(key);
      let safeKey = safeBase;
      if (Object.hasOwn(frame.target, safeKey)) {
        let suffix = (frame.usedKeys.get(safeBase) ?? 1) + 1;
        while (Object.hasOwn(frame.target, `${safeBase}#${suffix}`)) {
          suffix += 1;
        }
        frame.usedKeys.set(safeBase, suffix);
        safeKey = `${safeBase}#${suffix}`;
      } else {
        frame.usedKeys.set(safeBase, 1);
      }
      const child = frame.src[key]!;
      if (typeof child === "string") {
        frame.target[safeKey] = sanitizePublicIdentifier(child);
      } else if (child === null || typeof child !== "object") {
        frame.target[safeKey] = child;
      } else if (frame.depth >= MAX_DEPTH) {
        frame.target[safeKey] = "<truncated-depth>";
      } else {
        const sub = makeContainer(child, frame.depth + 1);
        frame.target[safeKey] = sub.value;
        stack.push(sub.frame);
      }
    }
  }

  return rootContainer.value;
}

function formatCanonicalTree(node: CanonicalTreeValue): string | null {
  const redacted = redactTreeForDisplay(node);
  const res = canonicalizeNestedTree(redacted);
  return res.ok ? res.serialized : null;
}

function evidenceStringEqual(a: Evidence<string>, b: Evidence<string>): boolean {
  if (a.status !== b.status) return false;
  if (a.status === "present" && b.status === "present") return a.value === b.value;
  return true;
}

function isStringEvidenceKnownComparable(a: Evidence<string>, b: Evidence<string>): boolean {
  return (
    (a.status === "present" || a.status === "absent") &&
    (b.status === "present" || b.status === "absent")
  );
}

function formatPatchedEntry(entry: PatchedDependencyEntry): string {
  const pathPart =
    entry.path.status === "present"
      ? `path=${sanitizePublicIdentifier(entry.path.value)}`
      : entry.path.status === "absent"
        ? "path=absent"
        : `path=<${entry.path.status}>`;
  if (entry.hash.status === "present") {
    return `${pathPart}, hash=${sanitizePublicIdentifier(entry.hash.value)}`;
  }
  if (entry.hash.status === "absent") {
    return pathPart;
  }
  return `${pathPart}, hash=<${entry.hash.status}>`;
}

export function evaluateLd017(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    for (const entry of lock.added) {
      const subject = sanitizePublicIdentifier(formatEntrySubject(entry));
      const entryKey = sanitizePublicIdentifier(entry.locator);
      if (isPresentTrue(entry.inBundle)) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject,
          entryKey,
          changeKey: `pkg:${entry.locator}:bundle`,
          before: null,
          after: "inBundle: true",
          message: "Bundled package flag introduced.",
          action: "Review why this package is marked as bundled in the lockfile.",
        });
      }
      if (isPresentTrue(entry.patched)) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject,
          entryKey,
          changeKey: `pkg:${entry.locator}:patched`,
          before: null,
          after: "patched: true",
          message: "Patched package flag introduced.",
          action: "Review the patch applied to this package.",
        });
      }
    }

    for (const pair of lock.modified) {
      const subject = sanitizePublicIdentifier(formatEntrySubject(pair.head));
      const entryKey = sanitizePublicIdentifier(pair.head.locator);
      if (isAbsentOrFalse(pair.base.inBundle) && isPresentTrue(pair.head.inBundle)) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject,
          entryKey,
          changeKey: `pkg:${pair.head.locator}:bundle`,
          before: pair.base.inBundle.status === "present" ? "inBundle: false" : "absent",
          after: "inBundle: true",
          message: "Bundled package flag appeared.",
          action: "Review why this package changed to bundled in the lockfile.",
        });
      }
      if (isAbsentOrFalse(pair.base.patched) && isPresentTrue(pair.head.patched)) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject,
          entryKey,
          changeKey: `pkg:${pair.head.locator}:patched`,
          before: pair.base.patched.status === "present" ? "patched: false" : "absent",
          after: "patched: true",
          message: "Patched package flag appeared.",
          action: "Review the patch applied to this package.",
        });
      }
    }

    for (const group of lock.ambiguousGroups) {
      let removedBundle = 0;
      let addedBundle = 0;
      let removedPatched = 0;
      let addedPatched = 0;

      for (const entry of group.removed) {
        if (isPresentTrue(entry.inBundle)) removedBundle += 1;
        if (isPresentTrue(entry.patched)) removedPatched += 1;
      }
      for (const entry of group.added) {
        if (isPresentTrue(entry.inBundle)) addedBundle += 1;
        if (isPresentTrue(entry.patched)) addedPatched += 1;
      }

      const displayGroupName = sanitizePublicIdentifier(group.effectiveName);

      if (addedBundle > removedBundle) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject: displayGroupName,
          entryKey: displayGroupName,
          changeKey: `ambig:${group.effectiveName}:bundle`,
          before: `inBundle count: ${removedBundle}`,
          after: `inBundle count: ${addedBundle}`,
          message: `Bundled package flag count increased from ${removedBundle} to ${addedBundle} across ambiguous entries.`,
          action: "Review bundled package entries for this package name.",
        });
      }

      if (addedPatched > removedPatched) {
        findings.push({
          ruleId: "LD017",
          severity: "medium",
          file: lock.file,
          subject: displayGroupName,
          entryKey: displayGroupName,
          changeKey: `ambig:${group.effectiveName}:patched`,
          before: `patched count: ${removedPatched}`,
          after: `patched count: ${addedPatched}`,
          message: `Patched package flag count increased from ${removedPatched} to ${addedPatched} across ambiguous entries.`,
          action: "Review patched package entries for this package name.",
        });
      }
    }

    for (const entry of lock.pnpmPatchedAdded) {
      const displayKey = sanitizePublicIdentifier(entry.basePackageKey);
      const snapshotWord = entry.totalHeadContextCount === 1 ? "snapshot" : "snapshots";
      findings.push({
        ruleId: "LD017",
        severity: "medium",
        file: lock.file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `pnpm-patched:${entry.basePackageKey}`,
        before: null,
        after: `patched: true (${entry.totalHeadContextCount} peer ${snapshotWord})`,
        message: `Package marked patched across ${entry.totalHeadContextCount} peer ${snapshotWord} (${entry.addedContextCount} newly patched).`,
        action: "Review the patch entry and affected peer snapshot contexts.",
      });
    }
  }

  return sortFindings(findings);
}

function compareOverridesMaps(
  file: string,
  source: string,
  baseEv: Evidence<Readonly<Record<string, CanonicalTreeValue>>>,
  headEv: Evidence<Readonly<Record<string, CanonicalTreeValue>>>,
  findings: CandidateFinding[],
): void {
  if (
    baseEv.status === "unknown" ||
    headEv.status === "unknown" ||
    baseEv.status === "unsupported" ||
    headEv.status === "unsupported"
  ) {
    return;
  }

  if (headEv.status === "absent") return;

  const baseMap = baseEv.status === "present" ? baseEv.value : undefined;
  const headMap = headEv.value;
  const headKeys = Object.keys(headMap).sort(compareCodePoint);

  for (const key of headKeys) {
    const headVal = headMap[key]!;
    const headCanon = canonicalizeNestedTree(headVal);
    if (!headCanon.ok) continue;

    const displayKey = sanitizePublicIdentifier(key);
    const hasBase = baseMap !== undefined && Object.hasOwn(baseMap, key);
    if (!hasBase) {
      const afterDisplay = formatCanonicalTree(headCanon.tree) ?? "<unserializable>";
      findings.push({
        ruleId: "LD018",
        severity: "high",
        file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `overrides:${source}:${key}`,
        before: null,
        after: afterDisplay,
        message: `Override entry "${displayKey}" added in ${source}.`,
        action: "Verify that this dependency override is intended and properly scoped.",
      });
      continue;
    }

    const baseVal = baseMap[key]!;
    const baseCanon = canonicalizeNestedTree(baseVal);
    if (!baseCanon.ok) continue;

    if (baseCanon.serialized !== headCanon.serialized) {
      const beforeDisplay = formatCanonicalTree(baseCanon.tree) ?? "<unserializable>";
      const afterDisplay = formatCanonicalTree(headCanon.tree) ?? "<unserializable>";
      findings.push({
        ruleId: "LD018",
        severity: "high",
        file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `overrides:${source}:${key}`,
        before: beforeDisplay,
        after: afterDisplay,
        message: `Override entry "${displayKey}" changed in ${source}.`,
        action: "Verify that this dependency override change is intended and properly scoped.",
      });
    }
  }
}

function comparePatchedDepsMaps(
  file: string,
  source: string,
  baseEv: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>,
  headEv: Evidence<Readonly<Record<string, PatchedDependencyEntry>>>,
  findings: CandidateFinding[],
): void {
  if (
    baseEv.status === "unknown" ||
    headEv.status === "unknown" ||
    baseEv.status === "unsupported" ||
    headEv.status === "unsupported"
  ) {
    return;
  }

  if (headEv.status === "absent") return;

  const baseMap = baseEv.status === "present" ? baseEv.value : undefined;
  const headMap = headEv.value;
  const headKeys = Object.keys(headMap).sort(compareCodePoint);

  for (const key of headKeys) {
    const headEntry = headMap[key]!;
    const displayKey = sanitizePublicIdentifier(key);
    const hasBase = baseMap !== undefined && Object.hasOwn(baseMap, key);
    if (!hasBase) {
      findings.push({
        ruleId: "LD018",
        severity: "high",
        file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `patched-deps:${source}:${key}`,
        before: null,
        after: formatPatchedEntry(headEntry),
        message: `Patched dependency entry "${displayKey}" added in ${source}.`,
        action: "Review the patch file and hash referenced by this entry.",
      });
      continue;
    }

    const baseEntry = baseMap[key]!;
    const pathChanged =
      isStringEvidenceKnownComparable(baseEntry.path, headEntry.path) &&
      !evidenceStringEqual(baseEntry.path, headEntry.path);
    const hashChanged =
      isStringEvidenceKnownComparable(baseEntry.hash, headEntry.hash) &&
      !evidenceStringEqual(baseEntry.hash, headEntry.hash);

    if (pathChanged || hashChanged) {
      const changedFields =
        pathChanged && hashChanged ? "path and hash" : pathChanged ? "path" : "hash";
      findings.push({
        ruleId: "LD018",
        severity: "high",
        file,
        subject: displayKey,
        entryKey: displayKey,
        changeKey: `patched-deps:${source}:${key}`,
        before: formatPatchedEntry(baseEntry),
        after: formatPatchedEntry(headEntry),
        message: `Patched dependency entry "${displayKey}" ${changedFields} changed in ${source}.`,
        action: "Review the updated patch file and hash referenced by this entry.",
      });
    }
  }
}

export function evaluateLd018(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];

  for (const lock of changeSet.locks) {
    compareOverridesMaps(
      lock.file,
      "lock-overrides",
      lock.overridesBase,
      lock.overridesHead,
      findings,
    );
    comparePatchedDepsMaps(
      lock.file,
      "lock-patched",
      lock.patchedDependenciesBase,
      lock.patchedDependenciesHead,
      findings,
    );
  }

  for (const policy of changeSet.policies) {
    if (policy.format === "pnpm-workspace") {
      compareOverridesMaps(
        policy.file,
        "pnpm-workspace-overrides",
        policy.base.overrides,
        policy.head.overrides,
        findings,
      );
      comparePatchedDepsMaps(
        policy.file,
        "pnpm-workspace-patched",
        policy.base.patchedDependencies,
        policy.head.patchedDependencies,
        findings,
      );
    } else if (policy.format === "package-json") {
      compareOverridesMaps(
        policy.file,
        "package-json-overrides",
        policy.base.overrides,
        policy.head.overrides,
        findings,
      );
      compareOverridesMaps(
        policy.file,
        "package-json-pnpm-overrides",
        policy.base.pnpmOverrides,
        policy.head.pnpmOverrides,
        findings,
      );
      comparePatchedDepsMaps(
        policy.file,
        "package-json-pnpm-patched",
        policy.base.pnpmPatchedDependencies,
        policy.head.pnpmPatchedDependencies,
        findings,
      );
    }
  }

  return sortFindings(findings);
}

export const LD017_RULE: RuleDefinition = Object.freeze({
  id: "LD017",
  severity: "medium",
  evaluate: evaluateLd017,
});

export const LD018_RULE: RuleDefinition = Object.freeze({
  id: "LD018",
  severity: "high",
  evaluate: evaluateLd018,
});

export const OVERRIDE_RULES: readonly RuleDefinition[] = Object.freeze([LD017_RULE, LD018_RULE]);

export function evaluateOverrideRules(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];
  for (const rule of OVERRIDE_RULES) {
    const evaluated = rule.evaluate(changeSet);
    for (let i = 0; i < evaluated.length; i += 1) {
      findings.push(evaluated[i]!);
    }
  }
  return sortFindings(findings);
}
