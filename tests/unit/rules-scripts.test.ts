import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizePnpmPair } from "../../src/adapters/pnpm.js";
import { compareCodePoint } from "../../src/core/canonical.js";
import { buildChangeSet, diffLockDelta } from "../../src/core/diff.js";
import {
  SEVERITY_RANK,
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type AmbiguousGroup,
  type CandidateFinding,
  type ChangeSet,
  type Evidence,
  type LockChangeSet,
  type NormalizedPackageEntry,
  type SourceKind,
} from "../../src/core/model.js";
import {
  LD001_RULE,
  LD002_RULE,
  LD003_RULE,
  SCRIPT_RULES,
  evaluateLd001,
  evaluateLd002,
  evaluateLd003,
  evaluateScriptRules,
} from "../../src/rules/scripts.js";

function makePkg(
  locator: string,
  opts: {
    name?: string;
    version?: string;
    sourceKind?: Evidence<SourceKind>;
    hasInstallScript?: Evidence<boolean>;
    prepare?: Evidence<boolean>;
  } = {},
): NormalizedPackageEntry {
  return {
    locator,
    effectiveName: opts.name === undefined ? evidenceAbsent() : evidencePresent(opts.name),
    explicitName: evidenceAbsent(),
    derivedName: opts.name === undefined ? evidenceAbsent() : evidencePresent(opts.name),
    version: opts.version === undefined ? evidenceAbsent() : evidencePresent(opts.version),
    sourceKind: opts.sourceKind ?? evidencePresent("registry"),
    resolvedUrl: evidenceAbsent(),
    localPath: evidenceAbsent(),
    integrity: evidenceAbsent(),
    hasInstallScript: opts.hasInstallScript ?? evidenceAbsent(),
    prepare: opts.prepare ?? evidenceAbsent(),
    bin: evidenceAbsent(),
    hasBin: evidenceAbsent(),
    inBundle: evidenceAbsent(),
    patched: evidenceAbsent(),
    isLink: evidenceAbsent(),
    gitHosted: evidenceAbsent(),
  };
}

function makeLock(overrides: Partial<LockChangeSet>): LockChangeSet {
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

function makeChangeSet(locks: readonly LockChangeSet[]): ChangeSet {
  return {
    locks,
    policies: [],
    files: [],
    diagnostics: [],
  };
}

function assertCleanFindings(findings: readonly CandidateFinding[]): void {
  for (const f of findings) {
    assert.equal("allowHostTarget" in f, false, `allowHostTarget must be omitted on ${f.ruleId}`);
    assert.equal(f.allowHostTarget, undefined);
  }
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

describe("rules/scripts exports", () => {
  it("exports frozen rule definitions and SCRIPT_RULES catalog", () => {
    assert.equal(Object.isFrozen(LD001_RULE), true);
    assert.equal(Object.isFrozen(LD002_RULE), true);
    assert.equal(Object.isFrozen(LD003_RULE), true);
    assert.equal(Object.isFrozen(SCRIPT_RULES), true);
    assert.deepEqual(
      SCRIPT_RULES.map((r) => [r.id, r.severity]),
      [
        ["LD001", "high"],
        ["LD002", "medium"],
        ["LD003", "high"],
      ],
    );
  });
});

describe("LD001: npm existing package hasInstallScript", () => {
  it("fires for absent -> true and false -> true on modified npm-v3 packages", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/alpha", {
              name: "alpha",
              version: "1.0.0",
              hasInstallScript: evidenceAbsent(),
            }),
            head: makePkg("node_modules/alpha", {
              name: "alpha",
              version: "1.0.1",
              hasInstallScript: evidencePresent(true),
            }),
          },
          {
            matchLayer: "name_version",
            base: makePkg("node_modules/a/node_modules/beta", {
              name: "beta",
              version: "2.0.0",
              hasInstallScript: evidencePresent(false),
            }),
            head: makePkg("node_modules/beta", {
              name: "beta",
              version: "2.0.0",
              hasInstallScript: evidencePresent(true),
            }),
          },
        ],
      }),
    ]);

    const findings = evaluateLd001(cs);
    assertCleanFindings(findings);
    assert.equal(findings.length, 2);
    assert.equal(findings[0]!.ruleId, "LD001");
    assert.equal(findings[0]!.severity, "high");
    assert.equal(findings[0]!.subject, "alpha@1.0.1");
    assert.equal(findings[0]!.entryKey, "node_modules/alpha");
    assert.equal(findings[0]!.changeKey, "pkg:node_modules/alpha:script");
    assert.equal(findings[0]!.before, "absent");
    assert.equal(findings[0]!.after, "true");

    assert.equal(findings[1]!.subject, "beta@2.0.0");
    assert.equal(findings[1]!.entryKey, "node_modules/beta");
    assert.equal(findings[1]!.changeKey, "pkg:node_modules/beta:script");
    assert.equal(findings[1]!.before, "false");
    assert.equal(findings[1]!.after, "true");
  });

  it("does not fire for true -> true, true -> false, absent -> false, added, or pnpm-v9", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/same", {
              name: "same",
              hasInstallScript: evidencePresent(true),
            }),
            head: makePkg("node_modules/same", {
              name: "same",
              hasInstallScript: evidencePresent(true),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/removed-flag", {
              name: "removed-flag",
              hasInstallScript: evidencePresent(true),
            }),
            head: makePkg("node_modules/removed-flag", {
              name: "removed-flag",
              hasInstallScript: evidencePresent(false),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/still-false", {
              name: "still-false",
              hasInstallScript: evidenceAbsent(),
            }),
            head: makePkg("node_modules/still-false", {
              name: "still-false",
              hasInstallScript: evidencePresent(false),
            }),
          },
        ],
        added: [
          makePkg("node_modules/new-pkg", {
            name: "new-pkg",
            hasInstallScript: evidencePresent(true),
          }),
        ],
      }),
      makeLock({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("foo@1.0.0", {
              name: "foo",
              hasInstallScript: evidenceAbsent(),
            }),
            head: makePkg("foo@1.0.0", {
              name: "foo",
              hasInstallScript: evidencePresent(true),
            }),
          },
        ],
      }),
    ]);

    assert.deepEqual(evaluateLd001(cs), []);
  });

  it("never emits for Evidence.unknown or Evidence.unsupported and never echoes reason", () => {
    const secretSentinel = "UNTRUSTED_UNKNOWN_REASON_LD001";
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/u1", {
              name: "u1",
              hasInstallScript: evidenceUnknown(secretSentinel, "BAD_TYPE"),
            }),
            head: makePkg("node_modules/u1", {
              name: "u1",
              hasInstallScript: evidencePresent(true),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/u2", {
              name: "u2",
              hasInstallScript: evidenceAbsent(),
            }),
            head: makePkg("node_modules/u2", {
              name: "u2",
              hasInstallScript: evidenceUnknown(secretSentinel, "BAD_TYPE"),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("node_modules/u3", {
              name: "u3",
              hasInstallScript: evidenceUnsupported(secretSentinel),
            }),
            head: makePkg("node_modules/u3", {
              name: "u3",
              hasInstallScript: evidencePresent(true),
            }),
          },
        ],
        ambiguousGroups: [
          {
            effectiveName: "ambig-unknown",
            removed: [
              makePkg("node_modules/a/node_modules/ambig-unknown", {
                name: "ambig-unknown",
                hasInstallScript: evidenceUnknown(secretSentinel),
              }),
            ],
            added: [
              makePkg("node_modules/b/node_modules/ambig-unknown", {
                name: "ambig-unknown",
                hasInstallScript: evidencePresent(true),
              }),
            ],
            tupleConserved: false,
          },
        ],
      }),
    ]);

    const findings = evaluateLd001(cs);
    assertCleanFindings(findings);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.subject, "ambig-unknown");
    assert.equal(findings[0]!.changeKey, "ambig:ambig-unknown:script");
    assert.equal(findings[0]!.before, "0");
    assert.equal(findings[0]!.after, "1");
    assert.equal(JSON.stringify(findings).includes(secretSentinel), false);
  });

  it("handles ambiguousGroups when countAdded(true) > countRemoved(true)", () => {
    const groups: AmbiguousGroup[] = [
      {
        effectiveName: "multi-inc",
        removed: [
          makePkg("node_modules/a/node_modules/multi-inc", {
            name: "multi-inc",
            hasInstallScript: evidencePresent(true),
          }),
          makePkg("node_modules/b/node_modules/multi-inc", {
            name: "multi-inc",
            hasInstallScript: evidenceAbsent(),
          }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/multi-inc", {
            name: "multi-inc",
            hasInstallScript: evidencePresent(true),
          }),
          makePkg("node_modules/d/node_modules/multi-inc", {
            name: "multi-inc",
            hasInstallScript: evidencePresent(true),
          }),
        ],
        tupleConserved: false,
      },
      {
        effectiveName: "multi-eq",
        removed: [
          makePkg("node_modules/a/node_modules/multi-eq", {
            name: "multi-eq",
            hasInstallScript: evidencePresent(true),
          }),
        ],
        added: [
          makePkg("node_modules/b/node_modules/multi-eq", {
            name: "multi-eq",
            hasInstallScript: evidencePresent(true),
          }),
        ],
        tupleConserved: true,
      },
    ];

    const findings = evaluateLd001(makeChangeSet([makeLock({ ambiguousGroups: groups })]));
    assertCleanFindings(findings);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.subject, "multi-inc");
    assert.equal(findings[0]!.entryKey, "multi-inc");
    assert.equal(findings[0]!.changeKey, "ambig:multi-inc:script");
    assert.equal(findings[0]!.before, "1");
    assert.equal(findings[0]!.after, "2");
  });

  it("emits for ambiguousGroups when removed=[unknown, false] and added=[true, false]", () => {
    const cs = makeChangeSet([
      makeLock({
        ambiguousGroups: [
          {
            effectiveName: "strict-surplus",
            removed: [
              makePkg("node_modules/a/node_modules/strict-surplus", {
                name: "strict-surplus",
                hasInstallScript: evidenceUnknown("HIDDEN_REASON"),
              }),
              makePkg("node_modules/b/node_modules/strict-surplus", {
                name: "strict-surplus",
                hasInstallScript: evidencePresent(false),
              }),
            ],
            added: [
              makePkg("node_modules/c/node_modules/strict-surplus", {
                name: "strict-surplus",
                hasInstallScript: evidencePresent(true),
              }),
              makePkg("node_modules/d/node_modules/strict-surplus", {
                name: "strict-surplus",
                hasInstallScript: evidencePresent(false),
              }),
            ],
            tupleConserved: false,
          },
        ],
      }),
    ]);

    const findings = evaluateLd001(cs);
    assertCleanFindings(findings);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.changeKey, "ambig:strict-surplus:script");
    assert.equal(findings[0]!.before, "0");
    assert.equal(findings[0]!.after, "1");
    assert.equal(JSON.stringify(findings).includes("HIDDEN_REASON"), false);
  });

  it("falls back to locator when effectiveName is absent", () => {
    const cs = makeChangeSet([
      makeLock({
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("node_modules/noname", { hasInstallScript: evidenceAbsent() }),
            head: makePkg("node_modules/noname", { hasInstallScript: evidencePresent(true) }),
          },
        ],
      }),
    ]);

    const findings = evaluateLd001(cs);
    assertCleanFindings(findings);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.subject, "node_modules/noname");
  });
});

describe("LD002: npm newly added package hasInstallScript", () => {
  it("fires medium for added npm-v3 packages (including baseline) with hasInstallScript: true", () => {
    const cs = makeChangeSet([
      makeLock({
        changeKind: "baseline",
        added: [
          makePkg("node_modules/sharp", {
            name: "sharp",
            version: "0.33.2",
            hasInstallScript: evidencePresent(true),
          }),
          makePkg("node_modules/safe", {
            name: "safe",
            version: "1.0.0",
            hasInstallScript: evidencePresent(false),
          }),
          makePkg("node_modules/noflag", {
            name: "noflag",
            version: "1.0.0",
            hasInstallScript: evidenceAbsent(),
          }),
          makePkg("node_modules/unk", {
            name: "unk",
            version: "1.0.0",
            hasInstallScript: evidenceUnknown("SECRET_REASON_LD002"),
          }),
        ],
      }),
      makeLock({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        added: [
          makePkg("foo@1.0.0", {
            name: "foo",
            version: "1.0.0",
            hasInstallScript: evidencePresent(true),
          }),
        ],
      }),
    ]);

    const findings = evaluateLd002(cs);
    assertCleanFindings(findings);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.ruleId, "LD002");
    assert.equal(findings[0]!.severity, "medium");
    assert.equal(findings[0]!.subject, "sharp@0.33.2");
    assert.equal(findings[0]!.entryKey, "node_modules/sharp");
    assert.equal(findings[0]!.changeKey, "pkg:node_modules/sharp:script");
    assert.equal(findings[0]!.before, null);
    assert.equal(findings[0]!.after, "true");
    assert.equal(JSON.stringify(findings).includes("SECRET_REASON_LD002"), false);
  });
});

describe("LD003: pnpm prepare: true", () => {
  it("fires high for added (including baseline), modified, and ambiguousGroups on git/tarball pnpm-v9", () => {
    const secretSentinel = "UNTRUSTED_UNKNOWN_REASON_LD003";
    const cs = makeChangeSet([
      makeLock({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        changeKind: "baseline",
        added: [
          makePkg("gitpkg@1.0.0", {
            name: "gitpkg",
            version: "1.0.0",
            sourceKind: evidencePresent("git"),
            prepare: evidencePresent(true),
          }),
          makePkg("regpkg@1.0.0", {
            name: "regpkg",
            version: "1.0.0",
            sourceKind: evidencePresent("registry"),
            prepare: evidencePresent(true),
          }),
          makePkg("unkpkg@1.0.0", {
            name: "unkpkg",
            version: "1.0.0",
            sourceKind: evidencePresent("tarball"),
            prepare: evidenceUnknown(secretSentinel),
          }),
        ],
        modified: [
          {
            matchLayer: "exact",
            base: makePkg("mod-absent@1.0.0", {
              name: "mod-absent",
              version: "1.0.0",
              sourceKind: evidencePresent("tarball"),
              prepare: evidenceAbsent(),
            }),
            head: makePkg("mod-absent@1.0.0", {
              name: "mod-absent",
              version: "1.0.0",
              sourceKind: evidencePresent("tarball"),
              prepare: evidencePresent(true),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("mod-false@1.0.0", {
              name: "mod-false",
              version: "1.0.0",
              sourceKind: evidencePresent("git"),
              prepare: evidencePresent(false),
            }),
            head: makePkg("mod-false@1.0.0", {
              name: "mod-false",
              version: "1.0.0",
              sourceKind: evidencePresent("git"),
              prepare: evidencePresent(true),
            }),
          },
          {
            matchLayer: "exact",
            base: makePkg("mod-unk@1.0.0", {
              name: "mod-unk",
              version: "1.0.0",
              sourceKind: evidencePresent("tarball"),
              prepare: evidenceUnknown(secretSentinel),
            }),
            head: makePkg("mod-unk@1.0.0", {
              name: "mod-unk",
              version: "1.0.0",
              sourceKind: evidencePresent("tarball"),
              prepare: evidencePresent(true),
            }),
          },
        ],
        ambiguousGroups: [
          {
            effectiveName: "prep-ambig",
            removed: [
              makePkg("prep-ambig@1.0.0", {
                name: "prep-ambig",
                sourceKind: evidencePresent("tarball"),
                prepare: evidenceUnknown(secretSentinel),
              }),
              makePkg("prep-ambig@1.0.1", {
                name: "prep-ambig",
                sourceKind: evidencePresent("tarball"),
                prepare: evidencePresent(false),
              }),
            ],
            added: [
              makePkg("prep-ambig@1.0.2", {
                name: "prep-ambig",
                sourceKind: evidencePresent("tarball"),
                prepare: evidencePresent(true),
              }),
              makePkg("prep-ambig@1.0.3", {
                name: "prep-ambig",
                sourceKind: evidencePresent("tarball"),
                prepare: evidencePresent(false),
              }),
            ],
            tupleConserved: false,
          },
        ],
      }),
      makeLock({
        file: "package-lock.json",
        format: "npm-v3",
        added: [
          makePkg("node_modules/npm-prep", {
            name: "npm-prep",
            sourceKind: evidencePresent("git"),
            prepare: evidencePresent(true),
          }),
        ],
      }),
    ]);

    const findings = evaluateLd003(cs);
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => [f.ruleId, f.severity, f.changeKey, f.before, f.after]),
      [
        ["LD003", "high", "pkg:gitpkg@1.0.0:script", null, "true"],
        ["LD003", "high", "pkg:mod-absent@1.0.0:script", "absent", "true"],
        ["LD003", "high", "pkg:mod-false@1.0.0:script", "false", "true"],
        ["LD003", "high", "pkg:mod-unk@1.0.0:script", null, "true"],
        ["LD003", "high", "ambig:prep-ambig:script", "0", "1"],
      ],
    );
    assert.equal(JSON.stringify(findings).includes(secretSentinel), false);
  });

  it("adapter-backed: ignores registry prepare: true, emits for upgraded tarball retaining prepare: true, and redacts URL-bearing locators", () => {
    const marker = "SECRET_TARBALL_TOKEN_LD003";
    const baseYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  tb@1.0.0:",
      "    resolution:",
      "      tarball: https://example.org/tb-1.0.0.tgz",
      "    prepare: true",
      "snapshots:",
      "  tb@1.0.0: {}",
    ].join("\n");

    const headYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  regpkg@1.0.0:",
      "    resolution:",
      "      integrity: sha512-AAAA",
      "    prepare: true",
      "  tb@1.0.0:",
      "    resolution:",
      "      tarball: https://example.org/tb-2.0.0.tgz",
      "    prepare: true",
      `  'x@https://example.org/a.tgz?token=${marker}':`,
      "    resolution:",
      `      tarball: 'https://example.org/a.tgz?token=${marker}'`,
      "    prepare: true",
      "snapshots:",
      "  regpkg@1.0.0: {}",
      "  tb@1.0.0: {}",
      `  'x@https://example.org/a.tgz?token=${marker}': {}`,
    ].join("\n");

    const delta = normalizePnpmPair("pnpm-lock.yaml", baseYaml, headYaml);
    const lockCs = diffLockDelta(delta);
    assert.equal(lockCs.modified.length >= 1, true);

    const cs = buildChangeSet({ lockDeltas: [delta], policyDeltas: [], files: [] });
    const findings = evaluateLd003(cs);
    assertCleanFindings(findings);

    assert.equal(
      findings.some((f) => f.subject.includes("regpkg")),
      false,
      "registry package with prepare: true must not emit LD003",
    );

    const tbFinding = findings.find((f) => f.subject.startsWith("tb@"));
    assert.ok(tbFinding, "Expected LD003 for upgraded tarball retaining prepare: true");
    assert.equal(tbFinding.before, "true");
    assert.equal(tbFinding.after, "true");
    assert.equal(
      tbFinding.message,
      "Changed pnpm git/tarball package carries prepare: true",
    );

    const urlFinding = findings.find((f) => f.subject.includes("example.org/a.tgz"));
    assert.ok(urlFinding, "Expected LD003 for URL-bearing pnpm locator");
    for (const field of [
      urlFinding.subject,
      urlFinding.entryKey,
      urlFinding.before ?? "",
      urlFinding.after ?? "",
      urlFinding.message,
      urlFinding.action,
    ]) {
      assert.equal(field.includes(marker), false, `Marker leaked in public field: ${field}`);
    }
    assert.equal(urlFinding.entryKey.includes("?<redacted>") || urlFinding.entryKey.includes("token=<redacted>"), true);
  });
});

describe("evaluateScriptRules determinism", () => {
  it("sorts output deterministically regardless of input lock or entry order", () => {
    const lockA = makeLock({
      file: "b/package-lock.json",
      added: [
        makePkg("node_modules/zeta", { name: "zeta", hasInstallScript: evidencePresent(true) }),
        makePkg("node_modules/alpha", { name: "alpha", hasInstallScript: evidencePresent(true) }),
      ],
    });
    const lockB = makeLock({
      file: "a/package-lock.json",
      modified: [
        {
          matchLayer: "exact",
          base: makePkg("node_modules/mod", { name: "mod", hasInstallScript: evidenceAbsent() }),
          head: makePkg("node_modules/mod", {
            name: "mod",
            hasInstallScript: evidencePresent(true),
          }),
        },
      ],
    });
    const lockC = makeLock({
      file: "pnpm-lock.yaml",
      format: "pnpm-v9",
      added: [
        makePkg("p@1.0.0", {
          name: "p",
          sourceKind: evidencePresent("git"),
          prepare: evidencePresent(true),
        }),
      ],
    });

    const r1 = evaluateScriptRules(makeChangeSet([lockA, lockB, lockC]));
    const r2 = evaluateScriptRules(makeChangeSet([lockC, lockA, lockB]));
    assertCleanFindings(r1);
    assert.deepEqual(r1, r2);
    assert.deepEqual(
      r1.map((f) => [f.severity, f.file, f.ruleId, f.subject]),
      [
        ["high", "a/package-lock.json", "LD001", "mod"],
        ["high", "pnpm-lock.yaml", "LD003", "p"],
        ["medium", "b/package-lock.json", "LD002", "alpha"],
        ["medium", "b/package-lock.json", "LD002", "zeta"],
      ],
    );
  });
});
