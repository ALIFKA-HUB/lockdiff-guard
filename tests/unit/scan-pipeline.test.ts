import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { resolveCliRefs, type GitTargetFile } from "../../src/adapters/git.js";
import {
  evidenceAbsent,
  evidencePresent,
  evidenceUnsupported,
  type ChangeSet,
  type LockChangeSet,
  type NormalizedPackageEntry,
  type PnpmWorkspacePolicySnapshot,
  type PolicyDelta,
} from "../../src/core/model.js";
import {
  ALLOW_HOST_ELIGIBLE_RULES,
  DEFAULT_OFFLINE_SCOPE,
  DEFAULT_TOOL_VERSION,
  SECONDARY_DEDUP_RULES,
  evaluateChangeSet,
  exitCodeForDecision,
  runScan,
  scanGitCommits,
} from "../../src/core/scan.js";

const SHA512_A = `sha512-${"A".repeat(86)}==`;
const SHA512_B = `sha512-${"B".repeat(86)}==`;

function npmLock(packages: Record<string, unknown>): string {
  return JSON.stringify({
    name: "test-app",
    lockfileVersion: 3,
    packages: {
      "": { name: "test-app", version: "1.0.0" },
      ...packages,
    },
  });
}

function emptyPnpmWorkspace(): PnpmWorkspacePolicySnapshot {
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

function makeSeverityMatrixChangeSet(): ChangeSet {
  // Triggers:
  // - LD006 (critical): dangerouslyAllowAllBuilds -> true
  // - LD001 (high): hasInstallScript absent -> true
  // - LD002 (medium): new package with hasInstallScript true
  // - LD041 (info): new package with alias
  const lock: LockChangeSet = {
    file: "package-lock.json",
    format: "npm-v3",
    changeKind: "diff",
    modified: [
      {
        matchLayer: "exact",
        base: makeNpmEntry("node_modules/a", "a", { hasInstallScript: evidenceAbsent() }),
        head: makeNpmEntry("node_modules/a", "a", { hasInstallScript: evidencePresent(true) }),
      },
    ],
    added: [
      makeNpmEntry("node_modules/b", "b", { hasInstallScript: evidencePresent(true) }),
      makeNpmEntry("node_modules/my-alias", "real-pkg", {
        explicitName: evidencePresent("real-pkg"),
        derivedName: evidencePresent("my-alias"),
      }),
    ],
    removed: [],
    ambiguousGroups: [],
    pnpmPatchedAdded: [],
    overridesBase: evidenceUnsupported(),
    overridesHead: evidenceUnsupported(),
    patchedDependenciesBase: evidenceUnsupported(),
    patchedDependenciesHead: evidenceUnsupported(),
    diagnostics: [],
  };

  const policy: PolicyDelta = {
    file: "pnpm-workspace.yaml",
    format: "pnpm-workspace",
    changeKind: "diff",
    base: emptyPnpmWorkspace(),
    head: {
      ...emptyPnpmWorkspace(),
      dangerouslyAllowAllBuilds: evidencePresent(true),
    },
    diagnostics: [],
  };

  return {
    locks: [lock],
    policies: [policy],
    files: [
      { path: "package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" },
      {
        path: "pnpm-workspace.yaml",
        role: "policy",
        format: "pnpm-workspace",
        changeKind: "diff",
      },
    ],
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

describe("scan-pipeline constants & honesty", () => {
  it("exports expected defaults and frozen rule sets", () => {
    assert.equal(DEFAULT_TOOL_VERSION, "0.1.1");
    assert.equal(Object.isFrozen(DEFAULT_OFFLINE_SCOPE), true);
    assert.deepEqual([...ALLOW_HOST_ELIGIBLE_RULES].sort(), ["LD010", "LD011", "LD015", "LD016"]);
    assert.deepEqual([...SECONDARY_DEDUP_RULES].sort(), ["LD020", "LD022"]);
  });

  it("enforces honest offlineScope descriptions without banned claims", () => {
    const combined = [
      DEFAULT_OFFLINE_SCOPE.npmV3,
      DEFAULT_OFFLINE_SCOPE.pnpmV9,
      DEFAULT_OFFLINE_SCOPE.provenanceAndCve,
    ].join(" ");

    const banned = [
      "Malicious postinstall detected",
      "No install scripts",
      "No lifecycle script changes",
      "Package hijacked",
      "All dependencies are safe",
    ];
    for (const phrase of banned) {
      assert.equal(
        combined.toLowerCase().includes(phrase.toLowerCase()),
        false,
        `offlineScope must not contain banned phrase: ${phrase}`,
      );
    }

    assert.match(DEFAULT_OFFLINE_SCOPE.npmV3, /not fetched/i);
    assert.match(DEFAULT_OFFLINE_SCOPE.pnpmV9, /not observable offline/i);
    assert.match(DEFAULT_OFFLINE_SCOPE.provenanceAndCve, /not performed offline/i);
  });

  it("maps ScanDecision to exit codes 0/1/2", () => {
    assert.equal(exitCodeForDecision("pass"), 0);
    assert.equal(exitCodeForDecision("block"), 1);
    assert.equal(exitCodeForDecision("error"), 2);
  });
});

describe("failOn threshold matrix", () => {
  const cs = makeSeverityMatrixChangeSet();

  it("blocks only critical when failOn=critical", () => {
    const report = evaluateChangeSet(cs, { failOn: "critical" });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    assert.equal(exitCodeForDecision(report.decision), 1);
    assert.equal(report.failOn, "critical");
    assert.deepEqual(report.summary.bySeverity, {
      critical: 1,
      high: 1,
      medium: 1,
      info: 1,
    });
    assert.equal(report.summary.blockingCount, 1);
    assert.equal(report.summary.warningCount, 2); // high + medium (info excluded)
    assert.equal(report.summary.diagnosticErrorCount, 0);
  });

  it("blocks critical+high when failOn=high (default)", () => {
    const report = evaluateChangeSet(cs);
    assert.equal(report.failOn, "high");
    assert.equal(report.decision, "block");
    assert.equal(report.summary.blockingCount, 2);
    assert.equal(report.summary.warningCount, 1); // medium only
    assert.equal(report.summary.bySeverity.info, 1);
  });

  it("blocks critical+high+medium when failOn=medium", () => {
    const report = evaluateChangeSet(cs, { failOn: "medium" });
    assert.equal(report.decision, "block");
    assert.equal(report.summary.blockingCount, 3);
    assert.equal(report.summary.warningCount, 0);
    assert.equal(report.summary.bySeverity.info, 1);
  });

  it("passes with warningCount excluding info when failOn=none", () => {
    const report = evaluateChangeSet(cs, { failOn: "none" });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "pass");
    assert.equal(exitCodeForDecision(report.decision), 0);
    assert.equal(report.summary.blockingCount, 0);
    assert.equal(report.summary.warningCount, 3); // critical + high + medium
    assert.equal(report.summary.bySeverity.info, 1);
  });
});

describe("deleted files & cross-file incomplete + blocking precedence", () => {
  it("skips deleted lockfile cleanly even when baseText is lockfileVersion 2", () => {
    const report = runScan({
      targets: [
        {
          path: "legacy/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "deleted",
          baseText: JSON.stringify({ lockfileVersion: 2, dependencies: {} }),
          headText: null,
        },
      ],
    });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "pass");
    assert.equal(exitCodeForDecision(report.decision), 0);
    assert.equal(report.diagnostics.length, 0);
    assert.equal(report.findings.length, 0);
    assert.deepEqual(report.files, [
      {
        path: "legacy/package-lock.json",
        role: "lockfile",
        format: "npm-v3",
        changeKind: "deleted",
      },
    ]);
  });

  it("audits deleted policy files for LD007/LD008/LD009", () => {
    const report = runScan({
      targets: [
        {
          path: ".npmrc",
          role: "policy",
          format: "npmrc",
          changeKind: "deleted",
          baseText: "ignore-scripts=true\n",
          headText: null,
        },
        {
          path: "pnpm-workspace.yaml",
          role: "policy",
          format: "pnpm-workspace",
          changeKind: "deleted",
          baseText: "trustPolicy: no-downgrade\nminimumReleaseAge: 1440\n",
          headText: null,
        },
      ],
    });

    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    const ids = report.findings.map((f) => f.ruleId).sort();
    assert.deepEqual(ids, ["LD007", "LD008", "LD009"]);
  });

  it("reports incomplete (exit 2) while preserving blocking findings from other valid files", () => {
    const baseValid = npmLock({
      "node_modules/foo": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/foo/-/foo-1.0.0.tgz",
        integrity: SHA512_A,
      },
    });
    const headValid = npmLock({
      "node_modules/foo": {
        version: "1.0.0",
        resolved: "https://evil.example/foo/-/foo-1.0.0.tgz",
        integrity: SHA512_A,
      },
    });

    const report = runScan({
      targets: [
        {
          path: "broken/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: "{not valid json",
          headText: npmLock({}),
        },
        {
          path: "valid/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "diff",
          baseText: baseValid,
          headText: headValid,
        },
      ],
    });

    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.ok(report.summary.diagnosticErrorCount >= 1);
    assert.ok(report.summary.blockingCount >= 1);
    assert.ok(report.findings.some((f) => f.file === "valid/package-lock.json" && f.ruleId === "LD010"));
  });
});

describe("option validation (fail-closed, zero raw untrusted echo)", () => {
  const emptyChangeSet: ChangeSet = { locks: [], policies: [], files: [], diagnostics: [] };

  it("rejects invalid failOn without echoing raw value", () => {
    const secret = "UNTRUSTED_FAIL_ON_SENTINEL_991";
    const report = evaluateChangeSet(emptyChangeSet, { failOn: secret });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(report.failOn, "high");
    assert.equal(report.diagnostics.some((d) => d.code === "CONFIG_INVALID_FAIL_ON"), true);
    assert.equal(JSON.stringify(report).includes(secret), false);
  });

  it("rejects invalid allowHosts without echoing raw values and keeps only canonical valid entries", () => {
    const badEntries = [
      "*.example.com?s=HOST_SECRET_1",
      "https://good.example/path?s=HOST_SECRET_2",
      "user:PASS_SECRET_3@good.example",
      "good.example/subpath",
      "",
    ];
    const report = evaluateChangeSet(emptyChangeSet, {
      allowHosts: [...badEntries, "B.Example.", "a.example:8443", "b.example:443"],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(
      report.diagnostics.some((d) => d.code === "CONFIG_INVALID_ALLOW_HOST"),
      true,
    );
    assert.deepEqual(report.suppressions.allowHosts, ["a.example:8443", "b.example:443"]);
    const serialized = JSON.stringify(report);
    assert.equal(serialized.includes("HOST_SECRET_1"), false);
    assert.equal(serialized.includes("HOST_SECRET_2"), false);
    assert.equal(serialized.includes("PASS_SECRET_3"), false);
  });

  it("rejects invalid ignoreRules without echoing raw values", () => {
    const secret = "LD999_SECRET_RULE";
    const report = evaluateChangeSet(emptyChangeSet, {
      ignoreRules: [secret, "LD016", "LD010", "LD010"],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(
      report.diagnostics.some((d) => d.code === "CONFIG_INVALID_IGNORE_RULE"),
      true,
    );
    assert.deepEqual(report.suppressions.ignoreRules, ["LD010", "LD016"]);
    assert.equal(JSON.stringify(report).includes(secret), false);
  });

  it("rejects invalid ignorePaths without echoing raw values", () => {
    const badGlobs = [
      "",
      "../escape/SECRET_PATH_1",
      "a\\b\\SECRET_PATH_2",
      "/abs/SECRET_PATH_3",
      "C:rel/SECRET_PATH_4",
      "bad\x00path/SECRET_PATH_5",
      "./",
      ".",
    ];
    const report = evaluateChangeSet(emptyChangeSet, {
      ignorePaths: [...badGlobs, "z/**", "a/*.json", "a/*.json"],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(
      report.diagnostics.some((d) => d.code === "CONFIG_INVALID_IGNORE_PATH"),
      true,
    );
    assert.deepEqual(report.suppressions.ignorePaths, ["a/*.json", "z/**"]);
    const serialized = JSON.stringify(report);
    for (let i = 1; i <= 5; i += 1) {
      assert.equal(serialized.includes(`SECRET_PATH_${i}`), false);
    }
  });
});

describe("SCAN_INVALID_TARGET validation", () => {
  it("emits SCAN_INVALID_TARGET on mismatched role/format or missing required content while scanning valid peers", () => {
    const validBase = npmLock({
      "node_modules/safe": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/safe/-/safe-1.0.0.tgz",
        integrity: SHA512_A,
      },
    });
    const validHead = npmLock({
      "node_modules/safe": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/safe/-/safe-1.0.0.tgz",
        integrity: SHA512_B,
      },
    });

    const invalidTargets: GitTargetFile[] = [
      {
        path: "bad-role/package-lock.json",
        role: "lockfile",
        format: "npmrc" as unknown as "npm-v3",
        changeKind: "diff",
        baseText: validBase,
        headText: validHead,
      },
      {
        path: "missing-head/package-lock.json",
        role: "lockfile",
        format: "npm-v3",
        changeKind: "baseline",
        baseText: null,
        headText: null,
      },
      {
        path: "missing-base/pnpm-lock.yaml",
        role: "lockfile",
        format: "pnpm-v9",
        changeKind: "diff",
        baseText: null,
        headText: "lockfileVersion: '9.0'\n",
      },
      {
        path: "bad-deleted-policy/.npmrc",
        role: "policy",
        format: "npmrc",
        changeKind: "deleted",
        baseText: null,
        headText: "ignore-scripts=false\n",
      },
      {
        path: "valid/package-lock.json",
        role: "lockfile",
        format: "npm-v3",
        changeKind: "diff",
        baseText: validBase,
        headText: validHead,
      },
    ];

    const report = runScan({ targets: invalidTargets });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    const invalidDiags = report.diagnostics.filter((d) => d.code === "SCAN_INVALID_TARGET");
    assert.equal(invalidDiags.length, 4);
    assert.ok(report.findings.some((f) => f.file === "valid/package-lock.json" && f.ruleId === "LD022"));
  });

  it("rejects deleted lockfile target with non-null headText (P1-03)", () => {
    const report = runScan({
      targets: [
        {
          path: "package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "deleted",
          baseText: npmLock({}),
          headText: npmLock({}),
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some(
        (d) => d.code === "SCAN_INVALID_TARGET" && d.file === "package-lock.json",
      ),
      true,
    );
    assert.deepEqual(report.files, [
      {
        path: "package-lock.json",
        role: "lockfile",
        format: "unknown",
        changeKind: "deleted",
      },
    ]);
  });

  it("emits SCAN_MISSING_TARGET_CONTENT for deleted policy manifest-only entry without existing error (P1-03)", () => {
    const report = runScan({
      targets: [],
      files: [
        {
          path: ".npmrc",
          role: "policy",
          format: "npmrc",
          changeKind: "deleted",
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some(
        (d) => d.code === "SCAN_MISSING_TARGET_CONTENT" && d.file === ".npmrc",
      ),
      true,
    );
    assert.deepEqual(report.files, [
      {
        path: ".npmrc",
        role: "policy",
        format: "unknown",
        changeKind: "deleted",
      },
    ]);
  });

  it("deduplicates identical ignored manifest records and ignores inflated input.ignoredFileCount (P2-03)", () => {
    const report = runScan({
      targets: [],
      files: [
        {
          path: "ignored/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "ignored",
        },
        {
          path: "ignored/package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "ignored",
        },
      ],
      ignoredFileCount: 99,
    });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "pass");
    assert.equal(report.files.length, 1);
    assert.equal(report.suppressions.ignoredFileCount, 1);
  });

  it("flags baseline target conflicting with ignored manifest record for same path (P2-03)", () => {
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
          path: "package-lock.json",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "ignored",
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some(
        (d) => d.code === "SCAN_CONFLICTING_FILE_RECORD" && d.file === "package-lock.json",
      ),
      true,
    );
    assert.equal(report.files.length, 1);
    assert.deepEqual(report.files, [
      {
        path: "package-lock.json",
        role: "lockfile",
        format: "unknown",
        changeKind: "baseline",
      },
    ]);
    assert.equal(report.suppressions.ignoredFileCount, 0);
  });

  it("validates non-array option containers without throwing TypeError (P3-01)", () => {
    const emptyChangeSet: ChangeSet = { locks: [], policies: [], files: [], diagnostics: [] };
    const report = evaluateChangeSet(emptyChangeSet, {
      allowHosts: 123 as unknown as readonly string[],
      ignoreRules: null as unknown as readonly string[],
      ignorePaths: {} as unknown as readonly string[],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some((d) => d.code === "CONFIG_INVALID_ALLOW_HOST"),
      true,
    );
    assert.equal(
      report.diagnostics.some((d) => d.code === "CONFIG_INVALID_IGNORE_RULE"),
      true,
    );
    assert.equal(
      report.diagnostics.some((d) => d.code === "CONFIG_INVALID_IGNORE_PATH"),
      true,
    );
    assert.deepEqual(report.suppressions.allowHosts, []);
    assert.deepEqual(report.suppressions.ignoreRules, []);
    assert.deepEqual(report.suppressions.ignorePaths, []);
  });

  it("rejects recognized basename with mismatched role/format for manifest-only and target entries (P1-R2-01)", () => {
    const manifestReport = runScan({
      targets: [],
      files: [
        {
          path: ".npmrc",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "deleted",
        },
      ],
    });
    assert.equal(manifestReport.status, "incomplete");
    assert.equal(manifestReport.decision, "error");
    assert.equal(exitCodeForDecision(manifestReport.decision), 2);
    assert.equal(
      manifestReport.diagnostics.some(
        (d) => d.code === "SCAN_INVALID_TARGET" && d.file === ".npmrc",
      ),
      true,
    );
    assert.deepEqual(manifestReport.files, [
      {
        path: ".npmrc",
        role: "policy",
        format: "unknown",
        changeKind: "deleted",
      },
    ]);

    const targetReport = runScan({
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
    assert.equal(targetReport.status, "incomplete");
    assert.equal(targetReport.decision, "error");
    assert.equal(exitCodeForDecision(targetReport.decision), 2);
    assert.equal(
      targetReport.diagnostics.some(
        (d) => d.code === "SCAN_INVALID_TARGET" && d.file === ".npmrc",
      ),
      true,
    );
    assert.deepEqual(targetReport.files, [
      {
        path: ".npmrc",
        role: "policy",
        format: "unknown",
        changeKind: "deleted",
      },
    ]);
  });

  it("preserves manifest-only acquisition-error record with format unknown without SCAN_INVALID_TARGET (P1-R2-01)", () => {
    const report = runScan({
      targets: [],
      files: [
        {
          path: ".npmrc",
          role: "policy",
          format: "unknown",
          changeKind: "diff",
        },
      ],
      diagnostics: [
        {
          level: "error",
          code: "GIT_UNSAFE_FILE_MODE",
          file: ".npmrc",
          entryKey: null,
          message: "Unsafe file mode",
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.some((d) => d.code === "SCAN_INVALID_TARGET"),
      false,
    );
    assert.equal(
      report.diagnostics.some(
        (d) => d.code === "GIT_UNSAFE_FILE_MODE" && d.file === ".npmrc",
      ),
      true,
    );
    assert.deepEqual(report.files, [
      {
        path: ".npmrc",
        role: "policy",
        format: "unknown",
        changeKind: "diff",
      },
    ]);
  });

  it("preserves canonical policy role and baseline changeKind for duplicate identical baseline targets (P3-R2-01)", () => {
    const pkgJson = JSON.stringify({ name: "dup-pkg", version: "1.0.0" });
    const report = runScan({
      targets: [
        {
          path: "package.json",
          role: "policy",
          format: "package-json",
          changeKind: "baseline",
          baseText: null,
          headText: pkgJson,
        },
        {
          path: "package.json",
          role: "policy",
          format: "package-json",
          changeKind: "baseline",
          baseText: null,
          headText: pkgJson,
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(
      report.diagnostics.filter(
        (d) => d.code === "SCAN_DUPLICATE_TARGET" && d.file === "package.json",
      ).length,
      1,
    );
    assert.deepEqual(report.files, [
      {
        path: "package.json",
        role: "policy",
        format: "unknown",
        changeKind: "baseline",
      },
    ]);
  });

  it("normalizes errored manifest-only entry pre-marked ignored so ignoredFileCount stays 0 (P3-R3-01)", () => {
    const report = runScan({
      targets: [],
      files: [
        {
          path: "package-lock.json",
          role: "lockfile",
          format: "unknown",
          changeKind: "ignored",
        },
      ],
      diagnostics: [
        {
          level: "error",
          code: "GIT_UNSAFE_FILE_MODE",
          file: "package-lock.json",
          entryKey: null,
          message: "Unsafe file mode",
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(report.suppressions.ignoredFileCount, 0);
    assert.deepEqual(report.files, [
      {
        path: "package-lock.json",
        role: "lockfile",
        format: "unknown",
        changeKind: "diff",
      },
    ]);
  });

  it("redacts nested balanced-paren query values and preserves npm alias semver ranges in LD018 reports (P1-R3-01, P3-R3-02)", () => {
    const sentinel = "SECRET_LD018_BALANCED_PAREN";
    const report = runScan({
      targets: [
        {
          path: "package.json",
          role: "policy",
          format: "package-json",
          changeKind: "baseline",
          baseText: null,
          headText: JSON.stringify({
            name: "app",
            version: "1.0.0",
            overrides: {
              nestedUrl: `x@1.0.0(peer@https://example.org/a.tgz?token=foo(bar)${sentinel})`,
              aliasRange: "npm:alias@>=1.2.3",
            },
          }),
        },
      ],
    });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    assert.equal(JSON.stringify(report).includes(sentinel), false);
    const aliasFinding = report.findings.find((f) => f.subject === "aliasRange");
    assert.ok(aliasFinding !== undefined);
    assert.equal(aliasFinding.after, JSON.stringify("npm:alias@>=1.2.3"));
    const nestedFinding = report.findings.find((f) => f.subject === "nestedUrl");
    assert.ok(nestedFinding !== undefined);
    assert.equal(
      nestedFinding.after,
      JSON.stringify("x@1.0.0(peer@https://example.org/a.tgz?token=<redacted>)"),
    );
  });

  it("redacts Round 4 LD018 query/paren/userinfo bypasses and preserves compound semver ranges (P1-R4-01..03, P3-R4-01)", () => {
    const m1 = "SENTINEL_R4_GT_MARK";
    const m2 = "SENTINEL_R4_UNMATCHED_PAREN";
    const m3 = "SENTINEL_R4_FILE_EMAIL_AT";
    const s3 = "SENTINEL_R4_FILE_USER_SECRET";
    const report = runScan({
      targets: [
        {
          path: "package.json",
          role: "policy",
          format: "package-json",
          changeKind: "baseline",
          baseText: null,
          headText: JSON.stringify({
            name: "app",
            version: "1.0.0",
            overrides: {
              gtQuery: `https://example.org/a?token=foo>${m1}`,
              gtSpaced: `https://example.org/a?token=foo > ${m1}`,
              unmatchedParen: `x@1(peer@https://example.org/a?token=foo)${m2})`,
              nonSiblingParen: `x@1(peer@https://example.org/a?token=foo)${m2}(z)`,
              fileQueryAt: `file:pkg?email=u@${m3}`,
              fileBothAt: `file:user:${s3}@pkg?email=u@${m3}`,
              compoundRange: "npm:alias@<2.0.0 >1.2.3",
              pkgCompoundRange: "pkg@<2.0.0 >1.2.3",
            },
          }),
        },
      ],
    });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    const serialized = JSON.stringify(report);
    for (const secret of [m1, m2, m3, s3]) {
      assert.equal(serialized.includes(secret), false, `report leaked ${secret}`);
    }
    const bySubject = new Map(report.findings.map((f) => [f.subject, f.after]));
    assert.equal(
      bySubject.get("gtQuery"),
      JSON.stringify("https://example.org/a?token=<redacted>"),
    );
    assert.equal(bySubject.get("gtSpaced"), JSON.stringify("<invalid-url>"));
    assert.equal(
      bySubject.get("unmatchedParen"),
      JSON.stringify("x@1(peer@https://example.org/a?token=<redacted>"),
    );
    assert.equal(
      bySubject.get("nonSiblingParen"),
      JSON.stringify("x@1(peer@https://example.org/a?token=<redacted>"),
    );
    assert.equal(bySubject.get("fileQueryAt"), JSON.stringify("file:pkg?<redacted>"));
    assert.equal(bySubject.get("fileBothAt"), JSON.stringify("file:pkg?<redacted>"));
    assert.equal(bySubject.get("compoundRange"), JSON.stringify("npm:alias@<2.0.0 >1.2.3"));
    assert.equal(bySubject.get("pkgCompoundRange"), JSON.stringify("pkg@<2.0.0 >1.2.3"));
  });

  it("normalizes incompatible format on errored manifest-only pre-ignored .npmrc (P3-R4-02)", () => {
    const report = runScan({
      targets: [],
      files: [
        {
          path: ".npmrc",
          role: "lockfile",
          format: "npm-v3",
          changeKind: "ignored",
        },
      ],
      diagnostics: [
        {
          level: "error",
          code: "GIT_UNSAFE_FILE_MODE",
          file: ".npmrc",
          entryKey: null,
          message: "Unsafe file mode",
        },
      ],
    });
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(exitCodeForDecision(report.decision), 2);
    assert.equal(report.suppressions.ignoredFileCount, 0);
    assert.deepEqual(report.files, [
      {
        path: ".npmrc",
        role: "policy",
        format: "unknown",
        changeKind: "diff",
      },
    ]);
  });

  it("redacts Round 5 LD018 chain/nested-paren/leading-whitespace bypasses (P1-R5-01..03)", () => {
    const m1 = "SENTINEL_R5_CHAIN_UNBAL";
    const m2 = "SENTINEL_R5_NESTED_CLOSE";
    const m3 = "SENTINEL_R5_WS_FILE_MARK";
    const s3 = "SENTINEL_R5_WS_FILE_SECRET";
    const report = runScan({
      targets: [
        {
          path: "package.json",
          role: "policy",
          format: "package-json",
          changeKind: "baseline",
          baseText: null,
          headText: JSON.stringify({
            name: "app",
            version: "1.0.0",
            overrides: {
              chainUnbal: `x@1(peer@https://example.org/a?token=foo)>${m1})`,
              nestedClose: `x@1(a@1(peer@https://example.org/a?token=foo))${m2}(z)`,
              nestedSiblingClose: `x@1(a@1(peer@https://example.org/a?token=foo)(b@1))${m2}(z)`,
              leadSpaceFile: ` file:user:${s3}@pkg?email=u@${m3}`,
              leadNbspFile: `\u00a0file:user:${s3}@pkg?email=u@${m3}`,
              embeddedFile: `foo file:user:${s3}@pkg`,
            },
          }),
        },
      ],
    });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    const serialized = JSON.stringify(report);
    for (const secret of [m1, m2, m3, s3]) {
      assert.equal(serialized.includes(secret), false, `report leaked ${secret}`);
    }
    const bySubject = new Map(report.findings.map((f) => [f.subject, f.after]));
    assert.equal(
      bySubject.get("chainUnbal"),
      JSON.stringify("x@1(peer@https://example.org/a?token=<redacted>"),
    );
    assert.equal(
      bySubject.get("nestedClose"),
      JSON.stringify("x@1(a@1(peer@https://example.org/a?token=<redacted>"),
    );
    assert.equal(
      bySubject.get("nestedSiblingClose"),
      JSON.stringify("x@1(a@1(peer@https://example.org/a?token=<redacted>"),
    );
    assert.equal(bySubject.get("leadSpaceFile"), JSON.stringify(" file:pkg?<redacted>"));
    assert.equal(bySubject.get("leadNbspFile"), JSON.stringify("\u00a0file:pkg?<redacted>"));
    assert.equal(bySubject.get("embeddedFile"), JSON.stringify("foo file:pkg"));
  });

  it("normalizes incompatible metadata consistently across all errored manifest-only changeKinds (P3-R5-02)", () => {
    const cases: ReadonlyArray<{
      readonly inputKind: "ignored" | "diff" | "baseline" | "deleted";
      readonly expectedKind: "diff" | "baseline" | "deleted";
    }> = [
      { inputKind: "ignored", expectedKind: "diff" },
      { inputKind: "diff", expectedKind: "diff" },
      { inputKind: "baseline", expectedKind: "baseline" },
      { inputKind: "deleted", expectedKind: "deleted" },
    ];
    for (const c of cases) {
      const report = runScan({
        targets: [],
        files: [
          {
            path: ".npmrc",
            role: "lockfile",
            format: "npm-v3",
            changeKind: c.inputKind,
          },
        ],
        diagnostics: [
          {
            level: "error",
            code: "GIT_UNSAFE_FILE_MODE",
            file: ".npmrc",
            entryKey: null,
            message: "Unsafe file mode",
          },
        ],
      });
      assert.equal(report.status, "incomplete");
      assert.equal(report.decision, "error");
      assert.equal(exitCodeForDecision(report.decision), 2);
      assert.equal(report.suppressions.ignoredFileCount, 0);
      assert.deepEqual(report.files, [
        {
          path: ".npmrc",
          role: "policy",
          format: "unknown",
          changeKind: c.expectedKind,
        },
      ]);
    }

    const compatible = runScan({
      targets: [],
      files: [
        {
          path: ".npmrc",
          role: "policy",
          format: "npmrc",
          changeKind: "baseline",
        },
      ],
      diagnostics: [
        {
          level: "error",
          code: "GIT_UNSAFE_FILE_MODE",
          file: ".npmrc",
          entryKey: null,
          message: "Unsafe file mode",
        },
      ],
    });
    assert.equal(compatible.status, "incomplete");
    assert.equal(exitCodeForDecision(compatible.decision), 2);
    assert.deepEqual(compatible.files, [
      {
        path: ".npmrc",
        role: "policy",
        format: "npmrc",
        changeKind: "baseline",
      },
    ]);
  });

  it("redacts Round 6 LD018 embedded/multi-sibling userinfo and preserves scoped spaced paths (P1-R6-01, P1-R6-02, P3-R6-01)", () => {
    const s1 = "SENTINEL_R6_SECRET_ONE";
    const s2 = "SENTINEL_R6_SECRET_TWO";
    const report = runScan({
      targets: [
        {
          path: "package.json",
          role: "policy",
          format: "package-json",
          changeKind: "baseline",
          baseText: null,
          headText: JSON.stringify({
            name: "app",
            version: "1.0.0",
            overrides: {
              commaFile: `file:./a/b,file:user:${s1}@pkg`,
              eqGithub: `file:./a/b=github:user:${s1}@org/repo`,
              githubCommaFile: `github:org/repo,file:user:${s1}@pkg`,
              multiSibling: `file:./a/b(peer1@file:user1:${s1}@pkg1)(peer2@custom:user2:${s2}@pkg2)`,
              scopedSpacePath: "file:./my @scope/pkg",
            },
          }),
        },
      ],
    });
    assert.equal(report.status, "complete");
    assert.equal(report.decision, "block");
    const serialized = JSON.stringify(report);
    assert.equal(serialized.includes(s1), false);
    assert.equal(serialized.includes(s2), false);
    const bySubject = new Map(report.findings.map((f) => [f.subject, f.after]));
    assert.equal(bySubject.get("commaFile"), JSON.stringify("file:./a/b,file:pkg"));
    assert.equal(bySubject.get("eqGithub"), JSON.stringify("file:./a/b=github:org/repo"));
    assert.equal(bySubject.get("githubCommaFile"), JSON.stringify("github:org/repo,file:pkg"));
    assert.equal(
      bySubject.get("multiSibling"),
      JSON.stringify("file:./a/b(peer1@file:pkg1)(peer2@custom:pkg2)"),
    );
    assert.equal(bySubject.get("scopedSpacePath"), JSON.stringify("file:./my @scope/pkg"));
  });

  it("redacts Round 7 LD018 punctuation userinfo and preserves nested groups and scoped paths (P1-R7-01, P2-R7-01, P3-R7-01)", () => {
    const s1 = "SENTINEL_R7_SECRET";
    const m1 = "SENTINEL_R7_MARK";
    const baseline = runScan({
      targets: [
        {
          path: "package.json",
          role: "policy",
          format: "package-json",
          changeKind: "baseline",
          baseText: null,
          headText: JSON.stringify({
            name: "app",
            version: "1.0.0",
            overrides: {
              eqUserinfo: `file:./a/b,file:user:${s1}=@pkg`,
              commaUserinfo: `file:./a/b,file:user:${s1},@pkg`,
              semiUserinfo: `file:./a/b,file:user:${s1};@pkg`,
              siblingGtMark: `file:./a/b(p@file:user:${s1})>${m1}(q@pkg)`,
              firstSegScoped: "file:my @scope/pkg",
            },
          }),
        },
      ],
    });
    assert.equal(baseline.status, "complete");
    assert.equal(baseline.decision, "block");
    const serialized = JSON.stringify(baseline);
    assert.equal(serialized.includes(s1), false);
    assert.equal(serialized.includes(m1), false);
    const bySubject = new Map(baseline.findings.map((f) => [f.subject, f.after]));
    assert.equal(bySubject.get("eqUserinfo"), JSON.stringify("file:./a/b,file:pkg"));
    assert.equal(bySubject.get("commaUserinfo"), JSON.stringify("file:./a/b,file:pkg"));
    assert.equal(bySubject.get("semiUserinfo"), JSON.stringify("file:./a/b,file:pkg"));
    assert.equal(bySubject.get("siblingGtMark"), JSON.stringify("file:./a/b(p@file:pkg)"));
    assert.equal(bySubject.get("firstSegScoped"), JSON.stringify("file:my @scope/pkg"));

    const diffReport = runScan({
      targets: [
        {
          path: "package.json",
          role: "policy",
          format: "package-json",
          changeKind: "diff",
          baseText: JSON.stringify({
            name: "app",
            version: "1.0.0",
            overrides: {
              nested: "file:./a(p@file:pkg(q@1))",
              scoped: "file:my @scope/pkg",
            },
          }),
          headText: JSON.stringify({
            name: "app",
            version: "1.0.0",
            overrides: {
              nested: "file:./a(p@file:other(q@1))",
              scoped: "file:scope/pkg",
            },
          }),
        },
      ],
    });
    assert.equal(diffReport.status, "complete");
    assert.equal(diffReport.decision, "block");
    const nested = diffReport.findings.find((f) => f.subject === "nested");
    assert.ok(nested !== undefined);
    assert.equal(nested.before, JSON.stringify("file:./a(p@file:pkg(q@1))"));
    assert.equal(nested.after, JSON.stringify("file:./a(p@file:other(q@1))"));
    const scoped = diffReport.findings.find((f) => f.subject === "scoped");
    assert.ok(scoped !== undefined);
    assert.equal(scoped.before, JSON.stringify("file:my @scope/pkg"));
    assert.equal(scoped.after, JSON.stringify("file:scope/pkg"));
  });

  it("freezes the returned ScanReport and nested arrays/objects", () => {
    const report = evaluateChangeSet(makeSeverityMatrixChangeSet());
    assert.equal(Object.isFrozen(report), true);
    assert.equal(Object.isFrozen(report.summary), true);
    assert.equal(Object.isFrozen(report.summary.bySeverity), true);
    assert.equal(Object.isFrozen(report.files), true);
    assert.equal(Object.isFrozen(report.findings), true);
    assert.equal(Object.isFrozen(report.diagnostics), true);
    assert.equal(Object.isFrozen(report.suppressions), true);
    assert.equal(Object.isFrozen(report.suppressions.allowHosts), true);
    assert.equal(Object.isFrozen(report.offlineScope), true);
    if (report.findings.length > 0) {
      assert.equal(Object.isFrozen(report.findings[0]), true);
      assert.equal("changeKey" in report.findings[0]!, false);
      assert.equal("allowHostTarget" in report.findings[0]!, false);
    }
  });
});

describe("end-to-end temp git repo (resolveCliRefs + scanGitCommits)", () => {
  it("produces pass (0), block (1), and incomplete (2) across real git commits", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "lockdiff-scan-e2e-"));
    try {
      gitRun(tmp, ["init"]);
      gitRun(tmp, ["config", "user.email", "test@example.com"]);
      gitRun(tmp, ["config", "user.name", "Test User"]);

      const baseLock = npmLock({
        "node_modules/alpha": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/alpha/-/alpha-1.0.0.tgz",
          integrity: SHA512_A,
        },
      });
      writeFileSync(path.join(tmp, "package-lock.json"), baseLock, "utf8");
      gitRun(tmp, ["add", "package-lock.json"]);
      gitRun(tmp, ["commit", "-m", "base"]);
      const baseRef = gitRun(tmp, ["rev-parse", "HEAD"]);

      // Commit 1: harmless README change -> pass (0)
      writeFileSync(path.join(tmp, "README.md"), "hello\n", "utf8");
      gitRun(tmp, ["add", "README.md"]);
      gitRun(tmp, ["commit", "-m", "clean"]);
      const cleanRef = gitRun(tmp, ["rev-parse", "HEAD"]);

      const cleanRefs = await resolveCliRefs({ base: baseRef, head: cleanRef, cwd: tmp });
      assert.equal(cleanRefs.ok, true);
      if (cleanRefs.ok) {
        const cleanReport = await scanGitCommits({
          baseCommit: cleanRefs.baseCommit,
          headCommit: cleanRefs.headCommit,
          cwd: tmp,
        });
        assert.equal(cleanReport.status, "complete");
        assert.equal(cleanReport.decision, "pass");
        assert.equal(exitCodeForDecision(cleanReport.decision), 0);
        assert.equal(cleanReport.baseCommit, cleanRefs.baseCommit);
        assert.equal(cleanReport.headCommit, cleanRefs.headCommit);
      }

      // Commit 2: resolved host change -> block (1)
      const riskyLock = npmLock({
        "node_modules/alpha": {
          version: "1.0.0",
          resolved: "https://evil.example/alpha/-/alpha-1.0.0.tgz",
          integrity: SHA512_A,
        },
      });
      writeFileSync(path.join(tmp, "package-lock.json"), riskyLock, "utf8");
      gitRun(tmp, ["add", "package-lock.json"]);
      gitRun(tmp, ["commit", "-m", "risky"]);
      const riskyRef = gitRun(tmp, ["rev-parse", "HEAD"]);

      const riskyRefs = await resolveCliRefs({ base: baseRef, head: riskyRef, cwd: tmp });
      assert.equal(riskyRefs.ok, true);
      if (riskyRefs.ok) {
        const blockReport = await scanGitCommits({
          baseCommit: riskyRefs.baseCommit,
          headCommit: riskyRefs.headCommit,
          cwd: tmp,
        });
        assert.equal(blockReport.status, "complete");
        assert.equal(blockReport.decision, "block");
        assert.equal(exitCodeForDecision(blockReport.decision), 1);
        assert.ok(blockReport.findings.some((f) => f.ruleId === "LD010"));
      }

      // Commit 3: corrupt lockfile -> incomplete (2)
      writeFileSync(path.join(tmp, "package-lock.json"), "{corrupt", "utf8");
      gitRun(tmp, ["add", "package-lock.json"]);
      gitRun(tmp, ["commit", "-m", "corrupt"]);
      const corruptRef = gitRun(tmp, ["rev-parse", "HEAD"]);

      const corruptRefs = await resolveCliRefs({ base: baseRef, head: corruptRef, cwd: tmp });
      assert.equal(corruptRefs.ok, true);
      if (corruptRefs.ok) {
        const errReport = await scanGitCommits({
          baseCommit: corruptRefs.baseCommit,
          headCommit: corruptRefs.headCommit,
          cwd: tmp,
        });
        assert.equal(errReport.status, "incomplete");
        assert.equal(errReport.decision, "error");
        assert.equal(exitCodeForDecision(errReport.decision), 2);
        assert.ok(errReport.summary.diagnosticErrorCount >= 1);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
