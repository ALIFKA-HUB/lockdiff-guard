import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { resolveCliRefs, type GitCommandRunner, type GitTargetFile } from "../../src/adapters/git.js";
import { MAX_FILE_BYTES, MAX_LOCKFILES, MAX_POLICY_FILES } from "../../src/core/limits.js";
import {
  evidenceAbsent,
  evidencePresent,
  evidenceUnsupported,
  type ChangeSet,
  type LockChangeSet,
  type NormalizedPackageEntry,
} from "../../src/core/model.js";
import {
  evaluateChangeSet,
  exitCodeForDecision,
  runScan,
  scanGitCommits,
} from "../../src/core/scan.js";

const SHA512_A = `sha512-${"A".repeat(86)}==`;
const SHA512_B = `sha512-${"B".repeat(86)}==`;
const SHA1_A = "sha1-2jmj7l5rSw0yVb/vlWAYkK/YBwk=";

function npmLock(packages: Record<string, unknown>): string {
  return JSON.stringify({
    name: "adv-app",
    lockfileVersion: 3,
    packages: {
      "": { name: "adv-app", version: "1.0.0" },
      ...packages,
    },
  });
}

function makeNpmEntry(
  locator: string,
  name: string,
  overrides: Partial<NormalizedPackageEntry> = {},
): NormalizedPackageEntry {
  return {
    locator,
    effectiveName: evidencePresent(name),
    explicitName: evidenceAbsent(),
    derivedName: evidencePresent(name),
    version: evidencePresent("1.0.0"),
    sourceKind: evidencePresent("registry"),
    resolvedUrl: evidencePresent({
      scheme: "https",
      hostname: "registry.npmjs.org",
      effectivePort: 443,
      hostPort: "registry.npmjs.org:443",
      pathQuery: `/${name}/-/${name}-1.0.0.tgz`,
      publicUrl: `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,
      registryPkg: name,
      isStandardRegistryTarball: true,
      isGitHosted: false,
      gitRepoKey: null,
    }),
    localPath: evidenceAbsent(),
    integrity: evidencePresent([{ alg: "sha512", digest: "A".repeat(86) + "==" }]),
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

function makeLockChangeSet(
  file: string,
  modified: LockChangeSet["modified"],
  added: LockChangeSet["added"] = [],
): ChangeSet {
  return {
    locks: [
      {
        file,
        format: "npm-v3",
        changeKind: "diff",
        modified,
        added,
        removed: [],
        ambiguousGroups: [],
        pnpmPatchedAdded: [],
        overridesBase: evidenceUnsupported(),
        overridesHead: evidenceUnsupported(),
        patchedDependenciesBase: evidenceUnsupported(),
        patchedDependenciesHead: evidenceUnsupported(),
        diagnostics: [],
      },
    ],
    policies: [],
    files: [{ path: file, role: "lockfile", format: "npm-v3", changeKind: "diff" }],
    diagnostics: [],
  };
}

function gitRun(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

describe("T-RULE-01 suppression-before-dedup & monotonicity", () => {
  it("keeps LD021 blocking when LD010 HTTPS host change is suppressed by allowHosts", () => {
    const base = npmLock({
      "node_modules/pkg": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/pkg/-/pkg-1.0.0.tgz",
        integrity: SHA512_A,
      },
    });
    const head = npmLock({
      "node_modules/pkg": {
        version: "1.0.0",
        resolved: "https://mirror.example.org/pkg/-/pkg-1.0.0.tgz",
        integrity: SHA1_A,
      },
    });

    const report = runScan(
      {
        targets: [
          {
            path: "package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "diff",
            baseText: base,
            headText: head,
          },
        ],
      },
      { allowHosts: ["mirror.example.org"] },
    );

    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    assert.equal(exitCodeForDecision(report.decision), 1);
    assert.equal(report.suppressions.suppressedFindingCount, 1);
    assert.deepEqual(
      report.findings.map((f) => f.ruleId),
      ["LD021"],
    );
  });

  it("merges LD019 + LD022 into LD019 and lets LD022 survive when LD019 is ignored", () => {
    const base = npmLock({
      "node_modules/pkg": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/other/-/other-1.0.0.tgz",
        integrity: SHA512_A,
      },
    });
    const head = npmLock({
      "node_modules/pkg": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/other/-/other-1.0.0.tgz",
        integrity: SHA512_B,
      },
    });
    const target: GitTargetFile = {
      path: "package-lock.json",
      role: "lockfile",
      format: "npm-v3",
      changeKind: "diff",
      baseText: base,
      headText: head,
    };

    const merged = runScan({ targets: [target] });
    assert.equal(merged.decision, "block");
    assert.equal(merged.findings.length, 1);
    assert.equal(merged.findings[0]!.ruleId, "LD019");
    assert.match(merged.findings[0]!.message, /\[merged: LD022\]/);

    const ignoredPrimary = runScan({ targets: [target] }, { ignoreRules: ["LD019"] });
    assert.equal(ignoredPrimary.status, "complete");
    assert.equal(ignoredPrimary.decision, "block");
    assert.equal(exitCodeForDecision(ignoredPrimary.decision), 1);
    assert.equal(ignoredPrimary.suppressions.suppressedFindingCount, 1);
    assert.deepEqual(
      ignoredPrimary.findings.map((f) => f.ruleId),
      ["LD022"],
    );
  });

  it("merges LD012 + LD020 into LD012 and lets LD020 survive when LD012 is ignored", () => {
    const base = npmLock({
      "node_modules/pkg": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/pkg/-/pkg-1.0.0.tgz",
        integrity: SHA512_A,
      },
    });
    const head = npmLock({
      "node_modules/pkg": {
        version: "1.0.0",
        resolved: "git+https://github.com/org/pkg.git#0123456789abcdef0123456789abcdef01234567",
      },
    });
    const target: GitTargetFile = {
      path: "package-lock.json",
      role: "lockfile",
      format: "npm-v3",
      changeKind: "diff",
      baseText: base,
      headText: head,
    };

    const merged = runScan({ targets: [target] });
    assert.equal(merged.decision, "block");
    // LD012 + LD020 merge on source-integrity; LD010 fires separately on source-host
    const ld012 = merged.findings.find((f) => f.ruleId === "LD012");
    assert.ok(ld012 !== undefined);
    assert.match(ld012.message, /\[merged: LD020\]/);
    assert.ok(merged.findings.some((f) => f.ruleId === "LD010"));
    assert.equal(merged.findings.some((f) => f.ruleId === "LD020"), false);

    const ignoredPrimary = runScan(
      { targets: [target] },
      { ignoreRules: ["LD012"], allowHosts: ["github.com"] },
    );
    assert.equal(ignoredPrimary.decision, "block");
    assert.equal(exitCodeForDecision(ignoredPrimary.decision), 1);
    // LD010 on git+https is NOT eligible for allowHosts, so both LD010 and LD020 remain
    assert.deepEqual(
      ignoredPrimary.findings.map((f) => f.ruleId),
      ["LD010", "LD020"],
    );
  });

  it("merges LD023 + LD020 into LD023 and lets LD020 survive when LD023 is ignored", () => {
    const base = npmLock({
      "node_modules/pkg": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/pkg/-/pkg-1.0.0.tgz",
        integrity: SHA512_A,
      },
    });
    const head = npmLock({
      "node_modules/pkg": {
        version: "1.0.0",
        resolved: "file:packages/pkg",
      },
    });
    const target: GitTargetFile = {
      path: "package-lock.json",
      role: "lockfile",
      format: "npm-v3",
      changeKind: "diff",
      baseText: base,
      headText: head,
    };

    const merged = runScan({ targets: [target] });
    assert.equal(merged.decision, "block");
    assert.equal(merged.findings.length, 1);
    assert.equal(merged.findings[0]!.ruleId, "LD023");
    assert.match(merged.findings[0]!.message, /\[merged: LD020\]/);

    const ignoredPrimary = runScan({ targets: [target] }, { ignoreRules: ["LD023"] });
    assert.equal(ignoredPrimary.decision, "block");
    assert.equal(exitCodeForDecision(ignoredPrimary.decision), 1);
    assert.deepEqual(
      ignoredPrimary.findings.map((f) => f.ruleId),
      ["LD020"],
    );
  });

  it("never suppresses ineligible rules (LD014, LD019, LD021, LD012, LD013) via allowHosts", () => {
    const cs = makeLockChangeSet(
      "package-lock.json",
      [
        // LD014 (http://)
        {
          matchLayer: "exact",
          base: makeNpmEntry("node_modules/p14", "p14"),
          head: makeNpmEntry("node_modules/p14", "p14", {
            resolvedUrl: evidencePresent({
              scheme: "http",
              hostname: "allowed.example",
              effectivePort: 80,
              hostPort: "allowed.example:80",
              pathQuery: "/p14/-/p14-1.0.0.tgz",
              publicUrl: "http://allowed.example/p14/-/p14-1.0.0.tgz",
              registryPkg: "p14",
              isStandardRegistryTarball: false,
              isGitHosted: false,
              gitRepoKey: null,
            }),
          }),
        },
        // LD019 (mismatch) + LD022
        {
          matchLayer: "exact",
          base: makeNpmEntry("node_modules/p19", "p19", {
            resolvedUrl: evidencePresent({
              scheme: "https",
              hostname: "allowed.example",
              effectivePort: 443,
              hostPort: "allowed.example:443",
              pathQuery: "/other/-/other-1.0.0.tgz",
              publicUrl: "https://allowed.example/other/-/other-1.0.0.tgz",
              registryPkg: "other",
              isStandardRegistryTarball: true,
              isGitHosted: false,
              gitRepoKey: null,
            }),
          }),
          head: makeNpmEntry("node_modules/p19", "p19", {
            resolvedUrl: evidencePresent({
              scheme: "https",
              hostname: "allowed.example",
              effectivePort: 443,
              hostPort: "allowed.example:443",
              pathQuery: "/other/-/other-1.0.0.tgz",
              publicUrl: "https://allowed.example/other/-/other-1.0.0.tgz",
              registryPkg: "other",
              isStandardRegistryTarball: true,
              isGitHosted: false,
              gitRepoKey: null,
            }),
          }),
        },
        // LD021
        {
          matchLayer: "exact",
          base: makeNpmEntry("node_modules/p21", "p21"),
          head: makeNpmEntry("node_modules/p21", "p21", {
            integrity: evidencePresent([{ alg: "sha1", digest: "2jmj7l5rSw0yVb/vlWAYkK/YBwk=" }]),
          }),
        },
        // LD012
        {
          matchLayer: "exact",
          base: makeNpmEntry("node_modules/p12", "p12"),
          head: makeNpmEntry("node_modules/p12", "p12", {
            sourceKind: evidencePresent("git"),
            resolvedUrl: evidencePresent({
              scheme: "git+https",
              hostname: "allowed.example",
              effectivePort: 443,
              hostPort: "allowed.example:443",
              pathQuery: "/org/p12.git",
              publicUrl: "git+https://allowed.example/org/p12.git",
              registryPkg: null,
              isStandardRegistryTarball: false,
              isGitHosted: true,
              gitRepoKey: "allowed.example:443/org/p12",
            }),
            gitHosted: evidencePresent(true),
          }),
        },
        // LD013
        {
          matchLayer: "exact",
          base: makeNpmEntry("node_modules/p13", "p13"),
          head: makeNpmEntry("node_modules/p13", "p13", {
            sourceKind: evidencePresent("directory"),
            resolvedUrl: evidenceAbsent(),
            localPath: evidencePresent({
              kind: "unsafe_escape",
              reason: "escapes_repo_root",
            }),
          }),
        },
      ],
    );

    const report = evaluateChangeSet(cs, {
      allowHosts: ["allowed.example", "allowed.example:80"],
    });
    assert.equal(report.decision, "block");
    const ruleIds = new Set(report.findings.map((f) => f.ruleId));
    assert.equal(ruleIds.has("LD014"), true);
    assert.equal(ruleIds.has("LD019"), true);
    assert.equal(ruleIds.has("LD021"), true);
    assert.equal(ruleIds.has("LD012"), true);
    assert.equal(ruleIds.has("LD013"), true);
  });

  it("keeps Critical blocking at failOn=critical even when High findings are also present", () => {
    const cs = makeLockChangeSet("package-lock.json", [
      {
        matchLayer: "exact",
        base: makeNpmEntry("node_modules/esc", "esc"),
        head: makeNpmEntry("node_modules/esc", "esc", {
          sourceKind: evidencePresent("directory"),
          resolvedUrl: evidenceAbsent(),
          integrity: evidenceAbsent(),
          localPath: evidencePresent({ kind: "unsafe_escape", reason: "escapes_repo_root" }),
        }),
      },
    ]);

    const report = evaluateChangeSet(cs, { failOn: "critical" });
    assert.equal(report.decision, "block");
    assert.equal(report.summary.bySeverity.critical, 1);
    assert.equal(report.summary.bySeverity.high, 1); // LD020
    assert.equal(report.summary.blockingCount, 1);
    assert.equal(report.summary.warningCount, 1);
    assert.equal(report.findings[0]!.ruleId, "LD013");
    assert.equal(report.findings[0]!.severity, "critical");
  });

  it("suppresses only plain HTTPS tarball LD016, never git or gitHosted tarball LD016", () => {
    const base = npmLock({});
    const head = npmLock({
      "node_modules/plain-tgz": {
        version: "1.0.0",
        resolved: "https://cdn.example.org/plain-tgz.tgz",
        integrity: SHA512_A,
      },
      "node_modules/gh-tgz": {
        version: "1.0.0",
        resolved: "https://codeload.github.com/org/repo/tar.gz/0123456789abcdef0123456789abcdef01234567",
      },
      "node_modules/git-src": {
        version: "1.0.0",
        resolved: "git+https://github.com/org/repo.git#0123456789abcdef0123456789abcdef01234567",
      },
    });

    const report = runScan(
      {
        targets: [
          {
            path: "package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "diff",
            baseText: base,
            headText: head,
          },
        ],
      },
      {
        failOn: "medium",
        allowHosts: ["cdn.example.org", "codeload.github.com", "github.com"],
      },
    );

    assert.equal(report.decision, "block");
    assert.equal(report.suppressions.suppressedFindingCount, 1);
    const remainingSubjects = report.findings
      .filter((f) => f.ruleId === "LD016")
      .map((f) => f.subject)
      .sort();
    assert.deepEqual(remainingSubjects, ["gh-tgz", "git-src"]);
  });
});

describe("T-NPMRC-01 & P2-04 query-only .npmrc changes + zero secret leak", () => {
  it("flags query-only .npmrc changes on HTTP and HTTPS without leaking secrets", () => {
    const base = [
      "registry=http://corp.example/npm/?v=SECRET_ONE",
      "@scope:registry=https://scoped.example/npm/?v=SECRET_ONE",
    ].join("\n");
    const head = [
      "registry=http://corp.example/npm/?v=SECRET_TWO",
      "@scope:registry=https://scoped.example/npm/?v=SECRET_TWO",
    ].join("\n");

    const report = runScan({
      targets: [
        {
          path: ".npmrc",
          role: "policy",
          format: "npmrc",
          changeKind: "diff",
          baseText: base,
          headText: head,
        },
      ],
    });

    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    const serialized = JSON.stringify(report);
    assert.equal(serialized.includes("SECRET_ONE"), false);
    assert.equal(serialized.includes("SECRET_TWO"), false);

    const ruleIds = new Set(report.findings.map((f) => f.ruleId));
    assert.equal(ruleIds.has("LD014"), true);
    assert.equal(ruleIds.has("LD015"), true);
    assert.equal(
      report.findings.filter((f) => f.ruleId === "LD015").length,
      2,
    );
  });

  it("passes on identical or reordered .npmrc query parameters", () => {
    const base = "@scope:registry=https://scoped.example/npm/?a=1&b=2\n";
    const head = "@scope:registry=https://scoped.example/npm/?b=2&a=1\n";

    const report = runScan({
      targets: [
        {
          path: ".npmrc",
          role: "policy",
          format: "npmrc",
          changeKind: "diff",
          baseText: base,
          headText: head,
        },
      ],
    });

    assert.equal(report.status, "complete");
    assert.equal(report.decision, "pass");
    assert.equal(report.findings.length, 0);
  });

  it("strips changeKey so URL-bearing pnpm locator query tokens never appear in ScanReport", () => {
    const basePnpm = "lockfileVersion: '9.0'\npackages: {}\n";
    const headPnpm = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  'x@https://example.org/a.tgz?token=SECRET_LOCATOR':",
      "    resolution:",
      "      tarball: 'https://example.org/a.tgz?token=SECRET_LOCATOR'",
    ].join("\n");

    const report = runScan({
      targets: [
        {
          path: "pnpm-lock.yaml",
          role: "lockfile",
          format: "pnpm-v9",
          changeKind: "diff",
          baseText: basePnpm,
          headText: headPnpm,
        },
      ],
    });

    assert.equal(report.status, "complete");
    assert.ok(report.findings.length > 0);
    const serialized = JSON.stringify(report);
    assert.equal(serialized.includes("SECRET_LOCATOR"), false);
    assert.equal(serialized.includes("changeKey"), false);
    assert.equal(serialized.includes("allowHostTarget"), false);
  });
});

describe("fail-closed incomplete guarantees", () => {
  it("never lets failOn=none, ignoreRules, allowHosts, or ignorePaths suppress error diagnostics", () => {
    const report = runScan(
      {
        targets: [
          {
            path: "package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "diff",
            baseText: "{bad",
            headText: npmLock({}),
          },
        ],
        diagnostics: [
          {
            level: "error",
            code: "EXTERNAL_ERROR",
            file: "other/package-lock.json",
            entryKey: null,
            message: "External failure",
          },
        ],
      },
      {
        failOn: "none",
        ignoreRules: ["LD001", "LD010", "LD013"],
        allowHosts: ["evil.example"],
        ignorePaths: ["other/**"],
      },
    );

    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.ok(report.summary.diagnosticErrorCount >= 2);
  });

  it("emits LIMIT_AGGREGATE_EXCEEDED when uninspectedFileCount > 0 without existing diagnostic", () => {
    const report = runScan({
      targets: [],
      uninspectedFileCount: 3,
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some((d) => d.code === "LIMIT_AGGREGATE_EXCEEDED"),
      true,
    );
  });

  it("fails closed on case-insensitive collision even when one colliding path matches ignorePaths", () => {
    const clean = npmLock({});
    const report = runScan(
      {
        targets: [
          {
            path: "package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "diff",
            baseText: clean,
            headText: clean,
          },
          {
            path: "Package-Lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "diff",
            baseText: clean,
            headText: clean,
          },
        ],
      },
      { ignorePaths: ["Package-Lock.json"] },
    );

    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some((d) => d.code === "GIT_AMBIGUOUS_PATH_CASING"),
      true,
    );
    assert.equal(report.suppressions.ignoredFileCount, 0);
  });

  it("fails closed on backslash target path and duplicate target path", () => {
    const clean = npmLock({});
    const report = runScan({
      targets: [
        {
          path: "dir\\package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: clean,
          headText: clean,
        },
        {
          path: "dup/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: clean,
          headText: clean,
        },
        {
          path: "dup/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: clean,
          headText: clean,
        },
      ],
    });

    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(
      report.diagnostics.some((d) => d.code === "GIT_UNSAFE_PATH"),
      true,
    );
    assert.equal(
      report.diagnostics.some((d) => d.code === "SCAN_DUPLICATE_TARGET"),
      true,
    );
  });

  it("fails closed when aggregate lockfile cap (51) or policy cap (501) is exceeded", () => {
    const cleanLock = npmLock({});
    const lockTargets: GitTargetFile[] = Array.from({ length: MAX_LOCKFILES + 1 }, (_, i) => ({
      path: `pkg-${String(i).padStart(3, "0")}/package-lock.json`,
      role: "lockfile",
      format: "npm-v3",
      changeKind: "diff",
      baseText: cleanLock,
      headText: cleanLock,
    }));
    const lockReport = runScan({ targets: lockTargets });
    assert.equal(lockReport.status, "incomplete");
    assert.equal(lockReport.decision, "error");
    assert.equal(exitCodeForDecision(lockReport.decision), 2);
    assert.equal(
      lockReport.diagnostics.some((d) => d.code === "LIMIT_AGGREGATE_EXCEEDED"),
      true,
    );

    const policyTargets: GitTargetFile[] = Array.from({ length: MAX_POLICY_FILES + 1 }, (_, i) => ({
      path: `pkg-${String(i).padStart(3, "0")}/.npmrc`,
      role: "policy",
      format: "npmrc",
      changeKind: "diff",
      baseText: "",
      headText: "",
    }));
    const policyReport = runScan({ targets: policyTargets });
    assert.equal(policyReport.status, "incomplete");
    assert.equal(policyReport.decision, "error");
    assert.equal(exitCodeForDecision(policyReport.decision), 2);
    assert.equal(
      policyReport.diagnostics.some((d) => d.code === "LIMIT_AGGREGATE_EXCEEDED"),
      true,
    );
  });

  it("scanGitCommits with invalid ignorePath still evaluates valid targets and exits 2", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "lockdiff-invalid-glob-"));
    try {
      gitRun(tmp, ["init"]);
      gitRun(tmp, ["config", "user.email", "test@example.com"]);
      gitRun(tmp, ["config", "user.name", "Test User"]);

      const baseLock = npmLock({
        "node_modules/zeta": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/zeta/-/zeta-1.0.0.tgz",
          integrity: SHA512_A,
        },
      });
      writeFileSync(path.join(tmp, "package-lock.json"), baseLock, "utf8");
      gitRun(tmp, ["add", "package-lock.json"]);
      gitRun(tmp, ["commit", "-m", "base"]);
      const baseRef = gitRun(tmp, ["rev-parse", "HEAD"]);

      const headLock = npmLock({
        "node_modules/zeta": {
          version: "1.0.0",
          resolved: "https://evil.example/zeta/-/zeta-1.0.0.tgz",
          integrity: SHA512_A,
        },
      });
      writeFileSync(path.join(tmp, "package-lock.json"), headLock, "utf8");
      gitRun(tmp, ["add", "package-lock.json"]);
      gitRun(tmp, ["commit", "-m", "head"]);
      const headRef = gitRun(tmp, ["rev-parse", "HEAD"]);

      const refs = await resolveCliRefs({ base: baseRef, head: headRef, cwd: tmp });
      assert.equal(refs.ok, true);
      if (refs.ok) {
        const secretGlob = "../INVALID_GLOB_SENTINEL";
        const report = await scanGitCommits({
          baseCommit: refs.baseCommit,
          headCommit: refs.headCommit,
          cwd: tmp,
          ignorePaths: [secretGlob],
        });
        assert.equal(report.status, "incomplete");
        assert.equal(report.decision, "error");
        assert.equal(exitCodeForDecision(report.decision), 2);
        assert.equal(
          report.diagnostics.some((d) => d.code === "CONFIG_INVALID_IGNORE_PATH"),
          true,
        );
        assert.equal(JSON.stringify(report).includes(secretGlob), false);
        assert.ok(report.summary.blockingCount >= 1);
        assert.ok(report.findings.some((f) => f.ruleId === "LD010"));
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("determinism across input ordering", () => {
  it("produces byte-identical JSON regardless of target, file, diagnostic, or option ordering", () => {
    const baseA = npmLock({
      "node_modules/a": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz",
        integrity: SHA512_A,
      },
    });
    const headA = npmLock({
      "node_modules/a": {
        version: "1.0.0",
        resolved: "https://host-a.example/a/-/a-1.0.0.tgz",
        integrity: SHA512_B,
      },
    });
    const targetA: GitTargetFile = {
      path: "a/package-lock.json",
      role: "lockfile",
      format: "npm-v3",
      changeKind: "diff",
      baseText: baseA,
      headText: headA,
    };
    const targetB: GitTargetFile = {
      path: "b/.npmrc",
      role: "policy",
      format: "npmrc",
      changeKind: "diff",
      baseText: "ignore-scripts=true\n",
      headText: "ignore-scripts=false\n",
    };
    const targetC: GitTargetFile = {
      path: "c/package-lock.json",
      role: "lockfile",
      format: "npm-v3",
      changeKind: "diff",
      baseText: baseA,
      headText: npmLock({
        "node_modules/a": {
          version: "1.0.0",
          resolved: "https://host-c.example/a/-/a-1.0.0.tgz",
          integrity: SHA512_A,
        },
      }),
    };

    const diag1 = {
      level: "error" as const,
      code: "DIAG_B",
      file: "z.json",
      entryKey: null,
      message: "Message B",
    };
    const diag2 = {
      level: "info" as const,
      code: "DIAG_A",
      file: "a.json",
      entryKey: "k",
      message: "Message A",
    };

    const file1 = {
      path: "old/package-lock.json",
      role: "lockfile" as const,
      format: "npm-v3" as const,
      changeKind: "deleted" as const,
    };
    const file2 = {
      path: "skip/package-lock.json",
      role: "lockfile" as const,
      format: "npm-v3" as const,
      changeKind: "ignored" as const,
    };

    const r1 = runScan(
      {
        targets: [targetA, targetB, targetC],
        files: [file1, file2],
        diagnostics: [diag1, diag2],
      },
      {
        allowHosts: ["host-c.example", "host-a.example"],
        ignoreRules: ["LD022", "LD016"],
        ignorePaths: ["z/**", "y/**"],
      },
    );

    const r2 = runScan(
      {
        targets: [targetC, targetA, targetB],
        files: [file2, file1],
        diagnostics: [diag2, diag1],
      },
      {
        allowHosts: ["host-a.example", "host-c.example"],
        ignoreRules: ["LD016", "LD022"],
        ignorePaths: ["y/**", "z/**"],
      },
    );

    assert.equal(JSON.stringify(r1), JSON.stringify(r2));
  });
});

describe("Round 1 audit regressions (P1-01, P1-02, P1-04)", () => {
  it("handles 4 x 35,000 pnpm.onlyBuiltDependencies without RangeError (P1-01)", () => {
    const entries = Array.from({ length: 35_000 }, (_, i) => `p${String(i).padStart(5, "0")}`);
    const pkgJson = JSON.stringify({
      name: "bulk",
      version: "1.0.0",
      pnpm: { onlyBuiltDependencies: entries },
    });
    const targets: GitTargetFile[] = Array.from({ length: 4 }, (_, i) => ({
      path: `app-${i}/package.json`,
      role: "policy",
      format: "package-json",
      changeKind: "baseline",
      baseText: null,
      headText: pkgJson,
    }));

    const report = runScan({ targets });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    assert.equal(exitCodeForDecision(report.decision), 1);
    assert.equal(report.findings.length, 140_000);
  });

  it("enforces aggregate UTF-8 byte budget (4 x ~17 MiB > 64 MiB) in direct runScan (P1-02)", () => {
    const seventeenMiB = 17 * 1024 * 1024;
    const prefix = '{"name":"big","pad":"';
    const suffix = '"}';
    const payload = prefix + "x".repeat(seventeenMiB - prefix.length - suffix.length) + suffix;
    const targets: GitTargetFile[] = Array.from({ length: 4 }, (_, i) => ({
      path: `big-${i}/package.json`,
      role: "policy",
      format: "package-json",
      changeKind: "baseline",
      baseText: null,
      headText: payload,
    }));

    const report = runScan({ targets });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some((d) => d.code === "LIMIT_AGGREGATE_EXCEEDED"),
      true,
    );
  });

  it("enforces per-file MAX_FILE_BYTES limit in direct runScan (P1-02)", () => {
    const overLimitBytes = MAX_FILE_BYTES + 1;
    const prefix = '{"name":"huge","pad":"';
    const suffix = '"}';
    const oversized = prefix + "a".repeat(overLimitBytes - prefix.length - suffix.length) + suffix;

    const report = runScan({
      targets: [
        {
          path: "huge/package.json",
          role: "policy",
          format: "package-json",
          changeKind: "baseline",
          baseText: null,
          headText: oversized,
        },
        {
          path: "ok/.npmrc",
          role: "policy",
          format: "npmrc",
          changeKind: "baseline",
          baseText: null,
          headText: "ignore-scripts=true\n",
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some(
        (d) => d.code === "LIMIT_FILE_TOO_LARGE" && d.file === "huge/package.json",
      ),
      true,
    );
    assert.equal(
      report.diagnostics.some((d) => d.code === "LIMIT_AGGREGATE_EXCEEDED"),
      false,
    );
  });

  it("enforces lockfile cap across 51 deleted lockfiles in files[] and counts overlapping path once (P1-02)", () => {
    const fiftyOneDeleted = Array.from({ length: MAX_LOCKFILES + 1 }, (_, i) => ({
      path: `del-${String(i).padStart(3, "0")}/package-lock.json`,
      role: "lockfile" as const,
      format: "npm-v3" as const,
      changeKind: "deleted" as const,
    }));
    const cappedReport = runScan({ targets: [], files: fiftyOneDeleted });
    assert.equal(cappedReport.status, "incomplete");
    assert.equal(cappedReport.decision, "error");
    assert.equal(exitCodeForDecision(cappedReport.decision), 2);
    assert.equal(
      cappedReport.diagnostics.some((d) => d.code === "LIMIT_AGGREGATE_EXCEEDED"),
      true,
    );

    const fiftyDeleted = fiftyOneDeleted.slice(0, MAX_LOCKFILES);
    const overlappingTarget: GitTargetFile = {
      path: fiftyDeleted[0]!.path,
      role: "lockfile",
      format: "npm-v3",
      changeKind: "deleted",
      baseText: npmLock({}),
      headText: null,
    };
    const exactReport = runScan({
      targets: [overlappingTarget],
      files: fiftyDeleted,
    });
    assert.equal(exactReport.status, "complete");
    assert.equal(exactReport.decision, "pass");
    assert.equal(exitCodeForDecision(exactReport.decision), 0);
    assert.equal(exactReport.files.length, MAX_LOCKFILES);
  });

  it("flags standalone non-canonical .NPMRC target in direct runScan (P1-04)", () => {
    const report = runScan({
      targets: [
        {
          path: ".NPMRC",
          role: "policy",
          format: "npmrc",
          changeKind: "baseline",
          baseText: null,
          headText: "ignore-scripts=true\n",
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some(
        (d) => d.code === "GIT_AMBIGUOUS_PATH_CASING" && d.file === ".NPMRC",
      ),
      true,
    );
  });

  it("flags target package-lock.json colliding with ignored Package-Lock.json in files[] (P1-04)", () => {
    const report = runScan({
      targets: [
        {
          path: "package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "baseline",
          baseText: null,
          headText: npmLock({}),
        },
      ],
      files: [
        {
          path: "Package-Lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "ignored",
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    const casingFiles = report.diagnostics
      .filter((d) => d.code === "GIT_AMBIGUOUS_PATH_CASING")
      .map((d) => d.file);
    assert.deepEqual(casingFiles, ["Package-Lock.json", "package-lock.json"]);
    assert.equal(report.suppressions.ignoredFileCount, 0);
  });

  it("matches scanGitCommits and direct runScan on partial-ignore and full-ignore casing collisions (P1-04)", async () => {
    const baseSha = "1".repeat(40);
    const headSha = "2".repeat(40);
    const zeroOid = "0".repeat(40);
    const oidA = "a".repeat(40);
    const oidB = "b".repeat(40);
    const cleanLock = npmLock({});
    const rawDiff =
      `:000000 100644 ${zeroOid} ${oidA} A\0dir/package-lock.json\0` +
      `:000000 100644 ${zeroOid} ${oidB} A\0dir/Package-Lock.json\0`;

    const runner: GitCommandRunner = async (args) => {
      if (args.includes("diff")) {
        return { ok: true, stdout: Buffer.from(rawDiff, "utf8") };
      }
      if (args.includes("cat-file")) {
        if (args.includes("-s")) {
          return { ok: true, stdout: Buffer.from(`${Buffer.byteLength(cleanLock, "utf8")}\n`, "utf8") };
        }
        return { ok: true, stdout: Buffer.from(cleanLock, "utf8") };
      }
      return { ok: false, code: "GIT_COMMAND_FAILED", message: "Unexpected git command" };
    };

    // Partial ignore: only one variant ignored -> BOTH must flag GIT_AMBIGUOUS_PATH_CASING
    const gitPartial = await scanGitCommits({
      baseCommit: baseSha,
      headCommit: headSha,
      cwd: process.cwd(),
      ignorePaths: ["dir/Package-Lock.json"],
      commandRunner: runner,
    });
    const directPartial = runScan(
      {
        targets: [
          {
            path: "dir/package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "baseline",
            baseText: null,
            headText: cleanLock,
          },
          {
            path: "dir/Package-Lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "baseline",
            baseText: null,
            headText: cleanLock,
          },
        ],
      },
      { ignorePaths: ["dir/Package-Lock.json"] },
    );

    assert.equal(gitPartial.status, "incomplete");
    assert.equal(directPartial.status, "incomplete");
    assert.equal(gitPartial.decision, "error");
    assert.equal(directPartial.decision, "error");
    assert.deepEqual(
      gitPartial.diagnostics.filter((d) => d.code === "GIT_AMBIGUOUS_PATH_CASING").map((d) => d.file),
      ["dir/Package-Lock.json", "dir/package-lock.json"],
    );
    assert.deepEqual(
      directPartial.diagnostics.filter((d) => d.code === "GIT_AMBIGUOUS_PATH_CASING").map((d) => d.file),
      ["dir/Package-Lock.json", "dir/package-lock.json"],
    );
    assert.equal(gitPartial.suppressions.ignoredFileCount, 0);
    assert.equal(directPartial.suppressions.ignoredFileCount, 0);

    // Full ignore: both variants ignored -> BOTH stay ignored, complete/pass
    const gitFull = await scanGitCommits({
      baseCommit: baseSha,
      headCommit: headSha,
      cwd: process.cwd(),
      ignorePaths: ["dir/**"],
      commandRunner: runner,
    });
    const directFull = runScan(
      {
        targets: [
          {
            path: "dir/package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "baseline",
            baseText: null,
            headText: cleanLock,
          },
          {
            path: "dir/Package-Lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "baseline",
            baseText: null,
            headText: cleanLock,
          },
        ],
      },
      { ignorePaths: ["dir/**"] },
    );

    assert.equal(gitFull.status, "complete");
    assert.equal(directFull.status, "complete");
    assert.equal(gitFull.decision, "pass");
    assert.equal(directFull.decision, "pass");
    assert.equal(gitFull.suppressions.ignoredFileCount, 2);
    assert.equal(directFull.suppressions.ignoredFileCount, 2);
    assert.deepEqual(
      gitFull.files.map((f) => f.changeKind),
      ["ignored", "ignored"],
    );
    assert.deepEqual(
      directFull.files.map((f) => f.changeKind),
      ["ignored", "ignored"],
    );
  });
});

describe("Round 2 audit regressions (P1-R2-01, P2-R2-01, P2-R2-04, P2-R2-05, P3-R2-01)", () => {
  it("applies ignorePaths globs to manifest-only deleted lockfiles including casing collisions and cap bypass (P2-R2-01)", async () => {
    const baseSha = "3".repeat(40);
    const headSha = "4".repeat(40);
    const zeroOid = "0".repeat(40);
    const oidA = "c".repeat(40);
    const oidB = "d".repeat(40);
    const rawDiff =
      `:100644 000000 ${oidA} ${zeroOid} D\0dir/package-lock.json\0` +
      `:100644 000000 ${oidB} ${zeroOid} D\0DIR/package-lock.json\0`;

    const runner: GitCommandRunner = async (args) => {
      if (args.includes("diff")) {
        return { ok: true, stdout: Buffer.from(rawDiff, "utf8") };
      }
      return { ok: false, code: "GIT_COMMAND_FAILED", message: "Unexpected git command" };
    };

    const gitIgnored = await scanGitCommits({
      baseCommit: baseSha,
      headCommit: headSha,
      cwd: process.cwd(),
      ignorePaths: ["**"],
      commandRunner: runner,
    });
    const manifestIgnored = runScan(
      {
        targets: [],
        files: [
          {
            path: "dir/package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "deleted",
          },
          {
            path: "DIR/package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "deleted",
          },
        ],
      },
      { ignorePaths: ["**"] },
    );
    const targetIgnored = runScan(
      {
        targets: [
          {
            path: "dir/package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "deleted",
            baseText: npmLock({}),
            headText: null,
          },
          {
            path: "DIR/package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "deleted",
            baseText: npmLock({}),
            headText: null,
          },
        ],
      },
      { ignorePaths: ["**"] },
    );

    assert.equal(gitIgnored.status, "complete");
    assert.equal(manifestIgnored.status, "complete");
    assert.equal(targetIgnored.status, "complete");
    assert.equal(gitIgnored.decision, "pass");
    assert.equal(manifestIgnored.decision, "pass");
    assert.equal(targetIgnored.decision, "pass");
    assert.equal(gitIgnored.suppressions.ignoredFileCount, 2);
    assert.equal(manifestIgnored.suppressions.ignoredFileCount, 2);
    assert.equal(targetIgnored.suppressions.ignoredFileCount, 2);

    // Partial ignore on manifest-only colliding deleted lockfiles still fails closed
    const manifestPartial = runScan(
      {
        targets: [],
        files: [
          {
            path: "dir/package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "deleted",
          },
          {
            path: "DIR/package-lock.json",
            role: "lockfile",
            format: "npm-v3",
            changeKind: "deleted",
          },
        ],
      },
      { ignorePaths: ["DIR/**"] },
    );
    assert.equal(manifestPartial.status, "incomplete");
    assert.equal(manifestPartial.decision, "error");
    assert.equal(exitCodeForDecision(manifestPartial.decision), 2);
    assert.deepEqual(
      manifestPartial.diagnostics
        .filter((d) => d.code === "GIT_AMBIGUOUS_PATH_CASING")
        .map((d) => d.file),
      ["DIR/package-lock.json", "dir/package-lock.json"],
    );
    assert.equal(manifestPartial.suppressions.ignoredFileCount, 0);

    // 51 manifest-only deleted lockfiles with ignorePaths: ["**"] do not hit lockfile cap
    const fiftyOneDeleted = Array.from({ length: MAX_LOCKFILES + 1 }, (_, i) => ({
      path: `del-${String(i).padStart(3, "0")}/package-lock.json`,
      role: "lockfile" as const,
      format: "npm-v3" as const,
      changeKind: "deleted" as const,
    }));
    const capBypassReport = runScan(
      { targets: [], files: fiftyOneDeleted },
      { ignorePaths: ["**"] },
    );
    assert.equal(capBypassReport.status, "complete");
    assert.equal(capBypassReport.decision, "pass");
    assert.equal(exitCodeForDecision(capBypassReport.decision), 0);
    assert.equal(capBypassReport.suppressions.ignoredFileCount, MAX_LOCKFILES + 1);
  });

  it("reconciles conflicting manifest records independently of insertion order (P2-R2-04)", () => {
    const pkgJson = JSON.stringify({ name: "conflict-pkg", version: "1.0.0" });
    const target: GitTargetFile = {
      path: "package.json",
      role: "policy",
      format: "package-json",
      changeKind: "baseline",
      baseText: null,
      headText: pkgJson,
    };
    const ignoredRec = {
      path: "package.json",
      role: "policy" as const,
      format: "package-json" as const,
      changeKind: "ignored" as const,
    };
    const baselineRec = {
      path: "package.json",
      role: "policy" as const,
      format: "package-json" as const,
      changeKind: "baseline" as const,
    };
    const diffRec = {
      path: "package.json",
      role: "policy" as const,
      format: "package-json" as const,
      changeKind: "diff" as const,
    };

    const withTargetA = runScan({ targets: [target], files: [ignoredRec, baselineRec] });
    const withTargetB = runScan({ targets: [target], files: [baselineRec, ignoredRec] });
    assert.equal(JSON.stringify(withTargetA), JSON.stringify(withTargetB));
    assert.equal(
      withTargetA.diagnostics.filter(
        (d) => d.code === "SCAN_CONFLICTING_FILE_RECORD" && d.file === "package.json",
      ).length,
      1,
    );
    assert.deepEqual(withTargetA.files, [
      {
        path: "package.json",
        role: "policy",
        format: "unknown",
        changeKind: "baseline",
      },
    ]);

    const manifestOnlyA = runScan({ targets: [], files: [diffRec, baselineRec] });
    const manifestOnlyB = runScan({ targets: [], files: [baselineRec, diffRec] });
    assert.equal(JSON.stringify(manifestOnlyA), JSON.stringify(manifestOnlyB));
    assert.equal(
      manifestOnlyA.diagnostics.filter(
        (d) => d.code === "SCAN_CONFLICTING_FILE_RECORD" && d.file === "package.json",
      ).length,
      1,
    );
    assert.deepEqual(manifestOnlyA.files, [
      {
        path: "package.json",
        role: "policy",
        format: "unknown",
        changeKind: "diff",
      },
    ]);
  });

  it("handles 2,000 manifest-only errored files rapidly with O(1) diagnostic index (P2-R2-05)", () => {
    const count = 2000;
    const files = Array.from({ length: count }, (_, i) => ({
      path: `pkg-${String(i).padStart(4, "0")}/package-lock.json`,
      role: "lockfile" as const,
      format: "unknown" as const,
      changeKind: "diff" as const,
    }));
    const diagnostics = Array.from({ length: count }, (_, i) => ({
      level: "error" as const,
      code: "GIT_UNSAFE_FILE_MODE",
      file: `pkg-${String(i).padStart(4, "0")}/package-lock.json`,
      entryKey: null,
      message: "Unsafe file mode",
    }));

    const start = performance.now();
    const report = runScan({ targets: [], files, diagnostics });
    const elapsedMs = performance.now() - start;

    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(report.diagnostics.length, count);
    assert.equal(report.files.length, count);
    assert.ok(elapsedMs < 500, `Expected < 500ms, got ${elapsedMs.toFixed(1)}ms`);
  });

  it("rejects target .npmrc with mismatched lockfile role/format before deleted-lockfile skip (P1-R2-01)", () => {
    const report = runScan({
      targets: [
        {
          path: ".npmrc",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "deleted",
          baseText: "ignore-scripts=true\n",
          headText: null,
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some(
        (d) => d.code === "SCAN_INVALID_TARGET" && d.file === ".npmrc",
      ),
      true,
    );
  });

  it("does not allow ignorePaths to suppress manifest-only errored entries (P2-R2-01)", () => {
    const report = runScan(
      {
        targets: [],
        files: [
          {
            path: "dir/package-lock.json",
            role: "lockfile",
            format: "unknown",
            changeKind: "deleted",
          },
        ],
        diagnostics: [
          {
            level: "error",
            code: "GIT_UNSAFE_FILE_MODE",
            file: "dir/package-lock.json",
            entryKey: null,
            message: "Unsafe file mode",
          },
        ],
      },
      { ignorePaths: ["**"] },
    );
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(report.suppressions.ignoredFileCount, 0);
    assert.equal(report.files[0]!.changeKind, "deleted");
  });
});
