import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalizeUrl, compareCodePoint } from "../../src/core/canonical.js";
import {
  SEVERITY_RANK,
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  type CandidateFinding,
  type CanonicalTreeValue,
  type CanonicalUrl,
  type ChangeSet,
  type LockChangeSet,
  type NormalizedPackageEntry,
  type NpmrcPolicySnapshot,
  type PackageJsonPolicySnapshot,
  type PnpmWorkspacePolicySnapshot,
  type PolicyDelta,
  type Severity,
  type SriSet,
} from "../../src/core/model.js";
import {
  RULES,
  RULE_BY_ID,
  VALID_RULE_IDS,
  evaluateAllRules,
} from "../../src/rules/index.js";
import { evaluatePolicyRules } from "../../src/rules/policy.js";
import {
  MAX_SANITIZE_NESTING,
  hasOpaqueQueryInRawUrl,
  safePublicUrl,
  sanitizePublicIdentifier,
} from "../../src/rules/sanitize.js";

const EXPECTED_RULE_IDS: readonly string[] = [
  "LD001",
  "LD002",
  "LD003",
  "LD004",
  "LD005",
  "LD006",
  "LD007",
  "LD008",
  "LD009",
  "LD010",
  "LD011",
  "LD012",
  "LD013",
  "LD014",
  "LD015",
  "LD016",
  "LD017",
  "LD018",
  "LD019",
  "LD020",
  "LD021",
  "LD022",
  "LD023",
  "LD030",
  "LD031",
  "LD032",
  "LD040",
  "LD041",
];

const SHA512_A: SriSet = [{ alg: "sha512", digest: "A".repeat(86) + "==" }];
const SHA512_B: SriSet = [{ alg: "sha512", digest: "B".repeat(86) + "==" }];
const SHA1_A: SriSet = [{ alg: "sha1", digest: "C".repeat(27) + "=" }];

function mustUrl(raw: string): CanonicalUrl {
  const res = canonicalizeUrl(raw);
  assert.equal(res.ok, true, `expected valid URL: ${raw}`);
  if (!res.ok) throw new Error(`invalid URL: ${raw}`);
  return res.value;
}

function makePkg(
  locator: string,
  overrides: Partial<NormalizedPackageEntry> = {},
): NormalizedPackageEntry {
  return {
    locator,
    effectiveName: overrides.effectiveName ?? evidencePresent("pkg"),
    explicitName: overrides.explicitName ?? evidenceAbsent(),
    derivedName: overrides.derivedName ?? evidencePresent("pkg"),
    version: overrides.version ?? evidencePresent("1.0.0"),
    sourceKind: overrides.sourceKind ?? evidencePresent("registry"),
    resolvedUrl: overrides.resolvedUrl ?? evidenceAbsent(),
    localPath: overrides.localPath ?? evidenceAbsent(),
    integrity: overrides.integrity ?? evidenceAbsent(),
    hasInstallScript: overrides.hasInstallScript ?? evidenceAbsent(),
    prepare: overrides.prepare ?? evidenceAbsent(),
    bin: overrides.bin ?? evidenceAbsent(),
    hasBin: overrides.hasBin ?? evidenceAbsent(),
    inBundle: overrides.inBundle ?? evidenceAbsent(),
    patched: overrides.patched ?? evidenceAbsent(),
    isLink: overrides.isLink ?? evidenceAbsent(),
    gitHosted: overrides.gitHosted ?? evidenceAbsent(),
  };
}

function makeLock(overrides: Partial<LockChangeSet> = {}): LockChangeSet {
  return {
    file: overrides.file ?? "package-lock.json",
    format: overrides.format ?? "npm-v3",
    changeKind: overrides.changeKind ?? "diff",
    modified: overrides.modified ?? [],
    added: overrides.added ?? [],
    removed: overrides.removed ?? [],
    ambiguousGroups: overrides.ambiguousGroups ?? [],
    pnpmPatchedAdded: overrides.pnpmPatchedAdded ?? [],
    overridesBase: overrides.overridesBase ?? evidenceAbsent(),
    overridesHead: overrides.overridesHead ?? evidenceAbsent(),
    patchedDependenciesBase: overrides.patchedDependenciesBase ?? evidenceAbsent(),
    patchedDependenciesHead: overrides.patchedDependenciesHead ?? evidenceAbsent(),
    diagnostics: overrides.diagnostics ?? [],
  };
}

function emptyNpmrc(): NpmrcPolicySnapshot {
  return {
    ignoreScripts: evidenceAbsent(),
    defaultRegistry: evidenceAbsent(),
    scopedRegistries: evidenceAbsent(),
  };
}

function emptyPnpmWs(): PnpmWorkspacePolicySnapshot {
  return {
    allowBuilds: evidenceAbsent(),
    onlyBuiltDependencies: evidenceAbsent(),
    ignoredBuiltDependencies: evidenceAbsent(),
    dangerouslyAllowAllBuilds: evidenceAbsent(),
    trustPolicy: evidenceAbsent(),
    trustPolicyExclude: evidenceAbsent(),
    minimumReleaseAge: evidenceAbsent(),
    overrides: evidenceAbsent(),
    patchedDependencies: evidenceAbsent(),
  };
}

function emptyPkgJson(): PackageJsonPolicySnapshot {
  return {
    allowScripts: evidenceAbsent(),
    overrides: evidenceAbsent(),
    pnpmOnlyBuiltDependencies: evidenceAbsent(),
    pnpmNeverBuiltDependencies: evidenceAbsent(),
    pnpmOverrides: evidenceAbsent(),
    pnpmPatchedDependencies: evidenceAbsent(),
  };
}

function makeChangeSet(
  locks: readonly LockChangeSet[] = [],
  policies: readonly PolicyDelta[] = [],
): ChangeSet {
  return { locks, policies, files: [], diagnostics: [] };
}

function assertSortedFindings(findings: readonly CandidateFinding[]): void {
  const sorted = [...findings].sort(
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
  assert.deepEqual(findings, sorted);
}

describe("rules catalog invariants (Task 8g)", () => {
  it("exports 28 frozen, uniquely identified, code-point sorted rules with exact severity distribution", () => {
    assert.equal(Object.isFrozen(RULES), true);
    assert.equal(RULES.length, 28);
    assert.equal(VALID_RULE_IDS.size, 28);
    assert.equal(RULE_BY_ID.size, 28);

    assert.deepEqual(
      RULES.map((r) => r.id),
      EXPECTED_RULE_IDS,
    );

    const bySeverity: Record<Severity, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      info: 0,
    };
    for (const rule of RULES) {
      assert.equal(Object.isFrozen(rule), true);
      assert.equal(VALID_RULE_IDS.has(rule.id), true);
      assert.equal(RULE_BY_ID.get(rule.id), rule);
      bySeverity[rule.severity] += 1;
    }

    assert.deepEqual(bySeverity, {
      critical: 2,
      high: 19,
      medium: 6,
      info: 1,
    });
  });

  it("covers positive and negative fixtures for all 28 rules via RULE_BY_ID and evaluateAllRules", () => {
    const cases: ReadonlyArray<{
      readonly id: string;
      readonly positive: ChangeSet;
      readonly negative: ChangeSet;
    }> = [
      // LD001
      {
        id: "LD001",
        positive: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/a", { hasInstallScript: evidencePresent(false) }),
                head: makePkg("node_modules/a", { hasInstallScript: evidencePresent(true) }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/a", { hasInstallScript: evidencePresent(true) }),
                head: makePkg("node_modules/a", { hasInstallScript: evidencePresent(true) }),
              },
            ],
          }),
        ]),
      },
      // LD002
      {
        id: "LD002",
        positive: makeChangeSet([
          makeLock({
            added: [makePkg("node_modules/b", { hasInstallScript: evidencePresent(true) })],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            added: [makePkg("node_modules/b", { hasInstallScript: evidencePresent(false) })],
          }),
        ]),
      },
      // LD003
      {
        id: "LD003",
        positive: makeChangeSet([
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            added: [
              makePkg("g@1.0.0", {
                sourceKind: evidencePresent("git"),
                prepare: evidencePresent(true),
              }),
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            added: [
              makePkg("r@1.0.0", {
                sourceKind: evidencePresent("registry"),
                prepare: evidencePresent(true),
              }),
            ],
          }),
        ]),
      },
      // LD004
      {
        id: "LD004",
        positive: makeChangeSet(
          [],
          [
            {
              file: "pnpm-workspace.yaml",
              format: "pnpm-workspace",
              changeKind: "diff",
              base: emptyPnpmWs(),
              head: { ...emptyPnpmWs(), onlyBuiltDependencies: evidencePresent(["esbuild"]) },
              diagnostics: [],
            },
          ],
        ),
        negative: makeChangeSet(
          [],
          [
            {
              file: "pnpm-workspace.yaml",
              format: "pnpm-workspace",
              changeKind: "diff",
              base: { ...emptyPnpmWs(), onlyBuiltDependencies: evidencePresent(["esbuild"]) },
              head: { ...emptyPnpmWs(), onlyBuiltDependencies: evidencePresent(["esbuild"]) },
              diagnostics: [],
            },
          ],
        ),
      },
      // LD005
      {
        id: "LD005",
        positive: makeChangeSet(
          [],
          [
            {
              file: "package.json",
              format: "package-json",
              changeKind: "diff",
              base: emptyPkgJson(),
              head: { ...emptyPkgJson(), allowScripts: evidencePresent({ esbuild: true }) },
              diagnostics: [],
            },
          ],
        ),
        negative: makeChangeSet(
          [],
          [
            {
              file: "package.json",
              format: "package-json",
              changeKind: "diff",
              base: emptyPkgJson(),
              head: { ...emptyPkgJson(), allowScripts: evidencePresent({ esbuild: false }) },
              diagnostics: [],
            },
          ],
        ),
      },
      // LD006
      {
        id: "LD006",
        positive: makeChangeSet(
          [],
          [
            {
              file: "pnpm-workspace.yaml",
              format: "pnpm-workspace",
              changeKind: "diff",
              base: emptyPnpmWs(),
              head: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(true) },
              diagnostics: [],
            },
          ],
        ),
        negative: makeChangeSet(
          [],
          [
            {
              file: "pnpm-workspace.yaml",
              format: "pnpm-workspace",
              changeKind: "diff",
              base: emptyPnpmWs(),
              head: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(false) },
              diagnostics: [],
            },
          ],
        ),
      },
      // LD007
      {
        id: "LD007",
        positive: makeChangeSet(
          [],
          [
            {
              file: ".npmrc",
              format: "npmrc",
              changeKind: "diff",
              base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
              head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
              diagnostics: [],
            },
          ],
        ),
        negative: makeChangeSet(
          [],
          [
            {
              file: ".npmrc",
              format: "npmrc",
              changeKind: "diff",
              base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
              head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
              diagnostics: [],
            },
          ],
        ),
      },
      // LD008
      {
        id: "LD008",
        positive: makeChangeSet(
          [],
          [
            {
              file: "pnpm-workspace.yaml",
              format: "pnpm-workspace",
              changeKind: "diff",
              base: { ...emptyPnpmWs(), trustPolicy: evidencePresent("no-downgrade") },
              head: { ...emptyPnpmWs(), trustPolicy: evidencePresent("off") },
              diagnostics: [],
            },
          ],
        ),
        negative: makeChangeSet(
          [],
          [
            {
              file: "pnpm-workspace.yaml",
              format: "pnpm-workspace",
              changeKind: "diff",
              base: { ...emptyPnpmWs(), trustPolicy: evidencePresent("no-downgrade") },
              head: { ...emptyPnpmWs(), trustPolicy: evidencePresent("no-downgrade") },
              diagnostics: [],
            },
          ],
        ),
      },
      // LD009
      {
        id: "LD009",
        positive: makeChangeSet(
          [],
          [
            {
              file: "pnpm-workspace.yaml",
              format: "pnpm-workspace",
              changeKind: "diff",
              base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
              head: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(60) },
              diagnostics: [],
            },
          ],
        ),
        negative: makeChangeSet(
          [],
          [
            {
              file: "pnpm-workspace.yaml",
              format: "pnpm-workspace",
              changeKind: "diff",
              base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(60) },
              head: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
              diagnostics: [],
            },
          ],
        ),
      },
      // LD010
      {
        id: "LD010",
        positive: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", {
                  resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/p/-/p-1.0.0.tgz")),
                }),
                head: makePkg("node_modules/p", {
                  resolvedUrl: evidencePresent(mustUrl("https://evil.example/p-1.0.0.tgz")),
                }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", {
                  resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/p/-/p-1.0.0.tgz")),
                }),
                head: makePkg("node_modules/p", {
                  version: evidencePresent("1.0.1"),
                  resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/p/-/p-1.0.1.tgz")),
                }),
              },
            ],
          }),
        ]),
      },
      // LD011
      {
        id: "LD011",
        positive: makeChangeSet([
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("p@1.0.0", { sourceKind: evidencePresent("registry") }),
                head: makePkg("p@1.0.0", {
                  sourceKind: evidencePresent("tarball"),
                  resolvedUrl: evidencePresent(mustUrl("https://cdn.example/p.tgz")),
                }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("p@1.0.0", { sourceKind: evidencePresent("registry") }),
                head: makePkg("p@1.0.0", { sourceKind: evidencePresent("registry") }),
              },
            ],
          }),
        ]),
      },
      // LD012
      {
        id: "LD012",
        positive: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", { sourceKind: evidencePresent("registry") }),
                head: makePkg("node_modules/p", {
                  sourceKind: evidencePresent("git"),
                  resolvedUrl: evidencePresent(mustUrl("git+https://github.com/org/repo.git#abc")),
                }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", { sourceKind: evidencePresent("git") }),
                head: makePkg("node_modules/p", { sourceKind: evidencePresent("registry") }),
              },
            ],
          }),
        ]),
      },
      // LD013
      {
        id: "LD013",
        positive: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/local", {
                sourceKind: evidencePresent("directory"),
                localPath: evidencePresent({ kind: "unsafe_escape", reason: "escapes_repo_root" }),
              }),
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/local", {
                sourceKind: evidencePresent("directory"),
                localPath: evidencePresent({ kind: "within_repo", normalizedPath: "packages/local" }),
              }),
            ],
          }),
        ]),
      },
      // LD014
      {
        id: "LD014",
        positive: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/h", {
                resolvedUrl: evidencePresent(mustUrl("http://insecure.example/h.tgz")),
              }),
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/h", {
                resolvedUrl: evidencePresent(mustUrl("https://secure.example/h.tgz")),
              }),
            ],
          }),
        ]),
      },
      // LD015
      {
        id: "LD015",
        positive: makeChangeSet(
          [],
          [
            {
              file: ".npmrc",
              format: "npmrc",
              changeKind: "diff",
              base: emptyNpmrc(),
              head: {
                ...emptyNpmrc(),
                defaultRegistry: evidencePresent(mustUrl("https://custom.registry.example/")),
              },
              diagnostics: [],
            },
          ],
        ),
        negative: makeChangeSet(
          [],
          [
            {
              file: ".npmrc",
              format: "npmrc",
              changeKind: "diff",
              base: emptyNpmrc(),
              head: {
                ...emptyNpmrc(),
                defaultRegistry: evidencePresent(mustUrl("https://registry.npmjs.org/")),
              },
              diagnostics: [],
            },
          ],
        ),
      },
      // LD016
      {
        id: "LD016",
        positive: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/tb", {
                sourceKind: evidencePresent("tarball"),
                resolvedUrl: evidencePresent(mustUrl("https://cdn.example/tb.tgz")),
              }),
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/reg", {
                sourceKind: evidencePresent("registry"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/reg/-/reg-1.0.0.tgz")),
              }),
            ],
          }),
        ]),
      },
      // LD017
      {
        id: "LD017",
        positive: makeChangeSet([
          makeLock({
            added: [makePkg("node_modules/bun", { inBundle: evidencePresent(true) })],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/bun", {
                inBundle: evidencePresent(false),
                patched: evidencePresent(false),
              }),
            ],
          }),
        ]),
      },
      // LD018
      {
        id: "LD018",
        positive: makeChangeSet([
          makeLock({
            overridesHead: evidencePresent({ lodash: "4.17.21" }),
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            overridesBase: evidencePresent({ lodash: "4.17.21" }),
            overridesHead: evidencePresent({ lodash: "4.17.21" }),
          }),
        ]),
      },
      // LD019
      {
        id: "LD019",
        positive: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/foo", {
                effectiveName: evidencePresent("foo"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/bar/-/bar-1.0.0.tgz")),
              }),
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/foo", {
                effectiveName: evidencePresent("foo"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/foo/-/foo-1.0.0.tgz")),
              }),
            ],
          }),
        ]),
      },
      // LD020
      {
        id: "LD020",
        positive: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", { integrity: evidencePresent(SHA512_A) }),
                head: makePkg("node_modules/p", { integrity: evidenceAbsent() }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", { integrity: evidencePresent(SHA512_A) }),
                head: makePkg("node_modules/p", { integrity: evidencePresent(SHA512_A) }),
              },
            ],
          }),
        ]),
      },
      // LD021
      {
        id: "LD021",
        positive: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", { integrity: evidencePresent(SHA512_A) }),
                head: makePkg("node_modules/p", { integrity: evidencePresent(SHA1_A) }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", { integrity: evidencePresent(SHA512_A) }),
                head: makePkg("node_modules/p", { integrity: evidencePresent([...SHA512_A, ...SHA1_A]) }),
              },
            ],
          }),
        ]),
      },
      // LD022
      {
        id: "LD022",
        positive: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", {
                  effectiveName: evidencePresent("p"),
                  version: evidencePresent("1.0.0"),
                  sourceKind: evidencePresent("registry"),
                  resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/p/-/p-1.0.0.tgz")),
                  integrity: evidencePresent(SHA512_A),
                }),
                head: makePkg("node_modules/p", {
                  effectiveName: evidencePresent("p"),
                  version: evidencePresent("1.0.0"),
                  sourceKind: evidencePresent("registry"),
                  resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/p/-/p-1.0.0.tgz")),
                  integrity: evidencePresent(SHA512_B),
                }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", {
                  effectiveName: evidencePresent("p"),
                  version: evidencePresent("1.0.0"),
                  sourceKind: evidencePresent("registry"),
                  resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/p/-/p-1.0.0.tgz")),
                  integrity: evidencePresent(SHA512_A),
                }),
                head: makePkg("node_modules/p", {
                  effectiveName: evidencePresent("p"),
                  version: evidencePresent("1.0.1"),
                  sourceKind: evidencePresent("registry"),
                  resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/p/-/p-1.0.1.tgz")),
                  integrity: evidencePresent(SHA512_B),
                }),
              },
            ],
          }),
        ]),
      },
      // LD023
      {
        id: "LD023",
        positive: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", { sourceKind: evidencePresent("registry") }),
                head: makePkg("node_modules/p", {
                  sourceKind: evidencePresent("directory"),
                  localPath: evidencePresent({ kind: "within_repo", normalizedPath: "packages/p" }),
                }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/p", { sourceKind: evidencePresent("directory") }),
                head: makePkg("node_modules/p", {
                  sourceKind: evidencePresent("directory"),
                  localPath: evidencePresent({ kind: "within_repo", normalizedPath: "packages/p" }),
                }),
              },
            ],
          }),
        ]),
      },
      // LD030
      {
        id: "LD030",
        positive: makeChangeSet([
          makeLock({
            added: [makePkg("node_modules/cli", { bin: evidencePresent({ cli: "bin/cli.js" }) })],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            added: [makePkg("node_modules/cli", { bin: evidencePresent({}) })],
          }),
        ]),
      },
      // LD031
      {
        id: "LD031",
        positive: makeChangeSet([
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            added: [makePkg("cli@1.0.0", { hasBin: evidencePresent(true) })],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            added: [makePkg("cli@1.0.0", { hasBin: evidencePresent(false) })],
          }),
        ]),
      },
      // LD032
      {
        id: "LD032",
        positive: makeChangeSet([
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            added: [makePkg("bin@1.0.0", { sourceKind: evidencePresent("binary") })],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            added: [makePkg("bin@1.0.0", { sourceKind: evidencePresent("registry") })],
          }),
        ]),
      },
      // LD040
      {
        id: "LD040",
        positive: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "exact",
                base: makePkg("node_modules/x", { effectiveName: evidencePresent("x") }),
                head: makePkg("node_modules/x", { effectiveName: evidencePresent("y") }),
              },
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            modified: [
              {
                matchLayer: "name_version",
                base: makePkg("node_modules/x", { effectiveName: evidencePresent("x") }),
                head: makePkg("node_modules/x", { effectiveName: evidencePresent("y") }),
              },
            ],
          }),
        ]),
      },
      // LD041
      {
        id: "LD041",
        positive: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/alias", {
                derivedName: evidencePresent("alias"),
                explicitName: evidencePresent("real-pkg"),
              }),
            ],
          }),
        ]),
        negative: makeChangeSet([
          makeLock({
            added: [
              makePkg("node_modules/alias", {
                derivedName: evidencePresent("alias"),
                explicitName: evidencePresent("alias"),
              }),
            ],
          }),
        ]),
      },
    ];

    assert.deepEqual(
      cases.map((c) => c.id),
      EXPECTED_RULE_IDS,
    );

    for (const c of cases) {
      const rule = RULE_BY_ID.get(c.id);
      assert.ok(rule !== undefined, `missing rule ${c.id}`);

      const posDirect = rule.evaluate(c.positive);
      const posAll = evaluateAllRules(c.positive);
      assert.equal(Object.isFrozen(posAll), true);
      assertSortedFindings(posAll);
      assert.ok(posDirect.length >= 1, `${c.id} positive fixture must emit via rule.evaluate`);
      assert.ok(
        posAll.some((f) => f.ruleId === c.id),
        `${c.id} positive fixture must emit via evaluateAllRules`,
      );

      const negDirect = rule.evaluate(c.negative);
      const negAll = evaluateAllRules(c.negative);
      assert.equal(negDirect.length, 0, `${c.id} negative fixture must not emit via rule.evaluate`);
      assert.equal(
        negAll.some((f) => f.ruleId === c.id),
        false,
        `${c.id} negative fixture must not emit via evaluateAllRules`,
      );
    }
  });
});

describe("CRIT-4..CRIT-10 through evaluateAllRules", () => {
  it("detects CRIT-4 (LD019), CRIT-5 (LD023), CRIT-6 (LD040), CRIT-7 (LD018), CRIT-8 (LD021/LD022), CRIT-10 (LD030) and preserves CRIT-9 fail-closed silence", () => {
    const secretReason = "SECRET_UNTRUSTED_UNKNOWN_REASON_CRIT9";
    const cs = makeChangeSet([
      makeLock({
        file: "package-lock.json",
        overridesHead: evidencePresent({ nested: { a: "1.0.0", b: "2.0.0" } }),
        added: [
          // CRIT-4: registry tarball pkg mismatch
          makePkg("node_modules/mismatch", {
            effectiveName: evidencePresent("mismatch"),
            resolvedUrl: evidencePresent(
              mustUrl("https://registry.npmjs.org/other/-/other-1.0.0.tgz"),
            ),
          }),
          // CRIT-10: npm bin map
          makePkg("node_modules/my-cli", {
            effectiveName: evidencePresent("my-cli"),
            bin: evidencePresent({ "my-cli": "bin/index.js" }),
          }),
        ],
        modified: [
          // CRIT-5: registry -> within-repo directory
          {
            matchLayer: "exact",
            base: makePkg("node_modules/local-swap", {
              effectiveName: evidencePresent("local-swap"),
              sourceKind: evidencePresent("registry"),
            }),
            head: makePkg("node_modules/local-swap", {
              effectiveName: evidencePresent("local-swap"),
              sourceKind: evidencePresent("directory"),
              localPath: evidencePresent({
                kind: "within_repo",
                normalizedPath: "packages/local-swap",
              }),
            }),
          },
          // CRIT-6: effectiveName change on exact match
          {
            matchLayer: "exact",
            base: makePkg("node_modules/renamed", {
              effectiveName: evidencePresent("orig-name"),
            }),
            head: makePkg("node_modules/renamed", {
              effectiveName: evidencePresent("new-name"),
            }),
          },
          // CRIT-8: downgraded_to_sha1 emits ONLY LD021 (not LD022)
          {
            matchLayer: "exact",
            base: makePkg("node_modules/sri-down", {
              effectiveName: evidencePresent("sri-down"),
              resolvedUrl: evidencePresent(
                mustUrl("https://registry.npmjs.org/sri-down/-/sri-down-1.0.0.tgz"),
              ),
              integrity: evidencePresent(SHA512_A),
            }),
            head: makePkg("node_modules/sri-down", {
              effectiveName: evidencePresent("sri-down"),
              resolvedUrl: evidencePresent(
                mustUrl("https://registry.npmjs.org/sri-down/-/sri-down-1.0.0.tgz"),
              ),
              integrity: evidencePresent(SHA1_A),
            }),
          },
          // CRIT-8: changed on identical identity/URL emits LD022
          {
            matchLayer: "exact",
            base: makePkg("node_modules/sri-changed", {
              effectiveName: evidencePresent("sri-changed"),
              resolvedUrl: evidencePresent(
                mustUrl("https://registry.npmjs.org/sri-changed/-/sri-changed-1.0.0.tgz"),
              ),
              integrity: evidencePresent(SHA512_A),
            }),
            head: makePkg("node_modules/sri-changed", {
              effectiveName: evidencePresent("sri-changed"),
              resolvedUrl: evidencePresent(
                mustUrl("https://registry.npmjs.org/sri-changed/-/sri-changed-1.0.0.tgz"),
              ),
              integrity: evidencePresent(SHA512_B),
            }),
          },
          // CRIT-8: weak_append_only silent
          {
            matchLayer: "exact",
            base: makePkg("node_modules/sri-weak", {
              effectiveName: evidencePresent("sri-weak"),
              resolvedUrl: evidencePresent(
                mustUrl("https://registry.npmjs.org/sri-weak/-/sri-weak-1.0.0.tgz"),
              ),
              integrity: evidencePresent(SHA512_A),
            }),
            head: makePkg("node_modules/sri-weak", {
              effectiveName: evidencePresent("sri-weak"),
              resolvedUrl: evidencePresent(
                mustUrl("https://registry.npmjs.org/sri-weak/-/sri-weak-1.0.0.tgz"),
              ),
              integrity: evidencePresent([...SHA512_A, ...SHA1_A]),
            }),
          },
          // CRIT-9: unknown evidence must never leak reason
          {
            matchLayer: "exact",
            base: makePkg("node_modules/unknown-ev", {
              effectiveName: evidenceUnknown(secretReason),
              integrity: evidenceUnknown(secretReason),
              bin: evidenceUnknown(secretReason),
            }),
            head: makePkg("node_modules/unknown-ev", {
              effectiveName: evidenceUnknown(secretReason),
              integrity: evidenceAbsent(),
              bin: evidenceAbsent(),
            }),
          },
        ],
      }),
    ]);

    const findings = evaluateAllRules(cs);
    assert.equal(Object.isFrozen(findings), true);
    assertSortedFindings(findings);
    assert.equal(JSON.stringify(findings).includes(secretReason), false);

    const emittedIds = new Set(findings.map((f) => f.ruleId));
    for (const id of ["LD018", "LD019", "LD021", "LD022", "LD023", "LD030", "LD040"]) {
      assert.equal(emittedIds.has(id), true, `expected ${id} in evaluateAllRules output`);
    }
    assert.equal(
      findings.some((f) => f.subject === "sri-down" && f.ruleId === "LD022"),
      false,
    );
    assert.equal(
      findings.some((f) => f.subject === "sri-weak"),
      false,
    );
    assert.equal(
      findings.some((f) => f.entryKey === "node_modules/unknown-ev"),
      false,
    );
  });
});

describe("P2-R2-01 sanitizer consolidation (iterative O(n), bounded nesting)", () => {
  it("handles all 6 adversarial 50k-repetition inputs in linear time without RangeError or secret leaks", () => {
    assert.equal(MAX_SANITIZE_NESTING, 16);

    const cases: ReadonlyArray<{
      readonly label: string;
      readonly input: string;
      readonly check: (out: string) => void;
    }> = [
      {
        label: "npm: x50k",
        input: "npm:".repeat(50_000),
        check: (out) => assert.equal(out, `${"npm:".repeat(16)}<redacted>`),
      },
      {
        label: "a@ x50k",
        input: "a@".repeat(50_000),
        check: (out) => assert.equal(out.length, 100_000),
      },
      {
        label: "( x50k",
        input: "(".repeat(50_000),
        check: (out) => assert.equal(out, `${"(".repeat(16)}<redacted>`),
      },
      {
        label: "> x50k",
        input: ">".repeat(50_000),
        check: (out) => assert.equal(out.length, 50_000),
      },
      {
        label: "a*50k://secret?tok=1",
        input: `${"a".repeat(50_000)}://secret?tok=1`,
        check: (out) => {
          assert.equal(out, "<invalid-url>");
          assert.equal(out.includes("secret"), false);
          assert.equal(out.includes("tok"), false);
        },
      },
      {
        label: "a:// x50k",
        input: "a://".repeat(50_000),
        check: (out) => assert.equal(out, "<invalid-url>"),
      },
    ];

    for (const c of cases) {
      const start = performance.now();
      const out = sanitizePublicIdentifier(c.input);
      const elapsedMs = performance.now() - start;
      assert.ok(elapsedMs < 500, `${c.label} took too long: ${elapsedMs.toFixed(1)}ms`);
      c.check(out);
    }
  });

  it("bounds nested npm: and paren depth and redacts embedded secrets", () => {
    const nestedNpmAfterPkg = `peer@${"npm:".repeat(20)}https://example.org/a.tgz?tok=SECRET`;
    const outNpm = sanitizePublicIdentifier(nestedNpmAfterPkg);
    assert.equal(outNpm, `peer@${"npm:".repeat(16)}<redacted>`);
    assert.equal(outNpm.includes("SECRET"), false);

    const nestedParensWithUrl = `${"(a".repeat(20)}https://example.org/?tok=SECRET${")".repeat(20)}`;
    const outParens = sanitizePublicIdentifier(nestedParensWithUrl);
    assert.equal(outParens.includes("SECRET"), false);
    assert.equal(outParens.includes("<redacted>"), true);

    assert.equal(
      sanitizePublicIdentifier("x@1.0.0(peer@npm:y@https://example.org/a.tgz?token=SECRET)"),
      "x@1.0.0(peer@npm:y@https://example.org/a.tgz?token=<redacted>)",
    );
    assert.equal(
      sanitizePublicIdentifier("x@1.0.0(peer@file:./x?tok=SECRET)"),
      "x@1.0.0(peer@file:./x?<redacted>)",
    );
    assert.equal(
      sanitizePublicIdentifier("x@1.0.0(a@1)(b@https://bad host/a?tok=SECRET)"),
      "x@1.0.0(a@1)(b@<invalid-url>)",
    );
    assert.equal(
      sanitizePublicIdentifier("x@https://example.org/a.tgz?token=SECRET"),
      "x@https://example.org/a.tgz?token=<redacted>",
    );
    assert.equal(
      sanitizePublicIdentifier("x@https://example.org/a.tgz?OPAQUE"),
      "x@https://example.org/a.tgz?<redacted>",
    );
  });

  it("preserves benign shorthand, file, Windows drive, and package locators", () => {
    assert.equal(
      sanitizePublicIdentifier("github:example/native-addon#0123456789abcdef"),
      "github:example/native-addon#0123456789abcdef",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./vendor/local-addon"),
      "file:./vendor/local-addon",
    );
    assert.equal(sanitizePublicIdentifier("C:/Windows"), "C:/Windows");
    assert.equal(sanitizePublicIdentifier("node_modules/foo"), "node_modules/foo");
    assert.equal(sanitizePublicIdentifier("@scope/foo@1.0.0"), "@scope/foo@1.0.0");
  });

  it("exposes hasOpaqueQueryInRawUrl and safePublicUrl with exact opaque query detection", () => {
    assert.equal(hasOpaqueQueryInRawUrl("https://example.org/a.tgz"), false);
    assert.equal(hasOpaqueQueryInRawUrl("https://example.org/a.tgz?token=abc"), false);
    assert.equal(hasOpaqueQueryInRawUrl("https://example.org/a.tgz?OPAQUE"), true);
    assert.equal(hasOpaqueQueryInRawUrl("https://example.org/a.tgz?token=%E0%A4%A"), true);
    assert.equal(hasOpaqueQueryInRawUrl("https://example.org/a.tgz?token=%20%3D"), true);

    const normalUrl = mustUrl("https://example.org/a.tgz?token=SECRET");
    assert.equal(safePublicUrl(normalUrl), "https://example.org/a.tgz?token=<redacted>");
    const opaqueUrl: CanonicalUrl = {
      ...normalUrl,
      pathQuery: "/a.tgz?OPAQUE",
      publicUrl: "https://example.org/a.tgz?OPAQUE",
    };
    assert.equal(safePublicUrl(opaqueUrl), "https://example.org/a.tgz?<redacted>");
  });

  it("handles deeply nested override trees iteratively in LD018 without blowing the JS stack", () => {
    let deep: CanonicalTreeValue = "https://example.org/leaf.tgz?token=SECRET";
    for (let i = 0; i < 60; i += 1) {
      deep = { [`level${i}`]: deep };
    }
    const cs = makeChangeSet([makeLock({ overridesHead: evidencePresent({ root: deep }) })]);
    const findings = evaluateAllRules(cs);
    assert.equal(JSON.stringify(findings).includes("SECRET"), false);
  });
});

describe("M5b Round 1 audit regressions (P1-01, P2-01, P2-02)", () => {
  it("P1-01: aggregates 140,000 LD004 findings across 4 policies without spread RangeError", () => {
    const policies: PolicyDelta[] = [];
    for (let p = 0; p < 4; p += 1) {
      const entries: string[] = new Array(35_000);
      for (let i = 0; i < 35_000; i += 1) {
        entries[i] = `pkg-${p}-${i}`;
      }
      policies.push({
        file: `packages/app-${p}/package.json`,
        format: "package-json",
        changeKind: "diff",
        base: emptyPkgJson(),
        head: {
          ...emptyPkgJson(),
          pnpmOnlyBuiltDependencies: evidencePresent(entries),
        },
        diagnostics: [],
      });
    }

    const cs = makeChangeSet([], policies);
    const policyFindings = evaluatePolicyRules(cs);
    assert.equal(policyFindings.length, 140_000);
    assert.equal(policyFindings[0]?.ruleId, "LD004");
    assert.equal(policyFindings[policyFindings.length - 1]?.ruleId, "LD004");

    const allFindings = evaluateAllRules(cs);
    assert.equal(Object.isFrozen(allFindings), true);
    assert.equal(allFindings.length, 140_000);
    assert.equal(allFindings[0]?.ruleId, "LD004");
    assert.equal(allFindings[allFindings.length - 1]?.ruleId, "LD004");
  });

  it("P2-01: keeps scheme detection and hash-fragment scanning strictly linear at 5k and 50k", () => {
    for (const n of [5_000, 50_000]) {
      const cases: ReadonlyArray<{
        readonly label: string;
        readonly input: string;
        readonly expected: string;
      }> = [
        {
          label: `a*${n}>`,
          input: `${"a".repeat(n)}>`,
          expected: `${"a".repeat(n)}>`,
        },
        {
          label: `#*${n}`,
          input: "#".repeat(n),
          expected: "#".repeat(n),
        },
        {
          label: `((((( #*${n} )))))`,
          input: `${"(".repeat(5)}${"#".repeat(n)}${")".repeat(5)}`,
          expected: `${"(".repeat(5)}${"#".repeat(n)}${")".repeat(5)}`,
        },
      ];

      for (const c of cases) {
        const start = performance.now();
        const out = sanitizePublicIdentifier(c.input);
        const elapsedMs = performance.now() - start;
        assert.ok(elapsedMs < 500, `${c.label} took too long: ${elapsedMs.toFixed(1)}ms`);
        assert.equal(out, c.expected);
      }
    }

    const interleaved = "#(#)".repeat(25_000);
    const interleavedStart = performance.now();
    const interleavedOut = sanitizePublicIdentifier(interleaved);
    const interleavedElapsedMs = performance.now() - interleavedStart;
    assert.ok(
      interleavedElapsedMs < 500,
      `#(#)*25k took too long: ${interleavedElapsedMs.toFixed(1)}ms`,
    );
    assert.equal(interleavedOut, interleaved);

    // Unsafe fragments must still be stripped (ASCII, %, ASCII ws, Unicode ws, nested paren)
    assert.equal(sanitizePublicIdentifier("#a=SECRET"), "");
    assert.equal(sanitizePublicIdentifier("pkg#a=SECRET"), "pkg");
    assert.equal(sanitizePublicIdentifier("pkg#a%20SECRET"), "pkg");
    assert.equal(sanitizePublicIdentifier("pkg#a\u00a0SECRET"), "pkg");
    assert.equal(sanitizePublicIdentifier("pkg(#a=SECRET)ok"), "pkg(");
    assert.equal(sanitizePublicIdentifier("pkg#safe(#a=SECRET)"), "pkg");
    assert.equal(
      sanitizePublicIdentifier("root > pkg@custom:./path?token=SECRET"),
      "root > pkg@custom:./path?<redacted>",
    );
    assert.equal(sanitizePublicIdentifier("a > b:c"), "a > b:c");
  });

  it("P2-02: enforces unified MAX_SANITIZE_NESTING across npm: and ( and respects MAX_DEPTH in LD018", () => {
    const atLimit = `${"npm:".repeat(16)}a(pkg@https://example.org/?t=SECRET)`;
    const atLimitOut = sanitizePublicIdentifier(atLimit);
    assert.equal(atLimitOut, `${"npm:".repeat(16)}a<redacted>`);
    assert.equal(atLimitOut.endsWith("<redacted>"), true);
    assert.equal(atLimitOut.includes("SECRET"), false);

    const exactBudget = `${"npm:".repeat(15)}a(pkg@https://example.org/?t=SECRET)`;
    const exactBudgetOut = sanitizePublicIdentifier(exactBudget);
    assert.equal(exactBudgetOut, `${"npm:".repeat(15)}a(pkg@https://example.org/?t=<redacted>)`);
    assert.equal(exactBudgetOut.includes("SECRET"), false);

    const nestedOverflow = `${"npm:".repeat(15)}a((pkg@https://example.org/?t=SECRET))`;
    const nestedOverflowOut = sanitizePublicIdentifier(nestedOverflow);
    assert.equal(nestedOverflowOut, `${"npm:".repeat(15)}a(<redacted>`);
    assert.equal(nestedOverflowOut.includes("SECRET"), false);

    // Exact MAX_DEPTH (64) valid override tree (64 object levels, depth 0..63 + string leaf) succeeds with redaction
    let depth64: CanonicalTreeValue = "https://example.org/leaf.tgz?token=SECRET";
    for (let i = 0; i < 64; i += 1) {
      depth64 = { [`level${i}`]: depth64 };
    }
    const findings64 = evaluateAllRules(
      makeChangeSet([makeLock({ overridesHead: evidencePresent({ root: depth64 }) })]),
    );
    assert.equal(findings64.length, 1);
    assert.equal(JSON.stringify(findings64).includes("SECRET"), false);
    assert.equal(JSON.stringify(findings64).includes("token=<redacted>"), true);

    // Depth 65 override tree (65 object levels, level0 at depth 64) fails closed cleanly without RangeError or secret leaks
    let depth65: CanonicalTreeValue = "https://example.org/leaf.tgz?token=SECRET";
    for (let i = 0; i < 65; i += 1) {
      depth65 = { [`level${i}`]: depth65 };
    }
    const findings65 = evaluateAllRules(
      makeChangeSet([makeLock({ overridesHead: evidencePresent({ root: depth65 }) })]),
    );
    assert.equal(findings65.length, 0);
    assert.equal(JSON.stringify(findings65).includes("SECRET"), false);
  });
});

describe("M5b Round 2 audit regressions (P2-R2-02, P2-R2-03)", () => {
  it("P2-R2-02: strictly bounds findPackageAtIndex so (npm:a)xN runs in linear time without RangeError", () => {
    for (const n of [1_000, 4_000, 20_000]) {
      const input = "(npm:a)".repeat(n);
      const start = performance.now();
      const out = sanitizePublicIdentifier(input);
      const elapsedMs = performance.now() - start;
      assert.ok(elapsedMs < 500, `(npm:a)*${n} took too long: ${elapsedMs.toFixed(1)}ms`);
      assert.equal(out, input);
    }

    // Scoped and adversarial package prefix checks stay bounded and accurate
    assert.equal(
      sanitizePublicIdentifier("(@scope/pkg@https://example.org/?t=SECRET)"),
      "(@scope/pkg@https://example.org/?t=<redacted>)",
    );
    assert.equal(
      sanitizePublicIdentifier("(@scope@bad/pkg@https://example.org/?t=SECRET)"),
      "(@scope@bad/pkg@https://example.org/?t=<redacted>)",
    );
  });

  it("P2-R2-03: enforces combined nesting budget inside sanitizeNpmSpecRemainder without recursion", () => {
    const bareAtLimit = `${"npm:".repeat(16)}a(peer@1)`;
    assert.equal(sanitizePublicIdentifier(bareAtLimit), `${"npm:".repeat(16)}a<redacted>`);

    const pkgAtLimit = `pkg@${"npm:".repeat(16)}a(peer@1)`;
    const pkgAtLimitOut = sanitizePublicIdentifier(pkgAtLimit);
    assert.equal(pkgAtLimitOut, `pkg@${"npm:".repeat(16)}a<redacted>`);

    const pkgExactBudget = `pkg@${"npm:".repeat(15)}a(peer@https://example.org/?t=SECRET)`;
    const pkgExactBudgetOut = sanitizePublicIdentifier(pkgExactBudget);
    assert.equal(
      pkgExactBudgetOut,
      `pkg@${"npm:".repeat(15)}a(peer@https://example.org/?t=<redacted>)`,
    );
    assert.equal(pkgExactBudgetOut.includes("SECRET"), false);

    const pkgNestedOverflow = `pkg@${"npm:".repeat(15)}a((peer@https://example.org/?t=SECRET))`;
    const pkgNestedOverflowOut = sanitizePublicIdentifier(pkgNestedOverflow);
    assert.equal(pkgNestedOverflowOut, `pkg@${"npm:".repeat(15)}a(<redacted>`);
    assert.equal(pkgNestedOverflowOut.includes("SECRET"), false);

    // Additional plain remainder redaction checks after npm: prefix peeling
    assert.equal(
      sanitizePublicIdentifier(`pkg@${"npm:".repeat(16)}a?tok=SECRET`),
      `pkg@${"npm:".repeat(16)}a?<redacted>`,
    );
    assert.equal(
      sanitizePublicIdentifier(`pkg@${"npm:".repeat(16)}a#tok=SECRET`),
      `pkg@${"npm:".repeat(16)}a`,
    );
    assert.equal(
      sanitizePublicIdentifier(`pkg@${"npm:".repeat(14)}a(peer@npm:b(x@https://example.org/?t=SECRET))`),
      `pkg@${"npm:".repeat(14)}a(peer@npm:b<redacted>`,
    );
    assert.equal(
      sanitizePublicIdentifier(`pkg@${"npm:".repeat(15)}a(peer@npm:b)`),
      `pkg@${"npm:".repeat(15)}a(peer@<redacted>)`,
    );
  });

  it("P1-R3-01: tracks balanced parentheses for nested URL query and ?/# boundaries", () => {
    const balanced =
      "x@1.0.0(peer@https://example.org/a.tgz?token=foo(bar)SECRET_TAIL)";
    const balancedOut = sanitizePublicIdentifier(balanced);
    assert.equal(balancedOut.includes("SECRET_TAIL"), false);
    assert.equal(
      balancedOut,
      "x@1.0.0(peer@https://example.org/a.tgz?token=<redacted>)",
    );

    const unbalanced =
      "x@1.0.0(peer@https://example.org/a.tgz?token=foo(SECRET_TAIL";
    const unbalancedOut = sanitizePublicIdentifier(unbalanced);
    assert.equal(unbalancedOut.includes("SECRET_TAIL"), false);
    assert.equal(
      unbalancedOut,
      "x@1.0.0(peer@https://example.org/a.tgz?token=<redacted>",
    );

    const plainQuery = "a(b?tok=foo(bar)SECRET_TAIL)";
    const plainQueryOut = sanitizePublicIdentifier(plainQuery);
    assert.equal(plainQueryOut.includes("SECRET_TAIL"), false);
    assert.equal(plainQueryOut, "a(b?<redacted>)");
  });

  it("P2-R3-01: preserves nesting budget across sibling groups and scales linearly on nested hashes", () => {
    const prefix = `pkg@npm:a(b@${"npm:".repeat(13)}c`;
    const directOverflow = sanitizePublicIdentifier(`${prefix}(e(f)))`);
    const siblingOverflow = sanitizePublicIdentifier(`${prefix}(d)(e(f)))`);
    assert.equal(directOverflow.includes("(f)"), false);
    assert.equal(siblingOverflow.includes("(f)"), false);
    assert.equal(directOverflow, `${prefix}(e<redacted>`);
    assert.equal(siblingOverflow, `${prefix}(d)(e<redacted>`);

    const plainOverflow = sanitizePublicIdentifier(`a(b@${"npm:".repeat(14)}c(d)(e(f)))`);
    assert.equal(plainOverflow.includes("(f)"), false);
    assert.equal(plainOverflow, `a(b@${"npm:".repeat(14)}c(d)(e<redacted>`);

    const hashInput = `(${"#(a)".repeat(20_000)})`;
    const t0 = performance.now();
    const hashOut = sanitizePublicIdentifier(hashInput);
    const elapsedMs = performance.now() - t0;
    assert.ok(elapsedMs < 500, `Expected linear nested-hash sanitize, got ${elapsedMs.toFixed(1)}ms`);
    assert.equal(hashOut, hashInput);
  });

  it("P3-R3-02: preserves semver > / >= operators while splitting override chains", () => {
    assert.equal(sanitizePublicIdentifier("npm:alias@>=1.2.3"), "npm:alias@>=1.2.3");
    assert.equal(sanitizePublicIdentifier("npm:alias@>1.2.3"), "npm:alias@>1.2.3");
    assert.equal(
      sanitizePublicIdentifier("npm:alias@>=1.0.0 <2.0.0"),
      "npm:alias@>=1.0.0 <2.0.0",
    );
    assert.equal(
      sanitizePublicIdentifier("parent>https://example.org/a.tgz?token=SECRET"),
      "parent > https://example.org/a.tgz?token=<redacted>",
    );
    assert.equal(
      sanitizePublicIdentifier("foo > bar@https://example.org/a?token=SECRET"),
      "foo > bar@https://example.org/a?token=<redacted>",
    );
  });
});

describe("M5b Round 4 audit regressions (P1-R4-01, P1-R4-02, P1-R4-03, P3-R4-01)", () => {
  it("P1-R4-01: does not split query values at literal '>'", () => {
    const direct = sanitizePublicIdentifier("https://example.org/a?token=foo>MARK");
    assert.equal(direct, "https://example.org/a?token=<redacted>");
    assert.equal(direct.includes("MARK"), false);

    const spaced = sanitizePublicIdentifier("https://example.org/a?token=foo > MARK");
    assert.equal(spaced, "<invalid-url>");
    assert.equal(spaced.includes("MARK"), false);

    const leadingWs = sanitizePublicIdentifier(" https://example.org/a?token=foo>MARK");
    assert.equal(leadingWs.includes("MARK"), false);

    const chained = sanitizePublicIdentifier("parent>https://example.org/a?token=foo>MARK");
    assert.equal(chained, "parent > https://example.org/a?token=<redacted>");
    assert.equal(chained.includes("MARK"), false);

    const validChain = sanitizePublicIdentifier("foo > bar@https://example.org/a?token=SECRET");
    assert.equal(validChain, "foo > bar@https://example.org/a?token=<redacted>");
  });

  it("P1-R4-02: fails closed on unmatched parentheses and non-sibling text after ')'", () => {
    const extraClose = sanitizePublicIdentifier(
      "x@1(peer@https://example.org/a?token=foo)MARK)",
    );
    assert.equal(extraClose.includes("MARK"), false);
    assert.equal(extraClose, "x@1(peer@https://example.org/a?token=<redacted>");

    const balancedNonSibling = sanitizePublicIdentifier(
      "x@1(peer@https://example.org/a?token=foo)MARK(z)",
    );
    assert.equal(balancedNonSibling.includes("MARK"), false);
    assert.equal(balancedNonSibling, "x@1(peer@https://example.org/a?token=<redacted>");

    const strayLeading = sanitizePublicIdentifier(")MARK(z)");
    assert.equal(strayLeading, ")MARK(z)");

    const strayWithUrl = sanitizePublicIdentifier(
      "x@1(peer@https://example.org/a?token=foo))MARK(z)",
    );
    assert.equal(strayWithUrl.includes("MARK"), false);
    assert.equal(strayWithUrl, "x@1(peer@https://example.org/a?token=<redacted>");

    const validSibling = sanitizePublicIdentifier(
      "x@1(a@https://example.org/a?token=SECRET)(b@1.0.0)",
    );
    assert.equal(validSibling, "x@1(a@https://example.org/a?token=<redacted>)(b@1.0.0)");
  });

  it("P1-R4-03: strips userinfo@ only before ?/# delimiters in non-npm schemes", () => {
    const queryAt = sanitizePublicIdentifier("file:pkg?email=u@MARK");
    assert.equal(queryAt, "file:pkg?<redacted>");
    assert.equal(queryAt.includes("MARK"), false);

    const bothAt = sanitizePublicIdentifier("file:user:SECRET@pkg?email=u@MARK");
    assert.equal(bothAt, "file:pkg?<redacted>");
    assert.equal(bothAt.includes("SECRET"), false);
    assert.equal(bothAt.includes("MARK"), false);

    const nestedQueryAt = sanitizePublicIdentifier("x@1(peer@file:pkg?email=u@MARK)");
    assert.equal(nestedQueryAt, "x@1(peer@file:pkg?<redacted>)");
    assert.equal(nestedQueryAt.includes("MARK"), false);

    const shorthand = sanitizePublicIdentifier("github:example/native-addon#0123456789abcdef");
    assert.equal(shorthand, "github:example/native-addon#0123456789abcdef");
  });

  it("P3-R4-01: preserves compound semver comparator ranges containing '>'", () => {
    assert.equal(
      sanitizePublicIdentifier("npm:alias@<2.0.0 >1.2.3"),
      "npm:alias@<2.0.0 >1.2.3",
    );
    assert.equal(sanitizePublicIdentifier("pkg@<2.0.0 >1.2.3"), "pkg@<2.0.0 >1.2.3");
    assert.equal(sanitizePublicIdentifier("pkg@<2.0.0 >v1.2.3"), "pkg@<2.0.0 >v1.2.3");
    assert.equal(
      sanitizePublicIdentifier("parent > 123@https://example.org/a?token=SECRET"),
      "parent > 123@https://example.org/a?token=<redacted>",
    );
    assert.equal(
      sanitizePublicIdentifier("parent > 123@file:pkg?email=u@MARK"),
      "parent > 123@file:pkg?<redacted>",
    );
    assert.equal(
      sanitizePublicIdentifier("foo > bar@https://example.org/a?token=SECRET"),
      "foo > bar@https://example.org/a?token=<redacted>",
    );

    const compPrefix = `a ${">1".repeat(20_000)}`;
    const manyTokens = `${compPrefix}>b@https://example.org/a?token=SECRET`;
    const t0 = performance.now();
    const out = sanitizePublicIdentifier(manyTokens);
    const elapsedMs = performance.now() - t0;
    assert.ok(elapsedMs < 500, `Expected linear comparator check, got ${elapsedMs.toFixed(1)}ms`);
    assert.equal(out.includes("SECRET"), false);
    assert.equal(out, `${compPrefix} > b@https://example.org/a?token=<redacted>`);
  });
});

describe("M5b Round 5 audit regressions (P1-R5-01, P1-R5-02, P1-R5-03)", () => {
  it("P1-R5-01: prevents chain splitting on unbalanced parens or after scheme/query/fragment", () => {
    const unbalanced = sanitizePublicIdentifier(
      "x@1(peer@https://example.org/a?token=foo)>MARK)",
    );
    assert.equal(unbalanced.includes("MARK"), false);
    assert.equal(unbalanced, "x@1(peer@https://example.org/a?token=<redacted>");

    const nestedAfterQuery = sanitizePublicIdentifier(
      "x@1(peer@https://example.org/a?token=foo)>MARK(z)",
    );
    assert.equal(nestedAfterQuery.includes("MARK"), false);
    assert.equal(nestedAfterQuery, "x@1(peer@https://example.org/a?token=<redacted>");

    const fileAfterQuery = sanitizePublicIdentifier(
      "x@1(peer@file:pkg?token=foo)>MARK(z)",
    );
    assert.equal(fileAfterQuery.includes("MARK"), false);
    assert.equal(fileAfterQuery, "x@1(peer@file:pkg?<redacted>");

    const fileUserinfoGt = sanitizePublicIdentifier(
      "x@1(peer@file:user:SECRET)>MARK(a@pkg)",
    );
    assert.equal(fileUserinfoGt.includes("SECRET"), false);
    assert.equal(fileUserinfoGt.includes("MARK"), false);

    const chainedUnbalanced = sanitizePublicIdentifier(
      "parent > x@1(peer@https://example.org/a?token=foo)>MARK)",
    );
    assert.equal(chainedUnbalanced.includes("MARK"), false);

    const validChain = sanitizePublicIdentifier(
      "parent > foo@1.0.0(peer@2.0.0) > bar@https://example.org/a?token=SECRET",
    );
    assert.equal(
      validChain,
      "parent > foo@1.0.0(peer@2.0.0) > bar@https://example.org/a?token=<redacted>",
    );
  });

  it("P1-R5-02: fails closed across nested closing parens with trailing non-sibling text", () => {
    const c1 = sanitizePublicIdentifier(
      "x@1(a@1(peer@https://example.org/a?token=foo))MARK(z)",
    );
    assert.equal(c1.includes("MARK"), false);
    assert.equal(c1, "x@1(a@1(peer@https://example.org/a?token=<redacted>");

    const c2 = sanitizePublicIdentifier(
      "x@1(a@1(peer@https://example.org/a?token=foo)(b@1))MARK(z)",
    );
    assert.equal(c2.includes("MARK"), false);
    assert.equal(c2, "x@1(a@1(peer@https://example.org/a?token=<redacted>");

    const c3 = sanitizePublicIdentifier(
      "x@1(a@1(peer@https://example.org/a?token=foo)(b@1)MARK)",
    );
    assert.equal(c3.includes("MARK"), false);
    assert.equal(c3, "x@1(a@1(peer@https://example.org/a?token=<redacted>");

    const c4 = sanitizePublicIdentifier(
      "x@1(a@1(peer@https://example.org/a?token=foo)(b@1(c@1)MARK))",
    );
    assert.equal(c4.includes("MARK"), false);
    assert.equal(c4, "x@1(a@1(peer@https://example.org/a?token=<redacted>");

    const validNestedSibling = sanitizePublicIdentifier(
      "x@1(a@1(peer@https://example.org/a?token=SECRET)(b@1.0.0))(c@2.0.0)",
    );
    assert.equal(
      validNestedSibling,
      "x@1(a@1(peer@https://example.org/a?token=<redacted>)(b@1.0.0))(c@2.0.0)",
    );

    const validPair = sanitizePublicIdentifier(
      "x@1(a@https://example.org/a?token=SECRET)(b@https://example.org/b?token=SECRET2)",
    );
    assert.equal(
      validPair,
      "x@1(a@https://example.org/a?token=<redacted>)(b@https://example.org/b?token=<redacted>)",
    );
  });

  it("P1-R5-03: strips non-npm userinfo after leading whitespace and delimiter boundaries", () => {
    assert.equal(
      sanitizePublicIdentifier(" file:user:SECRET@pkg?email=u@MARK"),
      " file:pkg?<redacted>",
    );
    assert.equal(
      sanitizePublicIdentifier("\tfile:user:SECRET@pkg?email=u@MARK"),
      "\tfile:pkg?<redacted>",
    );
    assert.equal(
      sanitizePublicIdentifier("\u00a0file:user:SECRET@pkg?email=u@MARK"),
      "\u00a0file:pkg?<redacted>",
    );
    assert.equal(sanitizePublicIdentifier(" file:user:SECRET@pkg"), " file:pkg");
    assert.equal(
      sanitizePublicIdentifier("foo file:user:SECRET@pkg?email=u@MARK"),
      "foo file:pkg?<redacted>",
    );
    assert.equal(sanitizePublicIdentifier("foo,file:user:SECRET@pkg"), "foo,file:pkg");
    assert.equal(sanitizePublicIdentifier("foo=file:user:SECRET@pkg"), "foo=file:pkg");
    assert.equal(
      sanitizePublicIdentifier("file:./a/b file:user:SECRET@pkg"),
      "file:./a/b file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./vendor/@scope/pkg"),
      "file:./vendor/@scope/pkg",
    );
    assert.equal(sanitizePublicIdentifier("file:./my dir/pkg"), "file:./my dir/pkg");
  });
});

describe("M5b Round 6 audit regressions (P1-R6-01, P1-R6-02, P3-R6-01)", () => {
  it("P1-R6-01: strips userinfo from embedded non-URL schemes after path delimiters", () => {
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:user:SECRET@pkg"),
      "file:./a/b,file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b=file:user:SECRET@pkg"),
      "file:./a/b=file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("github:org/repo,file:user:SECRET@pkg"),
      "github:org/repo,file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,github:user:SECRET@org/repo"),
      "file:./a/b,github:org/repo",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b=github:TOKEN@org/repo"),
      "file:./a/b=github:org/repo",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b;file:user:SECRET@pkg"),
      "file:./a/b;file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,u_1:SECRET@host/pkg"),
      "file:./a/b,host/pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:user:SECRET(x)@pkg"),
      "file:./a/b,file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b\\file:user:SECRET@pkg"),
      "file:./a/b\\file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:@scope/pkg"),
      "file:./a/b,file:@scope/pkg",
    );
  });

  it("P1-R6-02: redacts userinfo across multiple nested sibling groups in linear time", () => {
    const s1 = sanitizePublicIdentifier(
      "file:./a/b(peer1@file:user1:SECRET1@pkg1)(peer2@custom:user2:SECRET2@pkg2)",
    );
    assert.equal(s1, "file:./a/b(peer1@file:pkg1)(peer2@custom:pkg2)");
    assert.equal(s1.includes("SECRET1"), false);
    assert.equal(s1.includes("SECRET2"), false);

    const s2 = sanitizePublicIdentifier(
      "file:./a/b(peer1@file:user1:SECRET1@host1/sub1)(peer2@custom:user2:SECRET2@host2/sub2)",
    );
    assert.equal(s2, "file:./a/b(peer1@file:host1/sub1)(peer2@custom:host2/sub2)");

    const s3 = sanitizePublicIdentifier(
      "file:./a/b(peer1@file:TOKEN1@pkg1)(peer2@custom:TOKEN2@pkg2)",
    );
    assert.equal(s3, "file:./a/b(peer1@file:pkg1)(peer2@pkg2)");
    assert.equal(s3.includes("TOKEN1"), false);
    assert.equal(s3.includes("TOKEN2"), false);

    const s4 = sanitizePublicIdentifier(
      "x@1(p@file:./a/b(peer1@file:user1:SECRET1@pkg1)(peer2@custom:user2:SECRET2@pkg2))",
    );
    assert.equal(s4, "x@1(p@file:./a/b(peer1@file:pkg1)(peer2@custom:pkg2))");

    const s5 = sanitizePublicIdentifier(
      "file:./a/b(peer1@file:user1:SECRET1)MARK(peer2@pkg2)",
    );
    assert.equal(s5.includes("SECRET1"), false);
    assert.equal(s5.includes("MARK"), false);

    const longColons = `file:./a/${"aa:".repeat(20_000)}/@x`;
    const t0 = performance.now();
    const outColons = sanitizePublicIdentifier(longColons);
    const colonsMs = performance.now() - t0;
    assert.ok(colonsMs < 500, `Expected linear base scan (colons), got ${colonsMs.toFixed(1)}ms`);
    assert.equal(outColons, longColons);

    const manySiblings = `file:./a/${"(p@file:u:S@x)".repeat(5_000)}`;
    const t1 = performance.now();
    const outSiblings = sanitizePublicIdentifier(manySiblings);
    const siblingsMs = performance.now() - t1;
    assert.ok(
      siblingsMs < 500,
      `Expected linear base scan (siblings), got ${siblingsMs.toFixed(1)}ms`,
    );
    assert.equal(outSiblings.includes(":S@"), false);
  });

  it("P3-R6-01: preserves legitimate local paths containing whitespace and @scope", () => {
    assert.equal(sanitizePublicIdentifier("file:./my @scope/pkg"), "file:./my @scope/pkg");
    assert.equal(sanitizePublicIdentifier("file:@scope/pkg"), "file:@scope/pkg");
    assert.equal(
      sanitizePublicIdentifier("file:./my @scope/pkg,file:user:SECRET@x"),
      "file:./my @scope/pkg,file:x",
    );
    assert.equal(sanitizePublicIdentifier("file:./my @scope/a:b"), "file:./my @scope/a:b");
  });
});

describe("M5b Round 7 audit regressions (P1-R7-01, P2-R7-01, P3-R7-01)", () => {
  it("P1-R7-01: strips embedded userinfo containing punctuation and ambiguous delimiters", () => {
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:user:SECRET=@pkg"),
      "file:./a/b,file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:user:SECRET,@pkg"),
      "file:./a/b,file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:user:SECRET;@pkg"),
      "file:./a/b,file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:user:SECRET>@pkg"),
      "file:./a/b,file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:user:SECRET @pkg"),
      "file:./a/b,file:pkg",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,u_1:SECRET=@host/pkg"),
      "file:./a/b,host/pkg",
    );
    const sibGt = sanitizePublicIdentifier("file:./a/b(p@file:user:SECRET)>MARK(q@pkg)");
    assert.equal(sibGt.includes("SECRET"), false);
    assert.equal(sibGt.includes("MARK"), false);
    assert.equal(sibGt, "file:./a/b(p@file:pkg)");
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:user:SECRET@pkg(q@file:user2:SECRET2@x)"),
      "file:./a/b,file:pkg(q@file:x)",
    );
  });

  it("P2-R7-01: preserves nested dependency groups without consuming inner '@' in linear time", () => {
    assert.equal(
      sanitizePublicIdentifier("file:./a(p@file:pkg(q@1))"),
      "file:./a(p@file:pkg(q@1))",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a(p@file:other(q@1))"),
      "file:./a(p@file:other(q@1))",
    );
    assert.equal(
      sanitizePublicIdentifier("file:./a(p@file:pkg(q@file:user:SECRET@x))"),
      "file:./a(p@file:pkg(q@file:x))",
    );

    const deepEmptyAt = `file:./a/b(${"file:x(".repeat(5_000)}${")".repeat(5_000)}@)`;
    const t0 = performance.now();
    sanitizePublicIdentifier(deepEmptyAt);
    const ms0 = performance.now() - t0;
    assert.ok(ms0 < 500, `Expected linear deep-paren scan (empty @), got ${ms0.toFixed(1)}ms`);

    const deepSecret = `file:./a/b(${"file:x(".repeat(5_000)}u:S@y${")".repeat(5_000)})`;
    const t1 = performance.now();
    const out1 = sanitizePublicIdentifier(deepSecret);
    const ms1 = performance.now() - t1;
    assert.ok(ms1 < 500, `Expected linear deep-paren scan (secret), got ${ms1.toFixed(1)}ms`);
    assert.equal(out1.includes(":S@"), false);
  });

  it("P3-R7-01: preserves first-segment spaced @scope paths while stripping credentialed userinfo", () => {
    assert.equal(sanitizePublicIdentifier("file:my @scope/pkg"), "file:my @scope/pkg");
    assert.equal(
      sanitizePublicIdentifier("file:my @scope/pkg,file:user:SECRET@x"),
      "file:my @scope/pkg,file:x",
    );
    const credSpace = sanitizePublicIdentifier("file:user:SECRET @host/pkg");
    assert.equal(credSpace.includes("SECRET"), false);
    assert.equal(credSpace, "file:host/pkg");
    assert.equal(
      sanitizePublicIdentifier("file:./a/b,file:my @scope/pkg"),
      "file:./a/b,file:my @scope/pkg",
    );
  });
});

describe("evaluateAllRules determinism", () => {
  it("produces identical frozen output regardless of lock and policy ordering", () => {
    const lockA = makeLock({
      file: "z/package-lock.json",
      added: [
        makePkg("node_modules/z-alias", {
          derivedName: evidencePresent("z-alias"),
          explicitName: evidencePresent("real-z"),
        }),
        makePkg("node_modules/z-script", { hasInstallScript: evidencePresent(true) }),
      ],
    });
    const lockB = makeLock({
      file: "a/pnpm-lock.yaml",
      format: "pnpm-v9",
      added: [
        makePkg("bin@1.0.0", { sourceKind: evidencePresent("binary") }),
        makePkg("bad@1.0.0", {
          sourceKind: evidencePresent("directory"),
          localPath: evidencePresent({ kind: "unsafe_escape", reason: "unc_path" }),
        }),
      ],
    });
    const polA: PolicyDelta = {
      file: "z/.npmrc",
      format: "npmrc",
      changeKind: "diff",
      base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
      head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
      diagnostics: [],
    };
    const polB: PolicyDelta = {
      file: "a/pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "diff",
      base: emptyPnpmWs(),
      head: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(true) },
      diagnostics: [],
    };

    const r1 = evaluateAllRules(makeChangeSet([lockA, lockB], [polA, polB]));
    const r2 = evaluateAllRules(makeChangeSet([lockB, lockA], [polB, polA]));
    assert.equal(Object.isFrozen(r1), true);
    assert.equal(Object.isFrozen(r2), true);
    assertSortedFindings(r1);
    assert.deepEqual(r1, r2);
    assert.deepEqual(
      r1.map((f) => [f.severity, f.file, f.ruleId]),
      [
        ["critical", "a/pnpm-lock.yaml", "LD013"],
        ["critical", "a/pnpm-workspace.yaml", "LD006"],
        ["high", "a/pnpm-lock.yaml", "LD032"],
        ["high", "z/.npmrc", "LD007"],
        ["medium", "z/package-lock.json", "LD002"],
        ["info", "z/package-lock.json", "LD041"],
      ],
    );
  });
});
