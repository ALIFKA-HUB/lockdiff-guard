import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeNpmPair } from "../../src/adapters/npm.js";
import { normalizePnpmPair } from "../../src/adapters/pnpm.js";
import { buildChangeSet, diffLockDelta } from "../../src/core/diff.js";
import { normalizePolicyPair } from "../../src/adapters/policy.js";
import {
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type CandidateFinding,
  type CanonicalTreeValue,
  type ChangeSet,
  type LockChangeSet,
  type NormalizedPackageEntry,
  type PackageJsonPolicySnapshot,
  type PatchedDependencyEntry,
  type PnpmWorkspacePolicySnapshot,
  type PolicyDelta,
} from "../../src/core/model.js";
import {
  evaluateLd017,
  evaluateLd018,
  evaluateOverrideRules,
  LD017_RULE,
  LD018_RULE,
  OVERRIDE_RULES,
} from "../../src/rules/overrides.js";

const SECRET_SENTINEL = "SUPER_SECRET_TOKEN_XYZ_987";

function makePkg(
  locator: string,
  overrides: Partial<NormalizedPackageEntry> = {},
): NormalizedPackageEntry {
  return {
    locator,
    effectiveName: evidencePresent("pkg"),
    explicitName: evidenceAbsent(),
    derivedName: evidencePresent("pkg"),
    version: evidencePresent("1.0.0"),
    sourceKind: evidencePresent("registry"),
    resolvedUrl: evidenceAbsent(),
    localPath: evidenceAbsent(),
    integrity: evidenceAbsent(),
    hasInstallScript: evidenceAbsent(),
    prepare: evidenceUnsupported("n/a"),
    bin: evidenceAbsent(),
    hasBin: evidenceUnsupported("n/a"),
    inBundle: evidenceAbsent(),
    patched: evidenceAbsent(),
    isLink: evidenceAbsent(),
    gitHosted: evidencePresent(false),
    ...overrides,
  };
}

function makeLock(overrides: Partial<LockChangeSet> = {}): LockChangeSet {
  return {
    file: "package-lock.json",
    format: "npm-v3",
    changeKind: "diff",
    modified: [],
    added: [],
    removed: [],
    ambiguousGroups: [],
    pnpmPatchedAdded: [],
    overridesBase: evidenceAbsent(),
    overridesHead: evidenceAbsent(),
    patchedDependenciesBase: evidenceAbsent(),
    patchedDependenciesHead: evidenceAbsent(),
    diagnostics: [],
    ...overrides,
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

function assertNoSentinelInPublicFields(
  findings: readonly CandidateFinding[],
  sentinel: string,
): void {
  for (const f of findings) {
    assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
    for (const val of [f.subject, f.entryKey, f.before, f.after, f.message, f.action]) {
      if (val !== null) {
        assert.equal(val.includes(sentinel), false, `sentinel leaked in finding ${f.ruleId}: ${val}`);
      }
    }
  }
}

function assertNoAllowHostOrSecret(findings: readonly CandidateFinding[]): void {
  for (const f of findings) {
    assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
    const serialized = JSON.stringify(f);
    assert.equal(serialized.includes(SECRET_SENTINEL), false);
  }
}

describe("rules/overrides exports & metadata", () => {
  it("exports exactly 2 frozen rule definitions (LD017, LD018)", () => {
    assert.equal(OVERRIDE_RULES.length, 2);
    assert.equal(Object.isFrozen(OVERRIDE_RULES), true);
    assert.equal(Object.isFrozen(LD017_RULE), true);
    assert.equal(Object.isFrozen(LD018_RULE), true);
    assert.deepEqual(
      OVERRIDE_RULES.map((r) => [r.id, r.severity]),
      [
        ["LD017", "medium"],
        ["LD018", "high"],
      ],
    );
  });
});

describe("LD017 (inBundle / patched / pnpmPatchedAdded)", () => {
  it("detects newly added npm inBundle: true and patched: true", () => {
    const cs = makeChangeSet([
      makeLock({
        added: [
          makePkg("node_modules/bundled", {
            effectiveName: evidencePresent("bundled"),
            inBundle: evidencePresent(true),
          }),
          makePkg("node_modules/patched-pkg", {
            effectiveName: evidencePresent("patched-pkg"),
            patched: evidencePresent(true),
          }),
          makePkg("node_modules/normal", {
            effectiveName: evidencePresent("normal"),
            inBundle: evidencePresent(false),
            patched: evidencePresent(false),
          }),
        ],
      }),
    ]);

    const findings = evaluateLd017(cs);
    assertNoAllowHostOrSecret(findings);
    assert.equal(findings.length, 2);
    assert.deepEqual(
      findings.map((f) => [f.ruleId, f.severity, f.changeKey, f.before, f.after]),
      [
        ["LD017", "medium", "pkg:node_modules/bundled:bundle", null, "inBundle: true"],
        ["LD017", "medium", "pkg:node_modules/patched-pkg:patched", null, "patched: true"],
      ],
    );
  });

  it("detects modified absent/false -> true for inBundle and patched, ignoring true -> true and true -> false", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/a", { inBundle: evidenceAbsent() }),
            head: makePkg("node_modules/a", { inBundle: evidencePresent(true) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/b", { inBundle: evidencePresent(false) }),
            head: makePkg("node_modules/b", { inBundle: evidencePresent(true) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/c", { patched: evidencePresent(false) }),
            head: makePkg("node_modules/c", { patched: evidencePresent(true) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/d", {
              inBundle: evidencePresent(true),
              patched: evidencePresent(true),
            }),
            head: makePkg("node_modules/d", {
              inBundle: evidencePresent(true),
              patched: evidencePresent(false),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/e", {
              inBundle: evidenceUnknown(SECRET_SENTINEL),
              patched: evidenceAbsent(),
            }),
            head: makePkg("node_modules/e", {
              inBundle: evidencePresent(true),
              patched: evidenceUnknown(SECRET_SENTINEL),
            }),
          },
        ],
      }),
    ]);

    const findings = evaluateLd017(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.entryKey, f.changeKey, f.before, f.after]),
      [
        ["node_modules/a", "pkg:node_modules/a:bundle", "absent", "inBundle: true"],
        ["node_modules/b", "pkg:node_modules/b:bundle", "inBundle: false", "inBundle: true"],
        ["node_modules/c", "pkg:node_modules/c:patched", "patched: false", "patched: true"],
      ],
    );
  });

  it("handles ambiguousGroups multiset counts for inBundle and patched", () => {
    const cs = makeChangeSet([
      makeLock({
        ambiguousGroups: [
          {
            effectiveName: "dup",
            tupleConserved: false,
            removed: [
              makePkg("node_modules/x/dup", { inBundle: evidencePresent(true), patched: evidencePresent(false) }),
            ],
            added: [
              makePkg("node_modules/y/dup", { inBundle: evidencePresent(true), patched: evidencePresent(true) }),
              makePkg("node_modules/z/dup", { inBundle: evidencePresent(true), patched: evidencePresent(false) }),
            ],
          },
          {
            effectiveName: "equal",
            tupleConserved: true,
            removed: [makePkg("node_modules/r/equal", { inBundle: evidencePresent(true) })],
            added: [makePkg("node_modules/a/equal", { inBundle: evidencePresent(true) })],
          },
        ],
      }),
    ]);

    const findings = evaluateLd017(cs);
    assertNoAllowHostOrSecret(findings);
    assert.equal(findings.length, 2);
    assert.deepEqual(
      findings.map((f) => [f.changeKey, f.before, f.after]),
      [
        ["ambig:dup:bundle", "inBundle count: 1", "inBundle count: 2"],
        ["ambig:dup:patched", "patched count: 0", "patched count: 1"],
      ],
    );
  });

  it("aggregates pnpmPatchedAdded per basePackageKey with peer snapshot count", () => {
    const baseYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  'lodash@4.17.21':",
      "    resolution: {integrity: sha512-abc=}",
      "snapshots:",
      "  'lodash@4.17.21(a@1)': {}",
      "  'lodash@4.17.21(b@2)': {}",
      "  'lodash@4.17.21(c@3)': {}",
      "",
    ].join("\n");
    const headYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  'lodash@4.17.21':",
      "    resolution: {integrity: sha512-abc=}",
      "snapshots:",
      "  'lodash@4.17.21(a@1)': {patched: true}",
      "  'lodash@4.17.21(b@2)': {patched: true}",
      "  'lodash@4.17.21(c@3)': {patched: true}",
      "",
    ].join("\n");

    const delta = normalizePnpmPair("pnpm-lock.yaml", baseYaml, headYaml);
    const lock = diffLockDelta(delta);
    const findings = evaluateLd017(makeChangeSet([lock]));

    assertNoAllowHostOrSecret(findings);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.ruleId, "LD017");
    assert.equal(findings[0]!.subject, "lodash@4.17.21");
    assert.equal(findings[0]!.entryKey, "lodash@4.17.21");
    assert.equal(findings[0]!.changeKey, "pnpm-patched:lodash@4.17.21");
    assert.match(findings[0]!.message, /3 peer snapshots/);
    assert.match(findings[0]!.message, /3 newly patched/);
  });

  it("works end-to-end with npm-v3 baseline lockfile containing inBundle and patched", () => {
    const headJson = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app" },
        "node_modules/foo": { version: "1.0.0", inBundle: true, patched: true },
      },
    });
    const lock = diffLockDelta(normalizeNpmPair("package-lock.json", null, headJson));
    const findings = evaluateLd017(makeChangeSet([lock]));
    assert.equal(findings.length, 2);
    assertNoAllowHostOrSecret(findings);
  });
});

describe("LD018 (CRIT-7 overrides & patchedDependencies across all sources)", () => {
  it("detects added and modified overrides across all 4 sources, ignoring key order and pure removals", () => {
    const baseNested: Record<string, CanonicalTreeValue> = {
      foo: { b: "2.0.0", a: "1.0.0" },
      removedPkg: "1.0.0",
    };
    const headReorderedAndChanged: Record<string, CanonicalTreeValue> = {
      foo: { a: "1.0.0", b: "2.0.0" },
      bar: { a: "1.0.0", b: "3.0.0" },
    };

    const cs = makeChangeSet(
      [
        makeLock({
          file: "pnpm-lock.yaml",
          format: "pnpm-v9",
          overridesBase: evidencePresent(baseNested),
          overridesHead: evidencePresent(headReorderedAndChanged),
        }),
      ],
      [
        {
          file: "pnpm-workspace.yaml",
          format: "pnpm-workspace",
          changeKind: "diff",
          base: { ...emptyPnpmWs(), overrides: evidencePresent({ x: "1.0.0" }) },
          head: { ...emptyPnpmWs(), overrides: evidencePresent({ x: "2.0.0" }) },
          diagnostics: [],
        },
        {
          file: "package.json",
          format: "package-json",
          changeKind: "diff",
          base: {
            ...emptyPkgJson(),
            overrides: evidencePresent({ top: { sub: "1.0.0" } }),
            pnpmOverrides: evidencePresent({ p: "1.0.0" }),
          },
          head: {
            ...emptyPkgJson(),
            overrides: evidencePresent({ top: { sub: "2.0.0" } }),
            pnpmOverrides: evidencePresent({
              p: "1.0.0",
              q: `https://registry.example/q.tgz?token=${SECRET_SENTINEL}`,
            }),
          },
          diagnostics: [],
        },
      ],
    );

    const findings = evaluateLd018(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.file, f.changeKey]),
      [
        ["package.json", "overrides:package-json-pnpm-overrides:q"],
        ["package.json", "overrides:package-json-overrides:top"],
        ["pnpm-lock.yaml", "overrides:lock-overrides:bar"],
        ["pnpm-workspace.yaml", "overrides:pnpm-workspace-overrides:x"],
      ],
    );
    const qFinding = findings.find((f) => f.changeKey.endsWith(":q"))!;
    assert.match(qFinding.after ?? "", /token=<redacted>/);
  });

  it("triggers LD018 on baseline files where base overrides/patchedDependencies are absent (CRIT-7)", () => {
    const cs = makeChangeSet(
      [],
      [
        {
          file: "pnpm-workspace.yaml",
          format: "pnpm-workspace",
          changeKind: "baseline",
          base: emptyPnpmWs(),
          head: {
            ...emptyPnpmWs(),
            overrides: evidencePresent({ lodash: "4.17.21" }),
            patchedDependencies: evidencePresent({
              "pkg@1.0.0": {
                key: "pkg@1.0.0",
                path: evidencePresent("patches/pkg.patch"),
                hash: evidencePresent("sha256-abc"),
              },
            }),
          },
          diagnostics: [],
        },
      ],
    );

    const findings = evaluateLd018(cs);
    assert.equal(findings.length, 2);
    assert.deepEqual(
      findings.map((f) => f.changeKey),
      [
        "overrides:pnpm-workspace-overrides:lodash",
        "patched-deps:pnpm-workspace-patched:pkg@1.0.0",
      ],
    );
  });

  it("detects added/modified path and hash across all 3 patchedDependencies sources and ignores removals", () => {
    const mkPatch = (
      key: string,
      path: PatchedDependencyEntry["path"],
      hash: PatchedDependencyEntry["hash"],
    ): PatchedDependencyEntry => ({ key, path, hash });

    const cs = makeChangeSet(
      [
        makeLock({
          file: "pnpm-lock.yaml",
          format: "pnpm-v9",
          patchedDependenciesBase: evidencePresent({
            "a@1": mkPatch("a@1", evidencePresent("patches/a.patch"), evidencePresent("h1")),
            "removed@1": mkPatch("removed@1", evidencePresent("patches/r.patch"), evidencePresent("hr")),
            "same@1": mkPatch("same@1", evidencePresent("patches/s.patch"), evidencePresent("hs")),
          }),
          patchedDependenciesHead: evidencePresent({
            "a@1": mkPatch("a@1", evidencePresent("patches/a.patch"), evidencePresent("h2")),
            "same@1": mkPatch("same@1", evidencePresent("patches/s.patch"), evidencePresent("hs")),
          }),
        }),
      ],
      [
        {
          file: "pnpm-workspace.yaml",
          format: "pnpm-workspace",
          changeKind: "diff",
          base: {
            ...emptyPnpmWs(),
            patchedDependencies: evidencePresent({
              "b@1": mkPatch("b@1", evidencePresent("patches/b1.patch"), evidenceAbsent()),
            }),
          },
          head: {
            ...emptyPnpmWs(),
            patchedDependencies: evidencePresent({
              "b@1": mkPatch("b@1", evidencePresent("patches/b2.patch"), evidenceAbsent()),
            }),
          },
          diagnostics: [],
        },
        {
          file: "package.json",
          format: "package-json",
          changeKind: "diff",
          base: {
            ...emptyPkgJson(),
            pnpmPatchedDependencies: evidencePresent({
              "c@1": mkPatch("c@1", evidencePresent("patches/c.patch"), evidenceAbsent()),
            }),
          },
          head: {
            ...emptyPkgJson(),
            pnpmPatchedDependencies: evidencePresent({
              "c@1": mkPatch("c@1", evidencePresent("patches/c.patch"), evidencePresent("h-new")),
            }),
          },
          diagnostics: [],
        },
      ],
    );

    const findings = evaluateLd018(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.changeKey, f.message]),
      [
        [
          "patched-deps:package-json-pnpm-patched:c@1",
          'Patched dependency entry "c@1" hash changed in package-json-pnpm-patched.',
        ],
        [
          "patched-deps:lock-patched:a@1",
          'Patched dependency entry "a@1" hash changed in lock-patched.',
        ],
        [
          "patched-deps:pnpm-workspace-patched:b@1",
          'Patched dependency entry "b@1" path changed in pnpm-workspace-patched.',
        ],
      ],
    );
  });

  it("skips Evidence.unknown maps and unknown changed fields without leaking reason", () => {
    const cs = makeChangeSet(
      [
        makeLock({
          overridesBase: evidenceUnknown(SECRET_SENTINEL),
          overridesHead: evidencePresent({ a: "1.0.0" }),
          patchedDependenciesBase: evidencePresent({
            "p@1": {
              key: "p@1",
              path: evidenceUnknown(SECRET_SENTINEL),
              hash: evidencePresent("h1"),
            },
          }),
          patchedDependenciesHead: evidencePresent({
            "p@1": {
              key: "p@1",
              path: evidencePresent("patches/p.patch"),
              hash: evidencePresent("h1"),
            },
          }),
        }),
      ],
      [
        {
          file: "pnpm-workspace.yaml",
          format: "pnpm-workspace",
          changeKind: "diff",
          base: { ...emptyPnpmWs(), overrides: evidenceAbsent() },
          head: { ...emptyPnpmWs(), overrides: evidenceUnknown(SECRET_SENTINEL) },
          diagnostics: [],
        },
      ],
    );

    const findings = evaluateLd018(cs);
    assertNoAllowHostOrSecret(findings);
    assert.equal(findings.length, 0);
  });

  it("handles circular/invalid nested tree in overrides gracefully without crashing", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic["self"] = cyclic;

    const cs = makeChangeSet([
      makeLock({
        overridesBase: evidenceAbsent(),
        overridesHead: evidencePresent(
          Object.assign(Object.create(null) as Record<string, CanonicalTreeValue>, {
            bad: cyclic as CanonicalTreeValue,
            good: "1.2.3",
          }),
        ),
      }),
    ]);

    const findings = evaluateLd018(cs);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.subject, "good");
  });

  it("is prototype-safe with __proto__ keys via Object.hasOwn", () => {
    const baseOverrides = Object.create(null) as Record<string, CanonicalTreeValue>;
    const headOverrides = Object.create(null) as Record<string, CanonicalTreeValue>;
    headOverrides["toString"] = "9.9.9";
    headOverrides["__proto__"] = "1.0.0";

    const cs = makeChangeSet([
      makeLock({
        overridesBase: evidencePresent(baseOverrides),
        overridesHead: evidencePresent(headOverrides),
      }),
    ]);

    const findings = evaluateLd018(cs);
    assert.deepEqual(
      findings.map((f) => f.subject),
      ["__proto__", "toString"],
    );
  });

  it("sorts aggregate evaluateOverrideRules deterministically regardless of input order", () => {
    const lockA = makeLock({
      file: "z-lock.json",
      added: [makePkg("node_modules/z", { inBundle: evidencePresent(true) })],
      overridesHead: evidencePresent({ z: "1.0.0" }),
    });
    const lockB = makeLock({
      file: "a-lock.json",
      added: [makePkg("node_modules/a", { inBundle: evidencePresent(true) })],
      overridesHead: evidencePresent({ a: "1.0.0" }),
    });

    const out1 = evaluateOverrideRules(makeChangeSet([lockA, lockB]));
    const out2 = evaluateOverrideRules(makeChangeSet([lockB, lockA]));
    assert.deepEqual(out1, out2);
    assert.deepEqual(
      out1.map((f) => [f.severity, f.file, f.ruleId]),
      [
        ["high", "a-lock.json", "LD018"],
        ["high", "z-lock.json", "LD018"],
        ["medium", "a-lock.json", "LD017"],
        ["medium", "z-lock.json", "LD017"],
      ],
    );
  });

  it("redacts URL-bearing keys, invalid URL leaves, opaque queries, and patch fields across all 4 override & 3 patch sources", () => {
    const MARKER = "SENTINEL_P101_OVERRIDE_MARKER";
    const basePnpm = ["lockfileVersion: '9.0'", "packages: {}", "snapshots: {}", ""].join("\n");
    const headPnpm = [
      "lockfileVersion: '9.0'",
      "overrides:",
      `  'https://example.org/top.tgz?token=${MARKER}': '1.0.0'`,
      `  'parent>https://example.org/nested.tgz?token=${MARKER}': 'https://bad host/a?token=${MARKER}'`,
      `  'opaque': 'https://example.org/o.tgz?${MARKER}'`,
      "patchedDependencies:",
      `  'pkg@https://example.org/p.tgz?token=${MARKER}':`,
      `    path: 'patches/fix.patch?token=${MARKER}'`,
      `    hash: 'sha256-abc?token=${MARKER}'`,
      "packages:",
      `  'x@https://example.org/a.tgz?token=${MARKER}':`,
      `    resolution: {integrity: 'sha512-${"A".repeat(86)}=='}`,
      "snapshots:",
      `  'x@https://example.org/a.tgz?token=${MARKER}(peer@1.0.0)': {patched: true}`,
      "",
    ].join("\n");

    const baseWs = ["packages:", "  - packages/*", ""].join("\n");
    const headWs = [
      "packages:",
      "  - packages/*",
      "overrides:",
      `  'https://example.org/ws.tgz?token=${MARKER}': 'https://bad host/ws?token=${MARKER}'`,
      `  'ws-opaque': 'https://example.org/ws-o.tgz?${MARKER}'`,
      "patchedDependencies:",
      `  'ws@https://example.org/wsp.tgz?token=${MARKER}': 'patches/ws.patch?token=${MARKER}'`,
      "",
    ].join("\n");

    const basePkgJson = JSON.stringify({ name: "app" });
    const headPkgJson = JSON.stringify({
      name: "app",
      overrides: {
        [`https://example.org/pj.tgz?token=${MARKER}`]: `https://bad host/pj?token=${MARKER}`,
        nested: {
          [`https://example.org/pj-n.tgz?token=${MARKER}`]: `https://example.org/pj-o.tgz?${MARKER}`,
        },
        "nested-map": {
          [`https://example.org/c.tgz?token=${MARKER}1`]: "1.0.0",
          [`https://example.org/c.tgz?token=${MARKER}2`]: "2.0.0",
        },
      },
      pnpm: {
        overrides: {
          [`https://example.org/ppj.tgz?token=${MARKER}`]: `https://example.org/ppj-o.tgz?${MARKER}`,
        },
        patchedDependencies: {
          [`ppj@https://example.org/ppjp.tgz?token=${MARKER}`]: `patches/ppj.patch?token=${MARKER}`,
        },
      },
    });

    const cs = buildChangeSet({
      lockDeltas: [normalizePnpmPair("pnpm-lock.yaml", basePnpm, headPnpm)],
      policyDeltas: [
        normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", baseWs, headWs),
        normalizePolicyPair("package.json", "package-json", basePkgJson, headPkgJson),
      ],
      files: [],
    });

    const ld017 = evaluateLd017(cs);
    const ld018 = evaluateLd018(cs);
    assert.equal(ld017.length, 1);
    assertNoSentinelInPublicFields(ld017, MARKER);
    assert.match(ld017[0]!.subject, /token=<redacted>/);
    assert.ok(ld017[0]!.changeKey.includes(MARKER));

    assertNoSentinelInPublicFields(ld018, MARKER);
    const sources = new Set(ld018.map((f) => f.changeKey.split(":")[1]));
    assert.deepEqual(
      [...sources].sort(),
      [
        "lock-overrides",
        "lock-patched",
        "package-json-overrides",
        "package-json-pnpm-overrides",
        "package-json-pnpm-patched",
        "pnpm-workspace-overrides",
        "pnpm-workspace-patched",
      ],
    );

    const invalidLeaf = ld018.find(
      (f) => f.changeKey.includes("lock-overrides:parent>"),
    );
    assert.ok(invalidLeaf !== undefined);
    assert.equal(invalidLeaf.after, JSON.stringify("<invalid-url>"));

    const opaqueLeaf = ld018.find((f) => f.changeKey.endsWith(":opaque"));
    assert.ok(opaqueLeaf !== undefined);
    assert.equal(opaqueLeaf.after, JSON.stringify("https://example.org/o.tgz?<redacted>"));

    const collisionFinding = ld018.find((f) => f.changeKey.endsWith(":nested-map"));
    assert.ok(collisionFinding !== undefined);
    assert.ok((collisionFinding.after ?? "").includes("https://example.org/c.tgz?token=<redacted>"));
    assert.ok((collisionFinding.after ?? "").includes("#2"));
  });
});
