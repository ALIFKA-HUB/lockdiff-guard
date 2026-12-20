import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeNpmPair } from "../../src/adapters/npm.js";
import { normalizePnpmPair } from "../../src/adapters/pnpm.js";
import { buildChangeSet, diffLockDelta } from "../../src/core/diff.js";
import {
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type BinMap,
  type CandidateFinding,
  type ChangeSet,
  type LockChangeSet,
  type NormalizedPackageEntry,
} from "../../src/core/model.js";
import {
  BINARY_RULES,
  evaluateBinaryRules,
  evaluateLd030,
  evaluateLd031,
  evaluateLd032,
  evaluateLd040,
  evaluateLd041,
  LD030_RULE,
  LD031_RULE,
  LD032_RULE,
  LD040_RULE,
  LD041_RULE,
} from "../../src/rules/binaries.js";

const SECRET_SENTINEL = "SUPER_SECRET_BIN_REASON_456";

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

describe("rules/binaries exports & metadata", () => {
  it("exports exactly 5 frozen rule definitions (LD030-LD032, LD040-LD041)", () => {
    assert.equal(BINARY_RULES.length, 5);
    assert.equal(Object.isFrozen(BINARY_RULES), true);
    for (const rule of [LD030_RULE, LD031_RULE, LD032_RULE, LD040_RULE, LD041_RULE]) {
      assert.equal(Object.isFrozen(rule), true);
    }
    assert.deepEqual(
      BINARY_RULES.map((r) => [r.id, r.severity]),
      [
        ["LD030", "medium"],
        ["LD031", "medium"],
        ["LD032", "high"],
        ["LD040", "high"],
        ["LD041", "info"],
      ],
    );
  });
});

describe("LD030 (CRIT-10 npm bin map)", () => {
  it("detects added packages with bin, added commands, and changed targets while ignoring removals", () => {
    const cs = makeChangeSet([
      makeLock({
        added: [
          makePkg("node_modules/cli", { bin: evidencePresent({ cli: "bin/cli.js" }) }),
          makePkg("node_modules/empty", { bin: evidencePresent({}) }),
        ],
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/add-cmd", { bin: evidencePresent({ a: "a.js" }) }),
            head: makePkg("node_modules/add-cmd", {
              bin: evidencePresent({ a: "a.js", b: "b.js" }),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/chg-target", { bin: evidencePresent({ run: "old.js" }) }),
            head: makePkg("node_modules/chg-target", { bin: evidencePresent({ run: "new.js" }) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/from-absent", { bin: evidenceAbsent() }),
            head: makePkg("node_modules/from-absent", { bin: evidencePresent({ tool: "t.js" }) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/remove-only", {
              bin: evidencePresent({ keep: "k.js", drop: "d.js" }),
            }),
            head: makePkg("node_modules/remove-only", { bin: evidencePresent({ keep: "k.js" }) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/drop-all", { bin: evidencePresent({ gone: "g.js" }) }),
            head: makePkg("node_modules/drop-all", { bin: evidenceAbsent() }),
          },
        ],
      }),
    ]);

    const findings = evaluateLd030(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.entryKey, f.changeKey]),
      [
        ["node_modules/add-cmd", "pkg:node_modules/add-cmd:bin"],
        ["node_modules/chg-target", "pkg:node_modules/chg-target:bin"],
        ["node_modules/cli", "pkg:node_modules/cli:bin"],
        ["node_modules/from-absent", "pkg:node_modules/from-absent:bin"],
      ],
    );
  });

  it("handles canonicalized string bin equivalence through npm adapter", () => {
    const baseJson = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app" },
        "node_modules/@scope/tool": { version: "1.0.0", bin: "./cli.js" },
      },
    });
    const headJson = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app" },
        "node_modules/@scope/tool": { version: "1.0.0", bin: { tool: "cli.js" } },
      },
    });

    const lock = diffLockDelta(normalizeNpmPair("package-lock.json", baseJson, headJson));
    assert.equal(evaluateLd030(makeChangeSet([lock])).length, 0);
  });

  it("uses per-command multiset counts in ambiguousGroups and protects __proto__ keys", () => {
    const protoBin = Object.create(null) as Record<string, string>;
    protoBin["toString"] = "a.js";
    const emptyBin = Object.create(null) as BinMap;

    const cs = makeChangeSet([
      makeLock({
        ambiguousGroups: [
          {
            effectiveName: "dup",
            tupleConserved: false,
            removed: [makePkg("node_modules/r/dup", { bin: evidencePresent({ a: "a.js" }) })],
            added: [
              makePkg("node_modules/x/dup", { bin: evidencePresent({ a: "a.js", z: "z.js" }) }),
              makePkg("node_modules/y/dup", { bin: evidencePresent({ b: "b.js" }) }),
            ],
          },
          {
            effectiveName: "equal",
            tupleConserved: true,
            removed: [makePkg("node_modules/r/eq", { bin: evidencePresent({ a: "a.js" }) })],
            added: [makePkg("node_modules/x/eq", { bin: evidencePresent({ a: "a.js" }) })],
          },
        ],
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/proto", { bin: evidencePresent(emptyBin) }),
            head: makePkg("node_modules/proto", { bin: evidencePresent(protoBin) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/unk", { bin: evidenceUnknown(SECRET_SENTINEL) }),
            head: makePkg("node_modules/unk", { bin: evidencePresent({ x: "x.js" }) }),
          },
        ],
      }),
    ]);

    const findings = evaluateLd030(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.changeKey, f.message]),
      [
        ["ambig:dup:bin", "Bin command count increased across ambiguous entries for: b, z."],
        ["pkg:node_modules/proto:bin", "Bin entries updated: added toString."],
      ],
    );
  });

  it("ignores pnpm-v9 locks", () => {
    const cs = makeChangeSet([
      makeLock({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        added: [makePkg("x@1.0.0", { bin: evidencePresent({ x: "x.js" }) })],
      }),
    ]);
    assert.equal(evaluateLd030(cs).length, 0);
  });
});

describe("LD031 (pnpm hasBin) & LD032 (pnpm BinaryResolution)", () => {
  it("detects pnpm hasBin added, modified absent/false->true, and ambiguous multiset increase", () => {
    const cs = makeChangeSet([
      makeLock({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        added: [makePkg("a@1.0.0", { hasBin: evidencePresent(true) })],
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("b@1.0.0", { hasBin: evidenceAbsent() }),
            head: makePkg("b@1.0.0", { hasBin: evidencePresent(true) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("c@1.0.0", { hasBin: evidencePresent(false) }),
            head: makePkg("c@1.0.0", { hasBin: evidencePresent(true) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("d@1.0.0", { hasBin: evidencePresent(true) }),
            head: makePkg("d@1.0.0", { hasBin: evidencePresent(true) }),
          },
          {
            matchLayer: "exact",
            base: makePkg("e@1.0.0", { hasBin: evidenceUnknown(SECRET_SENTINEL) }),
            head: makePkg("e@1.0.0", { hasBin: evidencePresent(true) }),
          },
        ],
        ambiguousGroups: [
          {
            effectiveName: "amb",
            tupleConserved: false,
            removed: [makePkg("amb@1.0.0", { hasBin: evidencePresent(true) })],
            added: [
              makePkg("amb@2.0.0", { hasBin: evidencePresent(true) }),
              makePkg("amb@3.0.0", { hasBin: evidencePresent(true) }),
            ],
          },
        ],
      }),
      makeLock({
        file: "package-lock.json",
        format: "npm-v3",
        added: [makePkg("node_modules/ignored", { hasBin: evidencePresent(true) })],
      }),
    ]);

    const findings = evaluateLd031(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.severity, f.changeKey]),
      [
        ["medium", "ambig:amb:has-bin"],
        ["medium", "pkg:a@1.0.0:has-bin"],
        ["medium", "pkg:b@1.0.0:has-bin"],
        ["medium", "pkg:c@1.0.0:has-bin"],
      ],
    );
  });

  it("detects pnpm binary resolution added, switched to, and ambiguous multiset increase", () => {
    const cs = makeChangeSet([
      makeLock({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        added: [makePkg("bin@1.0.0", { sourceKind: evidencePresent("binary") })],
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("sw@1.0.0", { sourceKind: evidencePresent("registry") }),
            head: makePkg("sw@1.0.0", { sourceKind: evidencePresent("binary") }),
          },
          {
            matchLayer: "exact",
            base: makePkg("stay@1.0.0", { sourceKind: evidencePresent("binary") }),
            head: makePkg("stay@1.0.0", { sourceKind: evidencePresent("binary") }),
          },
          {
            matchLayer: "exact",
            base: makePkg("unk@1.0.0", { sourceKind: evidenceUnknown(SECRET_SENTINEL) }),
            head: makePkg("unk@1.0.0", { sourceKind: evidencePresent("binary") }),
          },
        ],
        ambiguousGroups: [
          {
            effectiveName: "binamb",
            tupleConserved: false,
            removed: [makePkg("binamb@1.0.0", { sourceKind: evidencePresent("registry") })],
            added: [makePkg("binamb@2.0.0", { sourceKind: evidencePresent("binary") })],
          },
        ],
      }),
    ]);

    const findings = evaluateLd032(cs);
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.severity, f.changeKey]),
      [
        ["high", "ambig:binamb:binary-resolution"],
        ["high", "pkg:bin@1.0.0:binary-resolution"],
        ["high", "pkg:sw@1.0.0:binary-resolution"],
      ],
    );
  });
});

describe("LD040 (CRIT-6 effectiveName change) & LD041 (alias on added npm pkg)", () => {
  it("fires LD040 in all 3 directions (absent->present, present->absent, A->B) via npm adapter", () => {
    const baseJson = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app" },
        "node_modules/a": { version: "1.0.0" },
        "node_modules/b": { version: "1.0.0", name: "real-b" },
        "node_modules/c": { version: "1.0.0", name: "old-c" },
        "node_modules/same": { version: "1.0.0" },
      },
    });
    const headJson = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app" },
        "node_modules/a": { version: "1.0.0", name: "evil-a" },
        "node_modules/b": { version: "1.0.0" },
        "node_modules/c": { version: "1.0.0", name: "new-c" },
        "node_modules/same": { version: "1.0.0", name: "same" },
      },
    });

    const lock = diffLockDelta(normalizeNpmPair("package-lock.json", baseJson, headJson));
    const findings = evaluateLd040(makeChangeSet([lock]));
    assertNoAllowHostOrSecret(findings);
    assert.deepEqual(
      findings.map((f) => [f.entryKey, f.before, f.after, f.changeKey]),
      [
        ["node_modules/b", "real-b", "b", "pkg:node_modules/b:effective-name"],
        ["node_modules/a", "a", "evil-a", "pkg:node_modules/a:effective-name"],
        ["node_modules/c", "old-c", "new-c", "pkg:node_modules/c:effective-name"],
      ],
    );
  });

  it("skips LD040 on non-exact matchLayer or unknown effectiveName", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "name_version",
            base: makePkg("node_modules/a", { effectiveName: evidencePresent("foo") }),
            head: makePkg("node_modules/b", { effectiveName: evidencePresent("bar") }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/u", { effectiveName: evidenceUnknown(SECRET_SENTINEL) }),
            head: makePkg("node_modules/u", { effectiveName: evidencePresent("bar") }),
          },
        ],
      }),
    ]);

    const findings = evaluateLd040(cs);
    assertNoAllowHostOrSecret(findings);
    assert.equal(findings.length, 0);
  });

  it("fires LD041 (info) on newly added aliased npm packages including baseline", () => {
    const headJson = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app" },
        "node_modules/lodash-alias": { version: "4.17.21", name: "lodash" },
        "node_modules/normal": { version: "1.0.0", name: "normal" },
        "node_modules/plain": { version: "1.0.0" },
      },
    });

    const lock = diffLockDelta(normalizeNpmPair("package-lock.json", null, headJson));
    const findings = evaluateLd041(makeChangeSet([lock]));
    assertNoAllowHostOrSecret(findings);
    assert.equal(findings.length, 1);
    assert.deepEqual(
      [
        findings[0]!.ruleId,
        findings[0]!.severity,
        findings[0]!.entryKey,
        findings[0]!.before,
        findings[0]!.after,
        findings[0]!.changeKey,
      ],
      [
        "LD041",
        "info",
        "node_modules/lodash-alias",
        "lodash-alias",
        "lodash",
        "pkg:node_modules/lodash-alias:alias",
      ],
    );
  });

  it("sorts aggregate evaluateBinaryRules deterministically by severity then code-point", () => {
    const lockA = makeLock({
      file: "package-lock.json",
      added: [
        makePkg("node_modules/alias-pkg", {
          derivedName: evidencePresent("alias-pkg"),
          explicitName: evidencePresent("real-pkg"),
          bin: evidencePresent({ cli: "cli.js" }),
        }),
      ],
      modified: [
        {
          matchLayer: "exact",
          base: makePkg("node_modules/ren", { effectiveName: evidencePresent("ren") }),
          head: makePkg("node_modules/ren", { effectiveName: evidencePresent("other") }),
        },
      ],
    });
    const lockB = makeLock({
      file: "pnpm-lock.yaml",
      format: "pnpm-v9",
      added: [
        makePkg("bin@1.0.0", {
          hasBin: evidencePresent(true),
          sourceKind: evidencePresent("binary"),
        }),
      ],
    });

    const out1 = evaluateBinaryRules(makeChangeSet([lockA, lockB]));
    const out2 = evaluateBinaryRules(makeChangeSet([lockB, lockA]));
    assert.deepEqual(out1, out2);
    assert.deepEqual(
      out1.map((f) => [f.severity, f.file, f.ruleId]),
      [
        ["high", "package-lock.json", "LD040"],
        ["high", "pnpm-lock.yaml", "LD032"],
        ["medium", "package-lock.json", "LD030"],
        ["medium", "pnpm-lock.yaml", "LD031"],
        ["info", "package-lock.json", "LD041"],
      ],
    );
  });

  it("redacts URL-bearing pnpm locator on LD031 and LD032 public fields", () => {
    const MARKER = "SENTINEL_P101_BIN_MARKER";
    const locator = `x@https://example.org/a.tgz?token=${MARKER}`;
    const baseYaml = ["lockfileVersion: '9.0'", "packages: {}", "snapshots: {}", ""].join("\n");
    const headYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      `  '${locator}':`,
      "    hasBin: true",
      "    resolution:",
      "      type: binary",
      "      archive: tarball",
      `      url: 'https://example.org/a.tgz?token=${MARKER}'`,
      `      integrity: 'sha512-${"A".repeat(86)}=='`,
      "      bin: bin/x",
      "snapshots: {}",
      "",
    ].join("\n");

    const cs = buildChangeSet({
      lockDeltas: [normalizePnpmPair("pnpm-lock.yaml", baseYaml, headYaml)],
      policyDeltas: [],
      files: [],
    });

    const ld031 = evaluateLd031(cs);
    const ld032 = evaluateLd032(cs);
    assert.equal(ld031.length, 1);
    assert.equal(ld032.length, 1);
    for (const f of [...ld031, ...ld032]) {
      assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
      for (const val of [f.subject, f.entryKey, f.before, f.after, f.message, f.action]) {
        if (val !== null) {
          assert.equal(val.includes(MARKER), false, `sentinel leaked in ${f.ruleId}: ${val}`);
        }
      }
      assert.equal(f.subject, "x");
      assert.match(f.entryKey, /token=<redacted>/);
      assert.ok(f.changeKey.includes(MARKER));
    }
  });
});
