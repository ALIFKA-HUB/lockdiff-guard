import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { normalizePolicyPair } from "../../src/adapters/policy.js";
import { compareCodePoint } from "../../src/core/canonical.js";
import { buildChangeSet } from "../../src/core/diff.js";
import {
  SEVERITY_RANK,
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  type CandidateFinding,
  type ChangeSet,
  type NpmrcPolicySnapshot,
  type PackageJsonPolicySnapshot,
  type PnpmWorkspacePolicySnapshot,
  type PolicyDelta,
} from "../../src/core/model.js";
import {
  LD004_RULE,
  LD005_RULE,
  LD006_RULE,
  LD007_RULE,
  LD008_RULE,
  LD009_RULE,
  POLICY_RULES,
  evaluateLd004,
  evaluateLd005,
  evaluateLd006,
  evaluateLd007,
  evaluateLd008,
  evaluateLd009,
  evaluatePolicyRules,
} from "../../src/rules/policy.js";

const FIXTURE_ALLOW_SCRIPTS_PATH = path.join(
  process.cwd(),
  "tests",
  "fixtures",
  "policy",
  "npm-allow-scripts.json",
);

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

function makeChangeSet(policies: readonly PolicyDelta[]): ChangeSet {
  return {
    locks: [],
    policies,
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

describe("rules/policy exports", () => {
  it("exports frozen rule definitions and POLICY_RULES catalog", () => {
    for (const rule of [
      LD004_RULE,
      LD005_RULE,
      LD006_RULE,
      LD007_RULE,
      LD008_RULE,
      LD009_RULE,
    ]) {
      assert.equal(Object.isFrozen(rule), true);
    }
    assert.equal(Object.isFrozen(POLICY_RULES), true);
    assert.deepEqual(
      POLICY_RULES.map((r) => [r.id, r.severity]),
      [
        ["LD004", "high"],
        ["LD005", "high"],
        ["LD006", "critical"],
        ["LD007", "high"],
        ["LD008", "high"],
        ["LD009", "medium"],
      ],
    );
  });
});

function assertNoMarkerInPublicFields(
  findings: readonly CandidateFinding[],
  marker: string,
): void {
  for (const f of findings) {
    for (const field of [
      f.subject,
      f.entryKey,
      f.before ?? "",
      f.after ?? "",
      f.message,
      f.action,
    ]) {
      assert.equal(field.includes(marker), false, `Marker "${marker}" leaked in ${f.ruleId}: ${field}`);
    }
  }
}

describe("LD004: pnpm allowBuilds & onlyBuiltDependencies", () => {
  it("fires for allowBuilds {absent, false} -> true and skips {true, string} -> true and non-true heads", () => {
    const baseBuilds = Object.create(null) as Record<string, boolean | string>;
    baseBuilds["already"] = true;
    baseBuilds["flipped"] = false;
    baseBuilds["warned"] = "warn";

    const headBuilds = Object.create(null) as Record<string, boolean | string>;
    headBuilds["already"] = true;
    headBuilds["added"] = true;
    headBuilds["flipped"] = true;
    headBuilds["warned"] = true;
    headBuilds["kept-false"] = false;
    headBuilds["kept-warn"] = "warn";

    const policy: PolicyDelta = {
      file: "pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "diff",
      base: { ...emptyPnpmWs(), allowBuilds: evidencePresent(baseBuilds) },
      head: { ...emptyPnpmWs(), allowBuilds: evidencePresent(headBuilds) },
      diagnostics: [],
    };

    const findings = evaluateLd004(makeChangeSet([policy]));
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => [f.ruleId, f.severity, f.subject, f.changeKey, f.before, f.after]),
      [
        ["LD004", "high", "added", "policy:pnpm-builds:added", "absent", "true"],
        ["LD004", "high", "flipped", "policy:pnpm-builds:flipped", "false", "true"],
      ],
    );
  });

  it("adapter-backed: skips string base URL -> true in allowBuilds without leaking marker", () => {
    const marker = "ALLOWBUILDS_BASE_MARKER_123";
    const baseYaml = [
      "allowBuilds:",
      `  pkg-url: 'https://example.org/a?token=${marker}'`,
      "  pkg-warn: warn",
    ].join("\n");
    const headYaml = [
      "allowBuilds:",
      "  pkg-url: true",
      "  pkg-warn: true",
    ].join("\n");

    const delta = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", baseYaml, headYaml);
    const findings = evaluateLd004(makeChangeSet([delta]));
    assert.deepEqual(findings, []);
    assert.equal(JSON.stringify(findings).includes(marker), false);
  });

  it("redacts URL, opaque-query, and malformed-URL keys in LD004 public fields", () => {
    const secret = "LD004_URL_SECRET_MARKER";
    const userSecret = "LD004_USER_MARKER";
    const policy: PolicyDelta = {
      file: "pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "baseline",
      base: emptyPnpmWs(),
      head: {
        ...emptyPnpmWs(),
        allowBuilds: evidencePresent({
          [`https://${userSecret}@evil.example/a.tgz?token=${secret}`]: true,
          [`https://evil.example/b.tgz?${secret}`]: true,
          [`https://[bad?token=${secret}`]: true,
        }),
        onlyBuiltDependencies: evidencePresent([
          `x@https://evil.example/c.tgz?token=${secret}`,
          `y@github:${userSecret}@org/repo?token=${secret}#deadbeef`,
        ]),
      },
      diagnostics: [],
    };

    const findings = evaluateLd004(makeChangeSet([policy]));
    assertCleanFindings(findings);
    assert.equal(findings.length, 5);
    assertNoMarkerInPublicFields(findings, secret);
    assertNoMarkerInPublicFields(findings, userSecret);
    assert.ok(findings.some((f) => f.subject === "https://evil.example/a.tgz?token=<redacted>"));
    assert.ok(findings.some((f) => f.subject === "https://evil.example/b.tgz?<redacted>"));
    assert.ok(findings.some((f) => f.subject === "<invalid-url>"));
    assert.ok(findings.some((f) => f.subject === "x@https://evil.example/c.tgz?token=<redacted>"));
    assert.ok(findings.some((f) => f.subject === "y@github:org/repo?<redacted>"));
  });

  it("handles onlyBuiltDependencies in pnpm-workspace and package.json (deduped, baseline included)", () => {
    const wsBaseline: PolicyDelta = {
      file: "pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "baseline",
      base: emptyPnpmWs(),
      head: {
        ...emptyPnpmWs(),
        onlyBuiltDependencies: evidencePresent(["esbuild", "sharp", "esbuild"]),
      },
      diagnostics: [],
    };
    const pkgDiff: PolicyDelta = {
      file: "package.json",
      format: "package-json",
      changeKind: "diff",
      base: {
        ...emptyPkgJson(),
        pnpmOnlyBuiltDependencies: evidencePresent(["kept"]),
      },
      head: {
        ...emptyPkgJson(),
        pnpmOnlyBuiltDependencies: evidencePresent(["kept", "better-sqlite3", "better-sqlite3"]),
      },
      diagnostics: [],
    };

    const findings = evaluateLd004(makeChangeSet([wsBaseline, pkgDiff]));
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => [f.file, f.subject, f.changeKey]),
      [
        ["package.json", "better-sqlite3", "policy:pnpm-only-built:better-sqlite3"],
        ["pnpm-workspace.yaml", "esbuild", "policy:pnpm-only-built:esbuild"],
        ["pnpm-workspace.yaml", "sharp", "policy:pnpm-only-built:sharp"],
      ],
    );
  });

  it("handles Object.create(null) / __proto__ safely and ignores Evidence.unknown", () => {
    const secretSentinel = "SECRET_LD004_REASON";
    const headBuilds = Object.create(null) as Record<string, boolean | string>;
    Object.defineProperty(headBuilds, "__proto__", { value: true, enumerable: true });
    Object.defineProperty(headBuilds, "toString", { value: true, enumerable: true });

    const safePolicy: PolicyDelta = {
      file: "pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "baseline",
      base: emptyPnpmWs(),
      head: {
        ...emptyPnpmWs(),
        allowBuilds: evidencePresent(headBuilds),
        onlyBuiltDependencies: evidenceUnknown(secretSentinel),
      },
      diagnostics: [],
    };

    const findings = evaluateLd004(makeChangeSet([safePolicy]));
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => f.subject),
      ["__proto__", "toString"],
    );
    assert.equal(JSON.stringify(findings).includes(secretSentinel), false);
  });

  it("skips allowBuilds when base is unknown", () => {
    const secretSentinel = "SECRET_LD004_BASE";
    const policy: PolicyDelta = {
      file: "pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "diff",
      base: { ...emptyPnpmWs(), allowBuilds: evidenceUnknown(secretSentinel) },
      head: { ...emptyPnpmWs(), allowBuilds: evidencePresent({ esbuild: true }) },
      diagnostics: [],
    };
    const findings = evaluateLd004(makeChangeSet([policy]));
    assert.deepEqual(findings, []);
    assert.equal(JSON.stringify(findings).includes(secretSentinel), false);
  });
});

describe("LD005: package.json allowScripts", () => {
  it("integration: loads tests/fixtures/policy/npm-allow-scripts.json via normalizePolicyPair + buildChangeSet", () => {
    const fixtureText = readFileSync(FIXTURE_ALLOW_SCRIPTS_PATH, "utf8");
    const policyDelta = normalizePolicyPair("package.json", "package-json", null, fixtureText);
    const changeSet = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [policyDelta],
      files: [],
    });

    const findings = evaluateLd005(changeSet);
    assertCleanFindings(findings);
    assert.equal(findings.length, 7);

    const bySubject = new Map(findings.map((f) => [f.subject, f]));
    assert.equal(bySubject.has("core-js"), false);
    assert.equal(bySubject.has("telemetry-pkg@1.0.0"), false);

    // 2 exact semver pins
    for (const pinned of ["sharp@0.33.2", "@parcel/watcher@2.5.1"]) {
      const f = bySubject.get(pinned);
      assert.ok(f, `Expected finding for ${pinned}`);
      assert.equal(f.ruleId, "LD005");
      assert.equal(f.severity, "high");
      assert.equal(f.before, "absent");
      assert.equal(f.after, "true");
      assert.equal(f.message.includes("Unpinned"), false);
    }

    // 5 unpinned/range/wildcard/git/file entries
    for (const unpinned of [
      "esbuild@0.24.0 || 0.24.2",
      "canvas",
      "@scope/native-tool@*",
      "github:example/native-addon#0123456789abcdef",
      "file:./vendor/local-addon",
    ]) {
      const f = bySubject.get(unpinned);
      assert.ok(f, `Expected finding for ${unpinned}`);
      assert.equal(f.after, "true (unpinned)");
      assert.equal(f.message.includes("Unpinned"), true);
    }
  });

  it("handles false -> true, skips true -> true, and flags scoped/prerelease pins accurately", () => {
    const delta = normalizePolicyPair(
      "package.json",
      "package-json",
      JSON.stringify({
        allowScripts: {
          "kept@1.0.0": true,
          "flipped@1.2.3-beta.1+build.4": false,
          "@scope/only": false,
        },
      }),
      JSON.stringify({
        allowScripts: {
          "kept@1.0.0": true,
          "flipped@1.2.3-beta.1+build.4": true,
          "@scope/only": true,
          "vpin@v2.0.0": true,
          "bad-range@1.0.0 || 2.0.0": true,
        },
      }),
    );

    const findings = evaluateLd005(makeChangeSet([delta]));
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => [f.subject, f.before, f.after]),
      [
        ["@scope/only", "false", "true (unpinned)"],
        ["bad-range@1.0.0 || 2.0.0", "absent", "true (unpinned)"],
        ["flipped@1.2.3-beta.1+build.4", "false", "true"],
        ["vpin@v2.0.0", "absent", "true"],
      ],
    );
  });

  it("enforces strict exact-semver boundaries via normalizePolicyPair", () => {
    const delta = normalizePolicyPair(
      "package.json",
      "package-json",
      null,
      JSON.stringify({
        allowScripts: {
          "foo@01.2.3": true,
          "foo@1.2.3-01": true,
          "foo@1.2.3-..": true,
          "foo@1.2.3+.": true,
          "foo@1.2.3-": true,
          "foo@1.2.3+": true,
          "foo@1.2.3+a+b": true,
          "foo@0.0.0": true,
          "foo@1.2.3-0.01a+build-1": true,
          "vpin@v2.0.0": true,
        },
      }),
    );

    const findings = evaluateLd005(makeChangeSet([delta]));
    assertCleanFindings(findings);
    const bySubject = new Map(findings.map((f) => [f.subject, f.after]));
    for (const unpinned of [
      "foo@01.2.3",
      "foo@1.2.3-01",
      "foo@1.2.3-..",
      "foo@1.2.3+.",
      "foo@1.2.3-",
      "foo@1.2.3+",
      "foo@1.2.3+a+b",
    ]) {
      assert.equal(bySubject.get(unpinned), "true (unpinned)", `Expected unpinned for ${unpinned}`);
    }
    for (const pinned of ["foo@0.0.0", "foo@1.2.3-0.01a+build-1", "vpin@v2.0.0"]) {
      assert.equal(bySubject.get(pinned), "true", `Expected pinned for ${pinned}`);
    }
  });

  it("redacts query tokens, opaque queries, malformed URLs, and userinfo in URL-like allowScripts keys", () => {
    const secret = "TOP_SECRET_QUERY_TOKEN_987";
    const userSecret = "USER_PASS_SECRET_654";
    const policy: PolicyDelta = {
      file: "package.json",
      format: "package-json",
      changeKind: "baseline",
      base: emptyPkgJson(),
      head: {
        ...emptyPkgJson(),
        allowScripts: evidencePresent({
          [`https://${userSecret}@evil.example/addon.tgz?token=${secret}&a=1`]: true,
          [`https://evil.example/opaque.tgz?${secret}`]: true,
          [`file:./vendor/pkg?token=${secret}`]: true,
          [`github:${userSecret}@org/repo?token=${secret}#deadbeef`]: true,
          [`https://[invalid-url?token=${secret}`]: true,
        }),
      },
      diagnostics: [],
    };

    const findings = evaluateLd005(makeChangeSet([policy]));
    assertCleanFindings(findings);
    assert.equal(findings.length, 5);
    assertNoMarkerInPublicFields(findings, secret);
    assertNoMarkerInPublicFields(findings, userSecret);
    assert.ok(findings.some((f) => f.subject === "https://evil.example/addon.tgz?a=<redacted>&token=<redacted>"));
    assert.ok(findings.some((f) => f.subject === "https://evil.example/opaque.tgz?<redacted>"));
    assert.ok(findings.some((f) => f.subject === "file:./vendor/pkg?<redacted>"));
    assert.ok(findings.some((f) => f.subject === "github:org/repo?<redacted>"));
    assert.ok(findings.some((f) => f.subject === "<invalid-url>"));
  });

  it("ignores Evidence.unknown without echoing reason", () => {
    const secret = "SECRET_LD005_REASON";
    const policy: PolicyDelta = {
      file: "package.json",
      format: "package-json",
      changeKind: "diff",
      base: { ...emptyPkgJson(), allowScripts: evidenceUnknown(secret) },
      head: { ...emptyPkgJson(), allowScripts: evidencePresent({ canvas: true }) },
      diagnostics: [],
    };
    const findings = evaluateLd005(makeChangeSet([policy]));
    assert.deepEqual(findings, []);
    assert.equal(JSON.stringify(findings).includes(secret), false);
  });
});

describe("LD006: dangerouslyAllowAllBuilds", () => {
  it("fires critical for absent -> true (baseline) and false -> true", () => {
    const cs = makeChangeSet([
      {
        file: "a/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "baseline",
        base: emptyPnpmWs(),
        head: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(true) },
        diagnostics: [],
      },
      {
        file: "b/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(false) },
        head: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(true) },
        diagnostics: [],
      },
      {
        file: "c/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(true) },
        head: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(true) },
        diagnostics: [],
      },
      {
        file: "d/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidenceUnknown("SECRET_LD006") },
        head: { ...emptyPnpmWs(), dangerouslyAllowAllBuilds: evidencePresent(true) },
        diagnostics: [],
      },
    ]);

    const findings = evaluateLd006(cs);
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => [f.ruleId, f.severity, f.file, f.before, f.after]),
      [
        ["LD006", "critical", "a/pnpm-workspace.yaml", "absent", "true"],
        ["LD006", "critical", "b/pnpm-workspace.yaml", "false", "true"],
      ],
    );
    assert.equal(JSON.stringify(findings).includes("SECRET_LD006"), false);
  });
});

describe("LD007: .npmrc ignore-scripts matrix", () => {
  it("fires for true -> false, true -> absent (diff & deleted), and absent -> false (diff & baseline)", () => {
    const cases: PolicyDelta[] = [
      {
        file: "c1/.npmrc",
        format: "npmrc",
        changeKind: "diff",
        base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
        head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
        diagnostics: [],
      },
      {
        file: "c2/.npmrc",
        format: "npmrc",
        changeKind: "diff",
        base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
        head: emptyNpmrc(),
        diagnostics: [],
      },
      {
        file: "c3/.npmrc",
        format: "npmrc",
        changeKind: "deleted",
        base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
        head: emptyNpmrc(),
        diagnostics: [],
      },
      {
        file: "c4/.npmrc",
        format: "npmrc",
        changeKind: "diff",
        base: emptyNpmrc(),
        head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
        diagnostics: [],
      },
      {
        file: "c5/.npmrc",
        format: "npmrc",
        changeKind: "baseline",
        base: emptyNpmrc(),
        head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
        diagnostics: [],
      },
      // Non-findings:
      {
        file: "n1/.npmrc",
        format: "npmrc",
        changeKind: "diff",
        base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
        head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
        diagnostics: [],
      },
      {
        file: "n2/.npmrc",
        format: "npmrc",
        changeKind: "diff",
        base: emptyNpmrc(),
        head: emptyNpmrc(),
        diagnostics: [],
      },
      {
        file: "n3/.npmrc",
        format: "npmrc",
        changeKind: "diff",
        base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
        head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
        diagnostics: [],
      },
      {
        file: "n4/.npmrc",
        format: "npmrc",
        changeKind: "baseline",
        base: emptyNpmrc(),
        head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
        diagnostics: [],
      },
      {
        file: "n5/.npmrc",
        format: "npmrc",
        changeKind: "diff",
        base: { ...emptyNpmrc(), ignoreScripts: evidenceUnknown("RAW_NPMRC_LINE_SECRET") },
        head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
        diagnostics: [],
      },
    ];

    const findings = evaluateLd007(makeChangeSet(cases));
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => [f.file, f.before, f.after]),
      [
        ["c1/.npmrc", "true", "false"],
        ["c2/.npmrc", "true", "absent"],
        ["c3/.npmrc", "true", "absent"],
        ["c4/.npmrc", "absent", "false"],
        ["c5/.npmrc", "absent", "false"],
      ],
    );
    assert.equal(JSON.stringify(findings).includes("RAW_NPMRC_LINE_SECRET"), false);
  });
});

describe("LD008: pnpm trustPolicy & trustPolicyExclude", () => {
  it("fires for added trustPolicyExclude entries and trustPolicy no-downgrade removal/change (incl. deleted)", () => {
    const cs = makeChangeSet([
      {
        file: "a/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "baseline",
        base: emptyPnpmWs(),
        head: {
          ...emptyPnpmWs(),
          trustPolicyExclude: evidencePresent(["pkg-a", "pkg-b", "pkg-a"]),
        },
        diagnostics: [],
      },
      {
        file: "b/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "deleted",
        base: { ...emptyPnpmWs(), trustPolicy: evidencePresent("no-downgrade") },
        head: emptyPnpmWs(),
        diagnostics: [],
      },
      {
        file: "c/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), trustPolicy: evidencePresent("no-downgrade") },
        head: { ...emptyPnpmWs(), trustPolicy: evidencePresent("off") },
        diagnostics: [],
      },
      {
        file: "d/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), trustPolicy: evidencePresent("no-downgrade") },
        head: { ...emptyPnpmWs(), trustPolicy: evidencePresent("no-downgrade") },
        diagnostics: [],
      },
      {
        file: "e/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), trustPolicy: evidencePresent("no-downgrade") },
        head: { ...emptyPnpmWs(), trustPolicy: evidenceUnknown("SECRET_LD008") },
        diagnostics: [],
      },
    ]);

    const findings = evaluateLd008(cs);
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => [f.file, f.subject, f.changeKey, f.before, f.after]),
      [
        ["a/pnpm-workspace.yaml", "pkg-a", "policy:pnpm-trust-exclude:pkg-a", "absent", "pkg-a"],
        ["a/pnpm-workspace.yaml", "pkg-b", "policy:pnpm-trust-exclude:pkg-b", "absent", "pkg-b"],
        [
          "b/pnpm-workspace.yaml",
          "trustPolicy",
          "policy:pnpm-trust:trustPolicy",
          "no-downgrade",
          "absent",
        ],
        [
          "c/pnpm-workspace.yaml",
          "trustPolicy",
          "policy:pnpm-trust:trustPolicy",
          "no-downgrade",
          "off",
        ],
      ],
    );
    assert.equal(JSON.stringify(findings).includes("SECRET_LD008"), false);
  });

  it("adapter-backed: trustPolicy custom value emits <custom-value> with zero marker leak", () => {
    const marker = "LD008_TRUST_POLICY_MARKER_555";
    const baseYaml = "trustPolicy: no-downgrade\n";
    const headYaml = `trustPolicy: 'https://example.org/a?token=${marker}'\n`;

    const delta = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", baseYaml, headYaml);
    const findings = evaluateLd008(makeChangeSet([delta]));
    assertCleanFindings(findings);
    assert.equal(findings.length, 1);
    assert.equal(findings[0]!.ruleId, "LD008");
    assert.equal(findings[0]!.before, "no-downgrade");
    assert.equal(findings[0]!.after, "<custom-value>");
    assertNoMarkerInPublicFields(findings, marker);
    assert.equal(JSON.stringify(findings).includes(marker), false);
  });

  it("redacts URL, opaque-query, and malformed-URL entries in trustPolicyExclude public fields", () => {
    const secret = "LD008_EXCLUDE_SECRET_MARKER";
    const policy: PolicyDelta = {
      file: "pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "baseline",
      base: emptyPnpmWs(),
      head: {
        ...emptyPnpmWs(),
        trustPolicyExclude: evidencePresent([
          `https://evil.example/a.tgz?token=${secret}`,
          `https://evil.example/b.tgz?${secret}`,
          `https://[malformed?token=${secret}`,
        ]),
      },
      diagnostics: [],
    };

    const findings = evaluateLd008(makeChangeSet([policy]));
    assertCleanFindings(findings);
    assert.equal(findings.length, 3);
    assertNoMarkerInPublicFields(findings, secret);
    assert.ok(findings.some((f) => f.subject === "https://evil.example/a.tgz?token=<redacted>"));
    assert.ok(findings.some((f) => f.subject === "https://evil.example/b.tgz?<redacted>"));
    assert.ok(findings.some((f) => f.subject === "<invalid-url>"));
  });
});

describe("LD009: pnpm minimumReleaseAge", () => {
  it("fires medium only when base > 0 and value is lowered or removed (incl. deleted)", () => {
    const cs = makeChangeSet([
      {
        file: "a/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
        head: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(60) },
        diagnostics: [],
      },
      {
        file: "b/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
        head: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(0) },
        diagnostics: [],
      },
      {
        file: "c/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "deleted",
        base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
        head: emptyPnpmWs(),
        diagnostics: [],
      },
      // Non-findings:
      {
        file: "n1/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "baseline",
        base: emptyPnpmWs(),
        head: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(0) },
        diagnostics: [],
      },
      {
        file: "n2/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(0) },
        head: emptyPnpmWs(),
        diagnostics: [],
      },
      {
        file: "n3/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
        head: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
        diagnostics: [],
      },
      {
        file: "n4/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
        head: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(2880) },
        diagnostics: [],
      },
      {
        file: "n5/pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
        head: { ...emptyPnpmWs(), minimumReleaseAge: evidenceUnknown("SECRET_LD009") },
        diagnostics: [],
      },
    ]);

    const findings = evaluateLd009(cs);
    assertCleanFindings(findings);
    assert.deepEqual(
      findings.map((f) => [f.ruleId, f.severity, f.file, f.before, f.after]),
      [
        ["LD009", "medium", "a/pnpm-workspace.yaml", "1440", "60"],
        ["LD009", "medium", "b/pnpm-workspace.yaml", "1440", "0"],
        ["LD009", "medium", "c/pnpm-workspace.yaml", "1440", "absent"],
      ],
    );
    assert.equal(JSON.stringify(findings).includes("SECRET_LD009"), false);
  });
});

describe("evaluatePolicyRules determinism", () => {
  it("sorts findings deterministically across critical, high, and medium regardless of input order", () => {
    const p1: PolicyDelta = {
      file: "pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "diff",
      base: { ...emptyPnpmWs(), minimumReleaseAge: evidencePresent(1440) },
      head: {
        ...emptyPnpmWs(),
        dangerouslyAllowAllBuilds: evidencePresent(true),
        minimumReleaseAge: evidencePresent(10),
        onlyBuiltDependencies: evidencePresent(["sharp"]),
      },
      diagnostics: [],
    };
    const p2: PolicyDelta = {
      file: ".npmrc",
      format: "npmrc",
      changeKind: "diff",
      base: { ...emptyNpmrc(), ignoreScripts: evidencePresent(true) },
      head: { ...emptyNpmrc(), ignoreScripts: evidencePresent(false) },
      diagnostics: [],
    };

    const r1 = evaluatePolicyRules(makeChangeSet([p1, p2]));
    const r2 = evaluatePolicyRules(makeChangeSet([p2, p1]));
    assertCleanFindings(r1);
    assert.deepEqual(r1, r2);
    assert.deepEqual(
      r1.map((f) => [f.severity, f.file, f.ruleId]),
      [
        ["critical", "pnpm-workspace.yaml", "LD006"],
        ["high", ".npmrc", "LD007"],
        ["high", "pnpm-workspace.yaml", "LD004"],
        ["medium", "pnpm-workspace.yaml", "LD009"],
      ],
    );
  });
});
