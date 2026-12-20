import { compareCodePoint } from "../core/canonical.js";
import {
  SEVERITY_RANK,
  type CandidateFinding,
  type ChangeSet,
} from "../core/model.js";
import { BINARY_RULES } from "./binaries.js";
import { INTEGRITY_RULES } from "./integrity.js";
import { OVERRIDE_RULES } from "./overrides.js";
import { POLICY_RULES } from "./policy.js";
import { SCRIPT_RULES, type RuleDefinition } from "./scripts.js";
import { SOURCE_RULES } from "./sources.js";

export type { RuleDefinition };

const combinedRules: RuleDefinition[] = [
  ...SCRIPT_RULES,
  ...POLICY_RULES,
  ...SOURCE_RULES,
  ...OVERRIDE_RULES,
  ...INTEGRITY_RULES,
  ...BINARY_RULES,
];

combinedRules.sort((a, b) => compareCodePoint(a.id, b.id));

export const RULES: readonly RuleDefinition[] = Object.freeze(combinedRules);

const validIds = new Set<string>();
const ruleById = new Map<string, RuleDefinition>();

for (const rule of RULES) {
  validIds.add(rule.id);
  ruleById.set(rule.id, rule);
}

export const VALID_RULE_IDS: ReadonlySet<string> = validIds;
export const RULE_BY_ID: ReadonlyMap<string, RuleDefinition> = ruleById;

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

export function evaluateAllRules(changeSet: ChangeSet): readonly CandidateFinding[] {
  const findings: CandidateFinding[] = [];
  for (const rule of RULES) {
    const evaluated = rule.evaluate(changeSet);
    for (let i = 0; i < evaluated.length; i += 1) {
      findings.push(evaluated[i]!);
    }
  }
  findings.sort(compareCandidateFindings);
  return Object.freeze(findings);
}
