import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizePnpmPair } from "../../src/adapters/pnpm.js";
import { canonicalizeLocalPath, canonicalizeUrl } from "../../src/core/canonical.js";
import { buildChangeSet, diffLockDelta } from "../../src/core/diff.js";
import {
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type AmbiguousGroup,
  type CandidateFinding,
  type CanonicalUrl,
  type ChangeSet,
  type LockChangeSet,
  type ModifiedPackagePair,
  type NormalizedPackageEntry,
  type NpmrcPolicySnapshot,
  type PolicyDelta,
  type SourceKind,
} from "../../src/core/model.js";
import {
  LD010_RULE,
  LD011_RULE,
  LD012_RULE,
  LD013_RULE,
  LD014_RULE,
  LD015_RULE,
  LD016_RULE,
  LD019_RULE,
  LD023_RULE,
  SOURCE_RULES,
  evaluateLd010,
  evaluateLd011,
  evaluateLd012,
  evaluateLd013,
  evaluateLd014,
  evaluateLd015,
  evaluateLd016,
  evaluateLd019,
  evaluateLd023,
  evaluateSourceRules,
} from "../../src/rules/sources.js";

function mustUrl(raw: string, gitHosted?: boolean): CanonicalUrl {
  const res = canonicalizeUrl(raw, gitHosted === undefined ? undefined : { gitHosted });
  if (!res.ok) {
    throw new Error(`Expected valid URL in test: ${raw} (${res.reason})`);
  }
  return res.value;
}

function makeEntry(overrides: Partial<NormalizedPackageEntry> & { locator: string }): NormalizedPackageEntry {
  return {
    effectiveName: evidencePresent("demo-pkg"),
    explicitName: evidenceAbsent(),
    derivedName: evidencePresent("demo-pkg"),
    version: evidencePresent("1.0.0"),
    sourceKind: evidencePresent<SourceKind>("registry"),
    resolvedUrl: evidenceAbsent(),
    localPath: evidenceAbsent(),
    integrity: evidenceAbsent(),
    hasInstallScript: evidenceAbsent(),
    prepare: evidenceUnsupported(),
    bin: evidenceAbsent(),
    hasBin: evidenceUnsupported(),
    inBundle: evidenceAbsent(),
    patched: evidenceAbsent(),
    isLink: evidenceAbsent(),
    gitHosted: evidencePresent(false),
    ...overrides,
  };
}

function makePair(
  base: NormalizedPackageEntry,
  head: NormalizedPackageEntry,
  matchLayer: ModifiedPackagePair["matchLayer"] = "exact",
): ModifiedPackagePair {
  return { matchLayer, base, head };
}

function makeLock(
  overrides: Partial<LockChangeSet> & { file: string; format: "npm-v3" | "pnpm-v9" },
): LockChangeSet {
  return {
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

function makeNpmrcSnapshot(overrides: Partial<NpmrcPolicySnapshot> = {}): NpmrcPolicySnapshot {
  return {
    ignoreScripts: evidenceAbsent(),
    defaultRegistry: evidenceAbsent(),
    scopedRegistries: evidenceAbsent(),
    ...overrides,
  };
}

function makeNpmrcPolicy(
  base: NpmrcPolicySnapshot,
  head: NpmrcPolicySnapshot,
  changeKind: "diff" | "baseline" | "deleted" = "diff",
  file = ".npmrc",
): PolicyDelta {
  return {
    file,
    format: "npmrc",
    changeKind,
    base,
    head,
    diagnostics: [],
  };
}

function makeChangeSet(overrides: Partial<ChangeSet> = {}): ChangeSet {
  return {
    locks: [],
    policies: [],
    files: [],
    diagnostics: [],
    ...overrides,
  };
}

function assertNoSentinelLeak(findings: readonly CandidateFinding[], sentinel: string): void {
  const serialized = JSON.stringify(findings);
  assert.equal(serialized.includes(sentinel), false, `Secret/untrusted sentinel leaked: ${sentinel}`);
  for (const f of findings) {
    for (const field of [f.before, f.after, f.message, f.subject, f.entryKey, f.changeKey, f.action]) {
      if (field !== null) {
        assert.equal(field.includes(sentinel), false, `Sentinel leaked in field value: ${field}`);
      }
    }
  }
}

describe("SOURCE_RULES catalog", () => {
  it("exports the exact 9 frozen source rules with spec severities", () => {
    assert.equal(Object.isFrozen(SOURCE_RULES), true);
    assert.deepEqual(
      SOURCE_RULES.map((r) => [r.id, r.severity]),
      [
        ["LD010", "high"],
        ["LD011", "high"],
        ["LD012", "high"],
        ["LD013", "critical"],
        ["LD014", "high"],
        ["LD015", "high"],
        ["LD016", "medium"],
        ["LD019", "high"],
        ["LD023", "high"],
      ],
    );
    for (const rule of [
      LD010_RULE,
      LD011_RULE,
      LD012_RULE,
      LD013_RULE,
      LD014_RULE,
      LD015_RULE,
      LD016_RULE,
      LD019_RULE,
      LD023_RULE,
    ]) {
      assert.equal(Object.isFrozen(rule), true);
    }
  });
});

describe("LD010 (npm resolved hostPort changed)", () => {
  it("flags HTTPS host change with allowHostTarget and HTTP host change without allowHostTarget", () => {
    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "package-lock.json",
          format: "npm-v3",
          modified: [
            makePair(
              makeEntry({
                locator: "node_modules/a",
                effectiveName: evidencePresent("a"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/a/-/a-1.0.0.tgz")),
              }),
              makeEntry({
                locator: "node_modules/a",
                effectiveName: evidencePresent("a"),
                resolvedUrl: evidencePresent(mustUrl("https://mirror.example.com/a/-/a-1.0.0.tgz?token=SECRET_LD010_1")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "node_modules/b",
                effectiveName: evidencePresent("b"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/b/-/b-1.0.0.tgz")),
              }),
              makeEntry({
                locator: "node_modules/b",
                effectiveName: evidencePresent("b"),
                resolvedUrl: evidencePresent(mustUrl("http://insecure.example.com/b/-/b-1.0.0.tgz")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "node_modules/c",
                effectiveName: evidencePresent("c"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/c/-/c-1.0.0.tgz")),
              }),
              makeEntry({
                locator: "node_modules/c",
                effectiveName: evidencePresent("c"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/c/-/c-1.0.1.tgz")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "node_modules/d",
                effectiveName: evidencePresent("d"),
                resolvedUrl: evidenceUnknown("UNTRUSTED_REASON_LD010"),
              }),
              makeEntry({
                locator: "node_modules/d",
                effectiveName: evidencePresent("d"),
                resolvedUrl: evidencePresent(mustUrl("https://other.example.com/d/-/d-1.0.0.tgz")),
              }),
            ),
          ],
        }),
        makeLock({
          file: "pnpm-lock.yaml",
          format: "pnpm-v9",
          modified: [
            makePair(
              makeEntry({
                locator: "x@1.0.0",
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/x/-/x-1.0.0.tgz")),
              }),
              makeEntry({
                locator: "x@1.0.0",
                resolvedUrl: evidencePresent(mustUrl("https://evil.example.com/x/-/x-1.0.0.tgz")),
              }),
            ),
          ],
        }),
      ],
    });

    const findings = evaluateLd010(cs);
    assert.equal(findings.length, 2);
    assert.equal(findings[0]!.subject, "a");
    assert.equal(findings[0]!.changeKey, "pkg:node_modules/a:source-host");
    assert.equal(findings[0]!.allowHostTarget, "mirror.example.com:443");
    assert.equal(findings[0]!.action.includes("--allow-host"), true);
    assert.equal(findings[1]!.subject, "b");
    assert.equal(Object.hasOwn(findings[1]!, "allowHostTarget"), false);
    assert.equal(findings[1]!.action.includes("--allow-host"), false);
    assertNoSentinelLeak(findings, "SECRET_LD010_1");
    assertNoSentinelLeak(findings, "UNTRUSTED_REASON_LD010");
  });

  it("handles npm ambiguousGroups with mixed HTTPS/HTTP schemes and existing hosts", () => {
    const group: AmbiguousGroup = {
      effectiveName: "pkg",
      removed: [
        makeEntry({
          locator: "node_modules/pkg",
          effectiveName: evidencePresent("pkg"),
          resolvedUrl: evidencePresent(mustUrl("https://old.example.com/pkg-1.tgz")),
        }),
      ],
      added: [
        makeEntry({
          locator: "node_modules/pkg1",
          effectiveName: evidencePresent("pkg"),
          resolvedUrl: evidencePresent(mustUrl("https://old.example.com/pkg-2.tgz")),
        }),
        makeEntry({
          locator: "node_modules/pkg2",
          effectiveName: evidencePresent("pkg"),
          resolvedUrl: evidencePresent(mustUrl("https://new-https.example.com/pkg-2.tgz")),
        }),
        makeEntry({
          locator: "node_modules/pkg3",
          effectiveName: evidencePresent("pkg"),
          resolvedUrl: evidencePresent(mustUrl("https://mixed.example.com:8080/pkg-2.tgz")),
        }),
        makeEntry({
          locator: "node_modules/pkg4",
          effectiveName: evidencePresent("pkg"),
          resolvedUrl: evidencePresent(mustUrl("http://mixed.example.com:8080/pkg-3.tgz")),
        }),
      ],
      tupleConserved: false,
    };

    const findings = evaluateLd010(
      makeChangeSet({
        locks: [makeLock({ file: "package-lock.json", format: "npm-v3", ambiguousGroups: [group] })],
      }),
    );
    assert.equal(findings.length, 2);
    assert.equal(findings[0]!.after, "mixed.example.com:8080");
    assert.equal(Object.hasOwn(findings[0]!, "allowHostTarget"), false);
    assert.equal(findings[0]!.action.includes("--allow-host"), false);
    assert.equal(findings[1]!.after, "new-https.example.com:443");
    assert.equal(findings[1]!.allowHostTarget, "new-https.example.com:443");
    assert.equal(findings[1]!.action.includes("--allow-host"), true);
    assert.equal(findings[1]!.changeKey, "ambig:pkg:source-host:new-https.example.com:443");
  });
});

describe("LD011 (pnpm registry -> tarball)", () => {
  it("flags pnpm registry to tarball and gates allowHostTarget to HTTPS", () => {
    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "pnpm-lock.yaml",
          format: "pnpm-v9",
          modified: [
            makePair(
              makeEntry({ locator: "a@1.0.0", effectiveName: evidencePresent("a"), sourceKind: evidencePresent("registry") }),
              makeEntry({
                locator: "a@1.0.0",
                effectiveName: evidencePresent("a"),
                sourceKind: evidencePresent("tarball"),
                resolvedUrl: evidencePresent(mustUrl("https://cdn.example.com/a.tgz?sig=SECRET_LD011")),
              }),
            ),
            makePair(
              makeEntry({ locator: "b@1.0.0", effectiveName: evidencePresent("b"), sourceKind: evidencePresent("registry") }),
              makeEntry({
                locator: "b@1.0.0",
                effectiveName: evidencePresent("b"),
                sourceKind: evidencePresent("tarball"),
                resolvedUrl: evidencePresent(mustUrl("http://cdn.example.com/b.tgz")),
              }),
            ),
            makePair(
              makeEntry({ locator: "c@1.0.0", effectiveName: evidencePresent("c"), sourceKind: evidenceUnknown("UNTRUSTED_LD011") }),
              makeEntry({ locator: "c@1.0.0", effectiveName: evidencePresent("c"), sourceKind: evidencePresent("tarball") }),
            ),
          ],
        }),
        makeLock({
          file: "package-lock.json",
          format: "npm-v3",
          modified: [
            makePair(
              makeEntry({ locator: "node_modules/x", sourceKind: evidencePresent("registry") }),
              makeEntry({ locator: "node_modules/x", sourceKind: evidencePresent("tarball") }),
            ),
          ],
        }),
      ],
    });

    const findings = evaluateLd011(cs);
    assert.equal(findings.length, 2);
    assert.equal(findings[0]!.subject, "a");
    assert.equal(findings[0]!.allowHostTarget, "cdn.example.com:443");
    assert.equal(findings[0]!.action.includes("--allow-host"), true);
    assert.equal(findings[1]!.subject, "b");
    assert.equal(Object.hasOwn(findings[1]!, "allowHostTarget"), false);
    assert.equal(findings[1]!.action.includes("--allow-host"), false);
    assertNoSentinelLeak(findings, "SECRET_LD011");
    assertNoSentinelLeak(findings, "UNTRUSTED_LD011");
  });

  it("handles pnpm ambiguousGroups with single HTTPS host vs mixed hosts", () => {
    const singleHostGroup: AmbiguousGroup = {
      effectiveName: "alpha",
      removed: [],
      added: [
        makeEntry({
          locator: "alpha@1",
          effectiveName: evidencePresent("alpha"),
          sourceKind: evidencePresent("tarball"),
          resolvedUrl: evidencePresent(mustUrl("https://one.example.com/1.tgz")),
        }),
        makeEntry({
          locator: "alpha@2",
          effectiveName: evidencePresent("alpha"),
          sourceKind: evidencePresent("tarball"),
          resolvedUrl: evidencePresent(mustUrl("https://one.example.com/2.tgz")),
        }),
      ],
      tupleConserved: false,
    };
    const mixedHostGroup: AmbiguousGroup = {
      effectiveName: "beta",
      removed: [],
      added: [
        makeEntry({
          locator: "beta@1",
          effectiveName: evidencePresent("beta"),
          sourceKind: evidencePresent("tarball"),
          resolvedUrl: evidencePresent(mustUrl("https://one.example.com/1.tgz")),
        }),
        makeEntry({
          locator: "beta@2",
          effectiveName: evidencePresent("beta"),
          sourceKind: evidencePresent("tarball"),
          resolvedUrl: evidencePresent(mustUrl("https://two.example.com/2.tgz")),
        }),
      ],
      tupleConserved: false,
    };
    const equalCountGroup: AmbiguousGroup = {
      effectiveName: "gamma",
      removed: [makeEntry({ locator: "gamma@1", sourceKind: evidencePresent("tarball") })],
      added: [makeEntry({ locator: "gamma@2", sourceKind: evidencePresent("tarball") })],
      tupleConserved: true,
    };

    const findings = evaluateLd011(
      makeChangeSet({
        locks: [
          makeLock({
            file: "pnpm-lock.yaml",
            format: "pnpm-v9",
            ambiguousGroups: [singleHostGroup, mixedHostGroup, equalCountGroup],
          }),
        ],
      }),
    );
    assert.equal(findings.length, 2);
    assert.equal(findings[0]!.subject, "alpha");
    assert.equal(findings[0]!.allowHostTarget, "one.example.com:443");
    assert.equal(findings[0]!.action.includes("--allow-host"), true);
    assert.equal(findings[1]!.subject, "beta");
    assert.equal(Object.hasOwn(findings[1]!, "allowHostTarget"), false);
    assert.equal(findings[1]!.action.includes("--allow-host"), false);
  });
});

describe("LD012 (registry -> git)", () => {
  it("flags npm and pnpm registry->git with shared changeKey and no allowHostTarget", () => {
    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "package-lock.json",
          format: "npm-v3",
          modified: [
            makePair(
              makeEntry({ locator: "node_modules/a", effectiveName: evidencePresent("a"), sourceKind: evidencePresent("registry") }),
              makeEntry({
                locator: "node_modules/a",
                effectiveName: evidencePresent("a"),
                sourceKind: evidencePresent("git"),
                gitHosted: evidencePresent(true),
                resolvedUrl: evidencePresent(mustUrl("git+https://github.com/org/repo.git")),
              }),
            ),
            makePair(
              makeEntry({ locator: "node_modules/b", effectiveName: evidencePresent("b"), sourceKind: evidencePresent("tarball") }),
              makeEntry({ locator: "node_modules/b", effectiveName: evidencePresent("b"), sourceKind: evidencePresent("git") }),
            ),
          ],
          ambiguousGroups: [
            {
              effectiveName: "amb",
              removed: [],
              added: [makeEntry({ locator: "node_modules/amb", sourceKind: evidencePresent("git") })],
              tupleConserved: false,
            },
          ],
        }),
        makeLock({
          file: "pnpm-lock.yaml",
          format: "pnpm-v9",
          modified: [
            makePair(
              makeEntry({ locator: "p@1.0.0", effectiveName: evidencePresent("p"), sourceKind: evidencePresent("registry") }),
              makeEntry({
                locator: "p@1.0.0",
                effectiveName: evidencePresent("p"),
                sourceKind: evidencePresent("git"),
                gitHosted: evidencePresent(true),
              }),
            ),
          ],
        }),
      ],
    });

    const findings = evaluateLd012(cs);
    assert.equal(findings.length, 3);
    assert.equal(findings[0]!.changeKey, "pkg:node_modules/a:source-integrity");
    assert.equal(findings[0]!.after, "github.com:443/org/repo");
    assert.equal(findings[1]!.changeKey, "ambig:amb:source-git");
    assert.equal(findings[2]!.changeKey, "pkg:p@1.0.0:source-integrity");
    for (const f of findings) {
      assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
    }
  });
});

describe("LD013 (unsafe local path escape)", () => {
  it("flags all unsafe_escape cases across added, modified, and ambiguousGroups", () => {
    const posix = canonicalizeLocalPath("/etc/passwd");
    const unc = canonicalizeLocalPath("//server/share/pkg");
    const driveAbs = canonicalizeLocalPath("C:/outside/pkg");
    const driveRel = canonicalizeLocalPath("C:relative/pkg");
    const escapes = canonicalizeLocalPath("../../outside", "sub");
    const doubleEnc = canonicalizeLocalPath("%252e%252e/outside");
    const safe = canonicalizeLocalPath("./packages/a", "apps/web");

    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "package-lock.json",
          format: "npm-v3",
          added: [
            makeEntry({ locator: "node_modules/p1", localPath: evidencePresent(posix), sourceKind: evidencePresent("directory") }),
            makeEntry({ locator: "node_modules/p2", localPath: evidencePresent(unc), sourceKind: evidencePresent("directory") }),
            makeEntry({ locator: "node_modules/p3", localPath: evidencePresent(driveAbs), sourceKind: evidencePresent("directory") }),
            makeEntry({ locator: "node_modules/safe", localPath: evidencePresent(safe), sourceKind: evidencePresent("directory") }),
          ],
          modified: [
            makePair(
              makeEntry({ locator: "node_modules/p4", localPath: evidencePresent(driveRel), sourceKind: evidencePresent("directory") }),
              makeEntry({ locator: "node_modules/p4", localPath: evidencePresent(driveRel), sourceKind: evidencePresent("directory") }),
            ),
            makePair(
              makeEntry({ locator: "node_modules/p5", sourceKind: evidencePresent("registry") }),
              makeEntry({ locator: "node_modules/p5", localPath: evidencePresent(escapes), sourceKind: evidencePresent("directory") }),
            ),
          ],
          ambiguousGroups: [
            {
              effectiveName: "enc",
              removed: [],
              added: [
                makeEntry({
                  locator: "node_modules/enc",
                  effectiveName: evidencePresent("enc"),
                  localPath: evidencePresent(doubleEnc),
                  sourceKind: evidencePresent("directory"),
                }),
              ],
              tupleConserved: false,
            },
          ],
        }),
      ],
    });

    const findings = evaluateLd013(cs);
    assert.equal(findings.length, 6);
    for (const f of findings) {
      assert.equal(f.severity, "critical");
      assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
      assert.equal(f.after?.startsWith("unsafe_escape:"), true);
    }
    const reasons = findings.map((f) => f.after).sort();
    assert.deepEqual(reasons, [
      "unsafe_escape:double_encoded_escape",
      "unsafe_escape:escapes_repo_root",
      "unsafe_escape:posix_absolute",
      "unsafe_escape:unc_path",
      "unsafe_escape:windows_drive_absolute",
      "unsafe_escape:windows_drive_relative",
    ]);
  });
});

describe("LD014 (http:// URL new or changed)", () => {
  it("flags lock added, modified, ambiguous, and npmrc HTTP URLs without leaking query secrets", () => {
    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "package-lock.json",
          format: "npm-v3",
          added: [
            makeEntry({
              locator: "node_modules/add-http",
              effectiveName: evidencePresent("add-http"),
              sourceKind: evidencePresent("tarball"),
              resolvedUrl: evidencePresent(mustUrl("http://files.example.com/a.tgz?tok=SECRET_LD014_A")),
            }),
            makeEntry({
              locator: "node_modules/add-https",
              effectiveName: evidencePresent("add-https"),
              sourceKind: evidencePresent("tarball"),
              resolvedUrl: evidencePresent(mustUrl("https://files.example.com/b.tgz")),
            }),
          ],
          modified: [
            makePair(
              makeEntry({
                locator: "node_modules/same-http",
                resolvedUrl: evidencePresent(mustUrl("http://files.example.com/same.tgz?k=v")),
              }),
              makeEntry({
                locator: "node_modules/same-http",
                resolvedUrl: evidencePresent(mustUrl("http://files.example.com/same.tgz?k=v")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "node_modules/downgraded",
                resolvedUrl: evidencePresent(mustUrl("https://files.example.com/d.tgz")),
              }),
              makeEntry({
                locator: "node_modules/downgraded",
                resolvedUrl: evidencePresent(mustUrl("http://files.example.com/d.tgz?tok=SECRET_LD014_B")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "node_modules/query-changed",
                resolvedUrl: evidencePresent(mustUrl("http://files.example.com/q.tgz?tok=OLD_SECRET")),
              }),
              makeEntry({
                locator: "node_modules/query-changed",
                resolvedUrl: evidencePresent(mustUrl("http://files.example.com/q.tgz?tok=NEW_SECRET")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "node_modules/from-unknown",
                resolvedUrl: evidenceUnknown("UNTRUSTED_LD014"),
              }),
              makeEntry({
                locator: "node_modules/from-unknown",
                resolvedUrl: evidencePresent(mustUrl("http://files.example.com/u.tgz")),
              }),
            ),
          ],
          ambiguousGroups: [
            {
              effectiveName: "amb-http",
              removed: [],
              added: [
                makeEntry({
                  locator: "node_modules/amb-http",
                  resolvedUrl: evidencePresent(mustUrl("http://files.example.com/amb.tgz")),
                }),
              ],
              tupleConserved: false,
            },
          ],
        }),
      ],
      policies: [
        makeNpmrcPolicy(
          makeNpmrcSnapshot({
            defaultRegistry: evidencePresent(mustUrl("https://registry.npmjs.org/")),
            scopedRegistries: evidencePresent({
              "@same": mustUrl("http://corp.example.com/"),
              "@unk": mustUrl("http://corp.example.com/"),
            }),
          }),
          makeNpmrcSnapshot({
            defaultRegistry: evidencePresent(mustUrl("http://corp.example.com/?auth=SECRET_LD014_C")),
            scopedRegistries: evidencePresent({
              "@same": mustUrl("http://corp.example.com/"),
              "@new": mustUrl("http://scope.example.com/?auth=SECRET_LD014_D"),
            }),
          }),
        ),
        makeNpmrcPolicy(
          makeNpmrcSnapshot({
            defaultRegistry: evidenceUnknown("UNTRUSTED_POLICY_LD014"),
          }),
          makeNpmrcSnapshot({
            defaultRegistry: evidencePresent(mustUrl("http://skipped.example.com/")),
          }),
          "diff",
          "packages/a/.npmrc",
        ),
      ],
    });

    const findings = evaluateLd014(cs);
    assert.equal(findings.length, 7);
    assertNoSentinelLeak(findings, "SECRET_LD014_A");
    assertNoSentinelLeak(findings, "SECRET_LD014_B");
    assertNoSentinelLeak(findings, "OLD_SECRET");
    assertNoSentinelLeak(findings, "NEW_SECRET");
    assertNoSentinelLeak(findings, "SECRET_LD014_C");
    assertNoSentinelLeak(findings, "SECRET_LD014_D");
    assertNoSentinelLeak(findings, "UNTRUSTED_LD014");
    assertNoSentinelLeak(findings, "UNTRUSTED_POLICY_LD014");
    for (const f of findings) {
      assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
    }
    const queryFinding = findings.find((f) => f.entryKey === "node_modules/query-changed");
    assert.ok(queryFinding);
    assert.equal(queryFinding.message.includes("redacted"), true);
    const policyKeys = findings.filter((f) => f.file === ".npmrc").map((f) => f.entryKey).sort();
    assert.deepEqual(policyKeys, ["@new:registry", "registry"]);
  });
});

describe("LD015 (.npmrc registry matrix)", () => {
  it("handles diff, baseline, deleted, unknown skipping, and HTTPS-only allowHostTarget", () => {
    const cs = makeChangeSet({
      policies: [
        makeNpmrcPolicy(
          makeNpmrcSnapshot({
            defaultRegistry: evidencePresent(mustUrl("https://custom-a.example.com/")),
            scopedRegistries: evidencePresent({
              "@keep": mustUrl("https://keep.example.com/"),
              "@changed": mustUrl("https://old-scope.example.com/"),
              "@removed": mustUrl("https://old-rem.example.com/"),
              "@def-rem": mustUrl("https://registry.npmjs.org"),
            }),
          }),
          makeNpmrcSnapshot({
            defaultRegistry: evidencePresent(mustUrl("https://custom-b.example.com/?k=SECRET_LD015_1")),
            scopedRegistries: evidencePresent({
              "@keep": mustUrl("https://keep.example.com/"),
              "@changed": mustUrl("http://new-scope.example.com/"),
              "@added": mustUrl("https://new-add.example.com/"),
              "@def-add": mustUrl("https://registry.npmjs.org/"),
            }),
          }),
          "diff",
          ".npmrc",
        ),
        makeNpmrcPolicy(
          makeNpmrcSnapshot({
            defaultRegistry: evidencePresent(mustUrl("https://deleted-reg.example.com/")),
            scopedRegistries: evidencePresent({
              "@del": mustUrl("https://deleted-scope.example.com/"),
            }),
          }),
          makeNpmrcSnapshot(),
          "deleted",
          "apps/a/.npmrc",
        ),
        makeNpmrcPolicy(
          makeNpmrcSnapshot({
            defaultRegistry: evidenceUnknown("UNTRUSTED_LD015"),
            scopedRegistries: evidenceUnknown("UNTRUSTED_LD015_MAP"),
          }),
          makeNpmrcSnapshot({
            defaultRegistry: evidencePresent(mustUrl("https://evil.example.com/")),
            scopedRegistries: evidencePresent({ "@x": mustUrl("https://evil.example.com/") }),
          }),
          "diff",
          "apps/unk/.npmrc",
        ),
      ],
    });

    const findings = evaluateLd015(cs);
    assertNoSentinelLeak(findings, "SECRET_LD015_1");
    assertNoSentinelLeak(findings, "UNTRUSTED_LD015");
    assertNoSentinelLeak(findings, "UNTRUSTED_LD015_MAP");

    const byKey = new Map(findings.map((f) => [`${f.file}:${f.entryKey}`, f]));
    assert.equal(findings.length, 6);

    assert.equal(byKey.get(".npmrc:registry")?.allowHostTarget, "custom-b.example.com:443");
    assert.equal(byKey.get(".npmrc:registry")?.action.includes("--allow-host"), true);
    assert.equal(byKey.get(".npmrc:@added:registry")?.allowHostTarget, "new-add.example.com:443");
    assert.equal(byKey.get(".npmrc:@added:registry")?.action.includes("--allow-host"), true);
    assert.equal(Object.hasOwn(byKey.get(".npmrc:@changed:registry")!, "allowHostTarget"), false);
    assert.equal(byKey.get(".npmrc:@changed:registry")?.action.includes("--allow-host"), false);
    assert.equal(Object.hasOwn(byKey.get(".npmrc:@removed:registry")!, "allowHostTarget"), false);
    assert.equal(byKey.get(".npmrc:@removed:registry")?.action.includes("--allow-host"), false);
    assert.equal(Object.hasOwn(byKey.get("apps/a/.npmrc:registry")!, "allowHostTarget"), false);
    assert.equal(byKey.get("apps/a/.npmrc:registry")?.action.includes("--allow-host"), false);
    assert.equal(Object.hasOwn(byKey.get("apps/a/.npmrc:@del:registry")!, "allowHostTarget"), false);
    assert.equal(byKey.get("apps/a/.npmrc:@del:registry")?.action.includes("--allow-host"), false);
  });
});

describe("LD016 (new non-registry git/tarball)", () => {
  it("sets allowHostTarget ONLY for non-gitHosted HTTPS tarballs", () => {
    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "pnpm-lock.yaml",
          format: "pnpm-v9",
          changeKind: "baseline",
          added: [
            makeEntry({
              locator: "plain-https@1.0.0",
              effectiveName: evidencePresent("plain-https"),
              sourceKind: evidencePresent("tarball"),
              gitHosted: evidencePresent(false),
              resolvedUrl: evidencePresent(mustUrl("https://tarballs.example.com/p.tgz?tok=SECRET_LD016")),
            }),
            makeEntry({
              locator: "plain-http@1.0.0",
              effectiveName: evidencePresent("plain-http"),
              sourceKind: evidencePresent("tarball"),
              gitHosted: evidencePresent(false),
              resolvedUrl: evidencePresent(mustUrl("http://tarballs.example.com/p.tgz")),
            }),
            makeEntry({
              locator: "git-flag-tarball@1.0.0",
              effectiveName: evidencePresent("git-flag-tarball"),
              sourceKind: evidencePresent("tarball"),
              gitHosted: evidencePresent(true),
              resolvedUrl: evidencePresent(mustUrl("https://tarballs.example.com/g.tgz", true)),
            }),
            makeEntry({
              locator: "codeload-tarball@1.0.0",
              effectiveName: evidencePresent("codeload-tarball"),
              sourceKind: evidencePresent("tarball"),
              gitHosted: evidencePresent(false),
              resolvedUrl: evidencePresent(mustUrl("https://codeload.github.com/org/repo/tar.gz/main")),
            }),
            makeEntry({
              locator: "unknown-githosted@1.0.0",
              effectiveName: evidencePresent("unknown-githosted"),
              sourceKind: evidencePresent("tarball"),
              gitHosted: evidenceUnknown("UNTRUSTED_LD016"),
              resolvedUrl: evidencePresent(mustUrl("https://tarballs.example.com/u.tgz")),
            }),
            makeEntry({
              locator: "git-src@1.0.0",
              effectiveName: evidencePresent("git-src"),
              sourceKind: evidencePresent("git"),
              gitHosted: evidencePresent(true),
              resolvedUrl: evidencePresent(mustUrl("git+https://github.com/org/repo.git")),
            }),
            makeEntry({
              locator: "registry-src@1.0.0",
              effectiveName: evidencePresent("registry-src"),
              sourceKind: evidencePresent("registry"),
            }),
          ],
        }),
      ],
    });

    const findings = evaluateLd016(cs);
    assert.equal(findings.length, 6);
    assertNoSentinelLeak(findings, "SECRET_LD016");
    assertNoSentinelLeak(findings, "UNTRUSTED_LD016");

    const bySubject = new Map(findings.map((f) => [f.subject, f]));
    assert.equal(bySubject.get("plain-https")?.allowHostTarget, "tarballs.example.com:443");
    assert.equal(bySubject.get("plain-https")?.action.includes("--allow-host"), true);
    assert.equal(Object.hasOwn(bySubject.get("plain-http")!, "allowHostTarget"), false);
    assert.equal(bySubject.get("plain-http")?.action.includes("--allow-host"), false);
    assert.equal(Object.hasOwn(bySubject.get("git-flag-tarball")!, "allowHostTarget"), false);
    assert.equal(bySubject.get("git-flag-tarball")?.action.includes("--allow-host"), false);
    assert.equal(Object.hasOwn(bySubject.get("codeload-tarball")!, "allowHostTarget"), false);
    assert.equal(bySubject.get("codeload-tarball")?.action.includes("--allow-host"), false);
    assert.equal(Object.hasOwn(bySubject.get("unknown-githosted")!, "allowHostTarget"), false);
    assert.equal(bySubject.get("unknown-githosted")?.action.includes("--allow-host"), false);
    assert.equal(Object.hasOwn(bySubject.get("git-src")!, "allowHostTarget"), false);
    assert.equal(bySubject.get("git-src")?.action.includes("--allow-host"), false);
  });
});

describe("LD019 CRIT-4 (source/URL integrity anomalies)", () => {
  it("combines (a), (b), (c) into a single finding per modified package and redacts query secrets", () => {
    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "package-lock.json",
          format: "npm-v3",
          added: [
            makeEntry({
              locator: "node_modules/mismatch-add",
              effectiveName: evidencePresent("mismatch-add"),
              sourceKind: evidencePresent("registry"),
              resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/other-pkg/-/other-pkg-1.0.0.tgz")),
            }),
          ],
          modified: [
            makePair(
              makeEntry({
                locator: "node_modules/combo",
                effectiveName: evidencePresent("combo"),
                version: evidencePresent("1.0.0"),
                sourceKind: evidencePresent("registry"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/combo/-/combo-1.0.0.tgz?sig=OLD_SECRET_19")),
              }),
              makeEntry({
                locator: "node_modules/combo",
                effectiveName: evidencePresent("combo"),
                version: evidencePresent("1.0.0"),
                sourceKind: evidencePresent("tarball"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/custom/path.tgz?sig=NEW_SECRET_19")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "node_modules/only-query",
                effectiveName: evidencePresent("only-query"),
                version: evidencePresent("2.0.0"),
                sourceKind: evidencePresent("registry"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/only-query/-/only-query-2.0.0.tgz?tok=AAA_SECRET")),
              }),
              makeEntry({
                locator: "node_modules/only-query",
                effectiveName: evidencePresent("only-query"),
                version: evidencePresent("2.0.0"),
                sourceKind: evidencePresent("registry"),
                resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/only-query/-/only-query-2.0.0.tgz?tok=BBB_SECRET")),
              }),
            ),
          ],
          ambiguousGroups: [
            {
              effectiveName: "amb-tb",
              removed: [],
              added: [
                makeEntry({
                  locator: "node_modules/amb-tb",
                  effectiveName: evidencePresent("amb-tb"),
                  sourceKind: evidencePresent("tarball"),
                  resolvedUrl: evidencePresent(mustUrl("https://custom.example.com/pkg.tgz")),
                }),
              ],
              tupleConserved: false,
            },
            {
              effectiveName: "amb-mismatch",
              removed: [],
              added: [
                makeEntry({
                  locator: "node_modules/amb-mismatch",
                  effectiveName: evidencePresent("amb-mismatch"),
                  sourceKind: evidencePresent("registry"),
                  resolvedUrl: evidencePresent(mustUrl("https://registry.npmjs.org/spoof/-/spoof-1.0.0.tgz")),
                }),
              ],
              tupleConserved: false,
            },
          ],
        }),
      ],
    });

    const findings = evaluateLd019(cs);
    assert.equal(findings.length, 5);
    assertNoSentinelLeak(findings, "OLD_SECRET_19");
    assertNoSentinelLeak(findings, "NEW_SECRET_19");
    assertNoSentinelLeak(findings, "AAA_SECRET");
    assertNoSentinelLeak(findings, "BBB_SECRET");

    const combo = findings.find((f) => f.entryKey === "node_modules/combo");
    assert.ok(combo);
    assert.equal(combo.changeKey, "pkg:node_modules/combo:source-integrity");
    assert.equal(combo.message.includes("; "), true);
    assert.equal(Object.hasOwn(combo, "allowHostTarget"), false);

    const onlyQuery = findings.find((f) => f.entryKey === "node_modules/only-query");
    assert.ok(onlyQuery);
    assert.equal(onlyQuery.message.includes("redacted"), true);
  });

  it("enforces P4-07 case-insensitive GitHub vs case-sensitive custom git host on LD019(d)", () => {
    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "pnpm-lock.yaml",
          format: "pnpm-v9",
          modified: [
            makePair(
              makeEntry({
                locator: "gh@1.0.0",
                effectiveName: evidencePresent("gh"),
                version: evidencePresent("1.0.0"),
                sourceKind: evidencePresent("git"),
                gitHosted: evidencePresent(true),
                resolvedUrl: evidencePresent(mustUrl("git+https://github.com/Org/Repo.git")),
              }),
              makeEntry({
                locator: "gh@1.0.0",
                effectiveName: evidencePresent("gh"),
                version: evidencePresent("2.0.0"),
                sourceKind: evidencePresent("git"),
                gitHosted: evidencePresent(true),
                resolvedUrl: evidencePresent(mustUrl("git+https://github.com/org/repo.git")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "custom@1.0.0",
                effectiveName: evidencePresent("custom"),
                version: evidencePresent("1.0.0"),
                sourceKind: evidencePresent("git"),
                gitHosted: evidencePresent(true),
                resolvedUrl: evidencePresent(mustUrl("git+https://git.corp.example/Team/Lib.git")),
              }),
              makeEntry({
                locator: "custom@1.0.0",
                effectiveName: evidencePresent("custom"),
                version: evidencePresent("2.0.0"),
                sourceKind: evidencePresent("git"),
                gitHosted: evidencePresent(true),
                resolvedUrl: evidencePresent(mustUrl("git+https://git.corp.example/team/lib.git")),
              }),
            ),
            makePair(
              makeEntry({
                locator: "moved@1.0.0",
                effectiveName: evidencePresent("moved"),
                version: evidencePresent("1.0.0"),
                sourceKind: evidencePresent("git"),
                gitHosted: evidencePresent(true),
                resolvedUrl: evidencePresent(mustUrl("git+https://github.com/org/good.git")),
              }),
              makeEntry({
                locator: "moved@1.0.0",
                effectiveName: evidencePresent("moved"),
                version: evidencePresent("2.0.0"),
                sourceKind: evidencePresent("git"),
                gitHosted: evidencePresent(true),
                resolvedUrl: evidencePresent(mustUrl("git+https://github.com/other/fork.git")),
              }),
            ),
          ],
        }),
      ],
    });

    const findings = evaluateLd019(cs);
    assert.deepEqual(
      findings.map((f) => f.subject),
      ["custom", "moved"],
    );
    assert.equal(findings[0]!.before, "git.corp.example:443/Team/Lib");
    assert.equal(findings[0]!.after, "git.corp.example:443/team/lib");
    assert.equal(findings[1]!.before, "github.com:443/org/good");
    assert.equal(findings[1]!.after, "github.com:443/other/fork");
  });
});

describe("LD023 CRIT-5 (external -> within-repo directory)", () => {
  it("flags within-repo switch with shared changeKey and skips unsafe_escape", () => {
    const within = canonicalizeLocalPath("./packages/local", "apps/web");
    const escape = canonicalizeLocalPath("/etc/passwd");

    const cs = makeChangeSet({
      locks: [
        makeLock({
          file: "package-lock.json",
          format: "npm-v3",
          modified: [
            makePair(
              makeEntry({ locator: "node_modules/a", effectiveName: evidencePresent("a"), sourceKind: evidencePresent("registry") }),
              makeEntry({
                locator: "node_modules/a",
                effectiveName: evidencePresent("a"),
                sourceKind: evidencePresent("directory"),
                localPath: evidencePresent(within),
              }),
            ),
            makePair(
              makeEntry({ locator: "node_modules/b", effectiveName: evidencePresent("b"), sourceKind: evidencePresent("tarball") }),
              makeEntry({
                locator: "node_modules/b",
                effectiveName: evidencePresent("b"),
                sourceKind: evidencePresent("directory"),
                localPath: evidencePresent(escape),
              }),
            ),
          ],
          ambiguousGroups: [
            {
              effectiveName: "amb-dir",
              removed: [],
              added: [
                makeEntry({
                  locator: "node_modules/amb-dir",
                  sourceKind: evidencePresent("directory"),
                  localPath: evidencePresent(within),
                }),
                makeEntry({
                  locator: "node_modules/amb-esc",
                  sourceKind: evidencePresent("directory"),
                  localPath: evidencePresent(escape),
                }),
              ],
              tupleConserved: false,
            },
          ],
        }),
      ],
    });

    const findings = evaluateLd023(cs);
    assert.equal(findings.length, 2);
    assert.equal(findings[0]!.changeKey, "pkg:node_modules/a:source-integrity");
    assert.equal(findings[0]!.after, "apps/web/packages/local");
    assert.equal(findings[1]!.changeKey, "ambig:amb-dir:source-directory");
    assert.equal(findings[1]!.after, "1 directory");
    for (const f of findings) {
      assert.equal(Object.hasOwn(f, "allowHostTarget"), false);
    }
  });
});

describe("evaluateSourceRules determinism", () => {
  it("produces identical sorted output regardless of input ordering", () => {
    const lockA = makeLock({
      file: "package-lock.json",
      format: "npm-v3",
      added: [
        makeEntry({
          locator: "node_modules/escape",
          effectiveName: evidencePresent("escape"),
          sourceKind: evidencePresent("directory"),
          localPath: evidencePresent(canonicalizeLocalPath("/tmp/x")),
        }),
        makeEntry({
          locator: "node_modules/http-add",
          effectiveName: evidencePresent("http-add"),
          sourceKind: evidencePresent("tarball"),
          resolvedUrl: evidencePresent(mustUrl("http://example.com/a.tgz")),
        }),
      ],
    });
    const lockB = makeLock({
      file: "pnpm-lock.yaml",
      format: "pnpm-v9",
      modified: [
        makePair(
          makeEntry({ locator: "z@1.0.0", effectiveName: evidencePresent("z"), sourceKind: evidencePresent("registry") }),
          makeEntry({ locator: "z@1.0.0", effectiveName: evidencePresent("z"), sourceKind: evidencePresent("git") }),
        ),
      ],
    });

    const r1 = evaluateSourceRules(makeChangeSet({ locks: [lockA, lockB] }));
    const r2 = evaluateSourceRules(
      makeChangeSet({
        locks: [
          lockB,
          {
            ...lockA,
            added: [...lockA.added].reverse(),
          },
        ],
      }),
    );

    assert.deepEqual(r1, r2);
    assert.equal(JSON.stringify(r1), JSON.stringify(r2));
    assert.equal(r1[0]!.ruleId, "LD013");
    assert.equal(r1[0]!.severity, "critical");
  });
});

function assertNoPublicSentinelLeak(findings: readonly CandidateFinding[], sentinel: string): void {
  for (const f of findings) {
    for (const field of [f.subject, f.entryKey, f.before, f.after, f.message, f.action]) {
      if (field !== null) {
        assert.equal(
          field.includes(sentinel),
          false,
          `Sentinel ${sentinel} leaked in public field for ${f.ruleId}: ${field}`,
        );
      }
    }
  }
}

describe("adapter-backed URL-bearing pnpm locator redaction", () => {
  const cases = [
    {
      label: "keyed query secret",
      locator: "x@https://example.org/a.tgz?token=MARKER",
      sentinel: "MARKER",
      httpsTarball: "https://example.org/a.tgz?token=MARKER",
      httpTarball: "http://example.org/a.tgz?token=MARKER",
      mismatchTarball: "https://registry.npmjs.org/other/-/other-1.0.0.tgz?token=MARKER",
    },
    {
      label: "opaque query secret",
      locator: "x@https://example.org/a.tgz?OPAQUE_MARKER",
      sentinel: "OPAQUE_MARKER",
      httpsTarball: "https://example.org/a.tgz?OPAQUE_MARKER",
      httpTarball: "http://example.org/a.tgz?OPAQUE_MARKER",
      mismatchTarball: "https://registry.npmjs.org/other/-/other-1.0.0.tgz?OPAQUE_MARKER",
    },
  ] as const;

  for (const tc of cases) {
    it(`redacts ${tc.label} across public fields in LD011, LD012, LD014, LD016, LD019`, () => {
      const sri = "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
      const commit = "0123456789abcdef0123456789abcdef01234567";

      const mkPnpm = (packagesBlock: string): string =>
        `lockfileVersion: '9.0'\npackages:\n${packagesBlock}\n`;

      const buildFromPair = (baseText: string | null, headText: string): ChangeSet => {
        const delta = normalizePnpmPair("pnpm-lock.yaml", baseText, headText);
        // Exercise diffLockDelta directly as well as buildChangeSet
        const lockSet = diffLockDelta(delta);
        assert.equal(lockSet.format, "pnpm-v9");
        return buildChangeSet({ lockDeltas: [delta], policyDeltas: [], files: [] });
      };

      // LD011: registry -> tarball at same URL-bearing locator
      const ld011Findings = evaluateLd011(
        buildFromPair(
          mkPnpm(`  '${tc.locator}':\n    resolution: { integrity: ${sri} }`),
          mkPnpm(`  '${tc.locator}':\n    resolution: { tarball: '${tc.httpsTarball}' }`),
        ),
      );
      assert.equal(ld011Findings.length, 1);
      assert.equal(ld011Findings[0]!.changeKey, `pkg:${tc.locator}:source-host`);
      assertNoPublicSentinelLeak(ld011Findings, tc.sentinel);

      // LD012: registry -> git at same URL-bearing locator
      const ld012Findings = evaluateLd012(
        buildFromPair(
          mkPnpm(`  '${tc.locator}':\n    resolution: { integrity: ${sri} }`),
          mkPnpm(
            `  '${tc.locator}':\n    resolution: { type: git, repo: 'https://github.com/org/repo.git', commit: '${commit}' }`,
          ),
        ),
      );
      assert.equal(ld012Findings.length, 1);
      assert.equal(ld012Findings[0]!.changeKey, `pkg:${tc.locator}:source-integrity`);
      assertNoPublicSentinelLeak(ld012Findings, tc.sentinel);

      // LD014: added HTTP tarball with URL-bearing locator
      const ld014Findings = evaluateLd014(
        buildFromPair(
          mkPnpm(`  'dummy@1.0.0':\n    resolution: { integrity: ${sri} }`),
          mkPnpm(
            `  'dummy@1.0.0':\n    resolution: { integrity: ${sri} }\n  '${tc.locator}':\n    resolution: { tarball: '${tc.httpTarball}' }`,
          ),
        ),
      );
      assert.equal(ld014Findings.length, 1);
      assert.equal(ld014Findings[0]!.changeKey, `pkg:${tc.locator}:http`);
      assertNoPublicSentinelLeak(ld014Findings, tc.sentinel);

      // LD016: added non-registry HTTPS tarball with URL-bearing locator
      const ld016Findings = evaluateLd016(
        buildFromPair(
          mkPnpm(`  'dummy@1.0.0':\n    resolution: { integrity: ${sri} }`),
          mkPnpm(
            `  'dummy@1.0.0':\n    resolution: { integrity: ${sri} }\n  '${tc.locator}':\n    resolution: { tarball: '${tc.httpsTarball}' }`,
          ),
        ),
      );
      assert.equal(ld016Findings.length, 1);
      assert.equal(ld016Findings[0]!.changeKey, `pkg:${tc.locator}:new-non-registry`);
      assertNoPublicSentinelLeak(ld016Findings, tc.sentinel);

      // LD019: added mismatched standard registry tarball with URL-bearing locator
      const ld019Findings = evaluateLd019(
        buildFromPair(
          mkPnpm(`  'dummy@1.0.0':\n    resolution: { integrity: ${sri} }`),
          mkPnpm(
            `  'dummy@1.0.0':\n    resolution: { integrity: ${sri} }\n  '${tc.locator}':\n    resolution: { tarball: '${tc.mismatchTarball}' }`,
          ),
        ),
      );
      assert.equal(ld019Findings.length, 1);
      assert.equal(ld019Findings[0]!.changeKey, `pkg:${tc.locator}:source-integrity`);
      assertNoPublicSentinelLeak(ld019Findings, tc.sentinel);
    });
  }
});
