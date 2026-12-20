import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeNpmPair } from "../../src/adapters/npm.js";
import { normalizePnpmPair } from "../../src/adapters/pnpm.js";
import { buildChangeSet } from "../../src/core/diff.js";
import {
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type CandidateFinding,
  type CanonicalUrl,
  type ChangeSet,
  type LockChangeSet,
  type NormalizedPackageEntry,
  type SriSet,
} from "../../src/core/model.js";
import {
  evaluateIntegrityRules,
  evaluateLd020,
  evaluateLd021,
  evaluateLd022,
  INTEGRITY_RULES,
  LD020_RULE,
  LD021_RULE,
  LD022_RULE,
} from "../../src/rules/integrity.js";
import { evaluateLd010 } from "../../src/rules/sources.js";

const SECRET_SENTINEL = "SUPER_SECRET_INTEGRITY_QUERY_123";

function makeUrl(overrides: Partial<CanonicalUrl> = {}): CanonicalUrl {
  return {
    scheme: "https",
    hostname: "registry.npmjs.org",
    effectivePort: 443,
    hostPort: "registry.npmjs.org:443",
    pathQuery: `/pkg/-/pkg-1.0.0.tgz?token=${SECRET_SENTINEL}`,
    publicUrl: "https://registry.npmjs.org/pkg/-/pkg-1.0.0.tgz?token=<redacted>",
    registryPkg: "pkg",
    isStandardRegistryTarball: true,
    isGitHosted: false,
    gitRepoKey: null,
    ...overrides,
  };
}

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
    resolvedUrl: evidencePresent(makeUrl()),
    localPath: evidenceAbsent(),
    integrity: evidencePresent([{ alg: "sha512", digest: "AAAA" }]),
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

function makeChangeSet(locks: readonly LockChangeSet[]): ChangeSet {
  return { locks, policies: [], files: [], diagnostics: [] };
}

function assertNoAllowHostOrSecret(findings: readonly CandidateFinding[]): void {
  for (const f of findings) {
    assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
    const serialized = JSON.stringify(f);
    assert.equal(serialized.includes(SECRET_SENTINEL), false);
  }
}

describe("rules/integrity exports & metadata", () => {
  it("exports exactly 3 frozen rule definitions (LD020, LD021, LD022)", () => {
    assert.equal(INTEGRITY_RULES.length, 3);
    assert.equal(Object.isFrozen(INTEGRITY_RULES), true);
    assert.equal(Object.isFrozen(LD020_RULE), true);
    assert.equal(Object.isFrozen(LD021_RULE), true);
    assert.equal(Object.isFrozen(LD022_RULE), true);
    assert.deepEqual(
      INTEGRITY_RULES.map((r) => [r.id, r.severity]),
      [
        ["LD020", "high"],
        ["LD021", "high"],
        ["LD022", "high"],
      ],
    );
  });
});

describe("LD020 (integrity removed)", () => {
  it("fires when integrity is removed on same source and when switching to git/directory (for dedup)", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/same"),
            head: makePkg("node_modules/same", { integrity: evidenceAbsent() }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/to-git"),
            head: makePkg("node_modules/to-git", {
              sourceKind: evidencePresent("git"),
              integrity: evidenceAbsent(),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/to-dir"),
            head: makePkg("node_modules/to-dir", {
              sourceKind: evidencePresent("directory"),
              resolvedUrl: evidenceAbsent(),
              integrity: evidencePresent([]),
            }),
          },
        ],
      }),
    ]);

    const findings = evaluateIntegrityRules(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.ruleId, f.entryKey, f.changeKey]),
      [
        ["LD020", "node_modules/same", "pkg:node_modules/same:source-integrity"],
        ["LD020", "node_modules/to-dir", "pkg:node_modules/to-dir:source-integrity"],
        ["LD020", "node_modules/to-git", "pkg:node_modules/to-git:source-integrity"],
      ],
    );
  });

  it("ignores unknown/unsupported integrity and absent -> absent", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/a", { integrity: evidenceUnknown(SECRET_SENTINEL) }),
            head: makePkg("node_modules/a", { integrity: evidenceAbsent() }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/b"),
            head: makePkg("node_modules/b", { integrity: evidenceUnknown(SECRET_SENTINEL) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/c"),
            head: makePkg("node_modules/c", { integrity: evidenceUnsupported(SECRET_SENTINEL) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/d", { integrity: evidenceAbsent() }),
            head: makePkg("node_modules/d", { integrity: evidenceAbsent() }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/e", { effectiveName: evidenceUnknown(SECRET_SENTINEL) }),
            head: makePkg("node_modules/e", { integrity: evidenceAbsent() }),
          },
        ],
      }),
    ]);

    const findings = evaluateLd020(cs);
    assertNoAllowHostOrSecret(findings);
    assert.equal(findings.length, 0);
  });
});

describe("LD021 & LD022 (CRIT-8 SRI decision matrix & P4-05 redaction)", () => {
  it("silently allows identical reordered SRI sets and weak_append_only (CRIT-8)", () => {
    const baseSri: SriSet = [
      { alg: "sha512", digest: "AAAA" },
      { alg: "sha256", digest: "BBBB" },
    ];
    const reorderedSri: SriSet = [
      { alg: "sha256", digest: "BBBB" },
      { alg: "sha512", digest: "AAAA" },
    ];
    const weakAppendSri: SriSet = [
      { alg: "sha512", digest: "AAAA" },
      { alg: "sha256", digest: "BBBB" },
      { alg: "sha1", digest: "CCCC" },
    ];

    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/reordered", { integrity: evidencePresent(baseSri) }),
            head: makePkg("node_modules/reordered", { integrity: evidencePresent(reorderedSri) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/weak-append", { integrity: evidencePresent(baseSri) }),
            head: makePkg("node_modules/weak-append", { integrity: evidencePresent(weakAppendSri) }),
          },
        ],
      }),
    ]);

    assert.equal(evaluateIntegrityRules(cs).length, 0);
  });

  it("emits ONLY LD021 on downgraded_to_sha1 and redacts pathQuery (CRIT-8, P4-05)", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/down", {
              integrity: evidencePresent([
                { alg: "sha512", digest: "AAAA" },
                { alg: "sha1", digest: "BBBB" },
              ]),
            }),
            head: makePkg("node_modules/down", {
              integrity: evidencePresent([{ alg: "sha1", digest: "BBBB" }]),
            }),
          },
        ],
      }),
    ]);

    const findings = evaluateIntegrityRules(cs);
    assertNoAllowHostOrSecret(findings);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.ruleId, "LD021");
    assert.equal(findings[0]!.changeKey, "pkg:node_modules/down:source-integrity");
    assert.match(findings[0]!.message, /token=<redacted>/);
    assert.equal(evaluateLd022(cs).length, 0);
  });

  it("emits ONLY LD022 on changed strong digest and handles pnpm RegistryResolution without URL", () => {
    const cs = makeChangeSet([
      makeLock({
        file: "package-lock.json",
        format: "npm-v3",
        modified: [
          {
            matchLayer: "name_version",
            base: makePkg("node_modules/a/pkg", {
              integrity: evidencePresent([{ alg: "sha512", digest: "AAAA" }]),
            }),
            head: makePkg("node_modules/pkg", {
              integrity: evidencePresent([{ alg: "sha512", digest: "ZZZZ" }]),
            }),
          },
        ],
      }),
      makeLock({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("pkg@1.0.0", {
              resolvedUrl: evidenceAbsent(),
              sourceKind: evidencePresent("registry"),
              integrity: evidencePresent([{ alg: "sha512", digest: "1111" }]),
            }),
            head: makePkg("pkg@1.0.0", {
              resolvedUrl: evidenceAbsent(),
              sourceKind: evidencePresent("registry"),
              integrity: evidencePresent([{ alg: "sha512", digest: "2222" }]),
            }),
          },
        ],
      }),
    ]);

    const findings = evaluateIntegrityRules(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.file, f.ruleId, f.changeKey]),
      [
        ["package-lock.json", "LD022", "pkg:node_modules/pkg:source-integrity"],
        ["pnpm-lock.yaml", "LD022", "pkg:pkg@1.0.0:source-integrity"],
      ],
    );
    assert.equal(evaluateLd021(cs).length, 0);
  });

  it("does not fire LD022 when name, version, sourceKind, or canonical pathQuery differs; LD021 fires on downgraded_to_sha1 across changed URL", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/ver", { version: evidencePresent("1.0.0") }),
            head: makePkg("node_modules/ver", {
              version: evidencePresent("2.0.0"),
              integrity: evidencePresent([{ alg: "sha512", digest: "DIFF" }]),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/url", {
              resolvedUrl: evidencePresent(makeUrl({ pathQuery: "/a.tgz?v=1" })),
            }),
            head: makePkg("node_modules/url", {
              resolvedUrl: evidencePresent(makeUrl({ pathQuery: "/a.tgz?v=2" })),
              integrity: evidencePresent([{ alg: "sha1", digest: "ONLY" }]),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/dir", {
              sourceKind: evidencePresent("directory"),
              resolvedUrl: evidenceAbsent(),
            }),
            head: makePkg("node_modules/dir", {
              sourceKind: evidencePresent("directory"),
              resolvedUrl: evidenceAbsent(),
              integrity: evidencePresent([{ alg: "sha512", digest: "DIFF" }]),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/one-url", { resolvedUrl: evidenceAbsent() }),
            head: makePkg("node_modules/one-url", {
              resolvedUrl: evidencePresent(makeUrl()),
              integrity: evidencePresent([{ alg: "sha512", digest: "DIFF" }]),
            }),
          },
        ],
      }),
    ]);

    assert.equal(evaluateLd022(cs).length, 0);
    const ld021 = evaluateLd021(cs);
    assertNoAllowHostOrSecret(ld021);
    assert.equal(ld021.length, 1);
    assert.equal(ld021[0]!.entryKey, "node_modules/url");
    assert.equal(ld021[0]!.ruleId, "LD021");
    assert.match(ld021[0]!.message, /^Integrity downgraded from sha512 to sha1 only /);
  });

  it("emits LD021 (no allowHostTarget) alongside LD010 on simultaneous HTTPS host change and sha512->sha1 downgrade", () => {
    const sha512 = `sha512-${"A".repeat(86)}==`;
    const sha1 = `sha1-${"B".repeat(26)}A=`;
    const baseJson = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app" },
        "node_modules/pkg": {
          version: "1.0.0",
          resolved: "https://a.example/pkg/-/pkg-1.0.0.tgz",
          integrity: sha512,
        },
      },
    });
    const headJson = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app" },
        "node_modules/pkg": {
          version: "1.0.0",
          resolved: "https://b.example/pkg/-/pkg-1.0.0.tgz",
          integrity: sha1,
        },
      },
    });

    const cs = buildChangeSet({
      lockDeltas: [normalizeNpmPair("package-lock.json", baseJson, headJson)],
      policyDeltas: [],
      files: [],
    });

    const ld010 = evaluateLd010(cs);
    assert.equal(ld010.length, 1);
    assert.equal(ld010[0]!.allowHostTarget, "b.example:443");

    const ld021 = evaluateLd021(cs);
    assert.equal(ld021.length, 1);
    assert.equal(Object.hasOwn(ld021[0]!, "allowHostTarget"), false);
    assert.equal(
      ld021[0]!.message,
      "Integrity downgraded from sha512 to sha1 only (https://b.example/pkg/-/pkg-1.0.0.tgz).",
    );
    assert.equal(evaluateLd022(cs).length, 0);
  });

  it("redacts URL-bearing pnpm locator on LD020, LD021, and LD022 public fields", () => {
    const MARKER = "SENTINEL_P101_INTEGRITY_MARKER";
    const sha512A = `sha512-${"A".repeat(86)}==`;
    const sha512B = `sha512-${"C".repeat(86)}==`;
    const sha1 = `sha1-${"B".repeat(26)}A=`;

    const mkYaml = (entries: readonly string[]): string =>
      ["lockfileVersion: '9.0'", "packages:", ...entries, "snapshots: {}", ""].join("\n");

    const baseYaml = mkYaml([
      `  'rm@https://example.org/rm.tgz?token=${MARKER}':`,
      `    resolution: {tarball: 'https://example.org/rm.tgz?token=${MARKER}', integrity: '${sha512A}'}`,
      `  'down@https://example.org/down.tgz?token=${MARKER}':`,
      `    resolution: {tarball: 'https://example.org/down.tgz?token=${MARKER}', integrity: '${sha512A}'}`,
      `  'chg@https://example.org/chg.tgz?token=${MARKER}':`,
      `    resolution: {tarball: 'https://example.org/chg.tgz?token=${MARKER}', integrity: '${sha512A}'}`,
    ]);
    const headYaml = mkYaml([
      `  'rm@https://example.org/rm.tgz?token=${MARKER}':`,
      `    resolution: {tarball: 'https://example.org/rm.tgz?token=${MARKER}'}`,
      `  'down@https://example.org/down.tgz?token=${MARKER}':`,
      `    resolution: {tarball: 'https://example.org/down.tgz?token=${MARKER}', integrity: '${sha1}'}`,
      `  'chg@https://example.org/chg.tgz?token=${MARKER}':`,
      `    resolution: {tarball: 'https://example.org/chg.tgz?token=${MARKER}', integrity: '${sha512B}'}`,
    ]);

    const cs = buildChangeSet({
      lockDeltas: [normalizePnpmPair("pnpm-lock.yaml", baseYaml, headYaml)],
      policyDeltas: [],
      files: [],
    });

    const findings = evaluateIntegrityRules(cs);
    assert.deepEqual(
      findings.map((f) => f.ruleId).sort(),
      ["LD020", "LD021", "LD022"],
    );
    for (const f of findings) {
      assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
      for (const val of [f.subject, f.entryKey, f.before, f.after, f.message, f.action]) {
        if (val !== null) {
          assert.equal(val.includes(MARKER), false, `sentinel leaked in ${f.ruleId}: ${val}`);
        }
      }
      assert.match(f.entryKey, /token=<redacted>/);
      assert.ok(f.changeKey.includes(MARKER));
    }
  });

  it("formats SRI sets deterministically without mutating input arrays", () => {
    const baseSri: SriSet = [
      { alg: "sha512", digest: "ZZZ" },
      { alg: "sha256", digest: "AAA" },
    ];
    const headSri: SriSet = [{ alg: "sha1", digest: "BBB" }];
    const baseSnapshot = baseSri.map((e) => ({ ...e }));

    const findings = evaluateLd021(
      makeChangeSet([
        makeLock({
          modified: [
            {
              matchLayer: "exact",
              base: makePkg("node_modules/x", { integrity: evidencePresent(baseSri) }),
              head: makePkg("node_modules/x", { integrity: evidencePresent(headSri) }),
            },
          ],
        }),
      ]),
    );

    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.before, "sha256-AAA sha512-ZZZ");
    assert.equal(findings[0]!.after, "sha1-BBB");
    assert.deepEqual(baseSri, baseSnapshot);
  });
});
