import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeNpmPair } from "../../src/adapters/npm.js";
import { normalizePnpmPair } from "../../src/adapters/pnpm.js";
import { normalizePolicyPair } from "../../src/adapters/policy.js";
import { compareCodePoint } from "../../src/core/canonical.js";
import { buildChangeSet, diffLockDelta } from "../../src/core/diff.js";
import {
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type CanonicalUrl,
  type NormalizedLockDelta,
  type NormalizedPackageEntry,
  type NormalizedPnpmSnapshotEntry,
  type ScannedFile,
  type SourceKind,
  type SriSet,
} from "../../src/core/model.js";

function npmDoc(packages: Record<string, unknown>, lockfileVersion = 3): string {
  return JSON.stringify({ name: "app", lockfileVersion, packages });
}

function makeUrl(opts: {
  scheme?: string;
  hostname?: string;
  port?: number;
  pathQuery?: string;
  registryPkg?: string | null;
  isStandardRegistryTarball?: boolean;
  isGitHosted?: boolean;
  gitRepoKey?: string | null;
}): CanonicalUrl {
  const scheme = opts.scheme ?? "https";
  const hostname = opts.hostname ?? "registry.npmjs.org";
  const effectivePort = opts.port ?? (scheme === "http" ? 80 : 443);
  const hostPort = `${hostname}:${effectivePort}`;
  const pathQuery = opts.pathQuery ?? "/foo/-/foo-1.0.0.tgz";
  return {
    scheme,
    hostname,
    effectivePort,
    hostPort,
    pathQuery,
    publicUrl: `${scheme}://${hostname}${pathQuery}`,
    registryPkg: opts.registryPkg === undefined ? "foo" : opts.registryPkg,
    isStandardRegistryTarball: opts.isStandardRegistryTarball ?? true,
    isGitHosted: opts.isGitHosted ?? false,
    gitRepoKey: opts.gitRepoKey ?? null,
  };
}

function makePkg(
  locator: string,
  opts: {
    effectiveName?: string;
    version?: string;
    sourceKind?: SourceKind;
    resolvedUrl?: CanonicalUrl | null;
    integrity?: SriSet | null;
    hasInstallScript?: boolean | null;
    prepare?: boolean | null;
    bin?: Record<string, string> | null;
    hasBin?: boolean | null;
    inBundle?: boolean | null;
    patched?: boolean | null;
    isLink?: boolean | null;
    gitHosted?: boolean | null;
  } = {},
): NormalizedPackageEntry {
  const name = opts.effectiveName ?? "pkg";
  return {
    locator,
    effectiveName: evidencePresent(name),
    explicitName: evidenceAbsent(),
    derivedName: evidencePresent(name),
    version: opts.version === undefined ? evidencePresent("1.0.0") : evidencePresent(opts.version),
    sourceKind: evidencePresent(opts.sourceKind ?? "registry"),
    resolvedUrl:
      opts.resolvedUrl === null
        ? evidenceAbsent()
        : evidencePresent(opts.resolvedUrl ?? makeUrl({ registryPkg: name, pathQuery: `/${name}/-/${name}-${opts.version ?? "1.0.0"}.tgz` })),
    localPath: evidenceAbsent(),
    integrity:
      opts.integrity === null
        ? evidenceAbsent()
        : evidencePresent(opts.integrity ?? [{ alg: "sha512", digest: "AAAA" }]),
    hasInstallScript:
      opts.hasInstallScript === null || opts.hasInstallScript === undefined
        ? evidenceAbsent()
        : evidencePresent(opts.hasInstallScript),
    prepare:
      opts.prepare === null || opts.prepare === undefined
        ? evidenceUnsupported("not recorded")
        : evidencePresent(opts.prepare),
    bin: opts.bin === null || opts.bin === undefined ? evidenceAbsent() : evidencePresent(opts.bin),
    hasBin:
      opts.hasBin === null || opts.hasBin === undefined
        ? evidenceUnsupported("not recorded")
        : evidencePresent(opts.hasBin),
    inBundle:
      opts.inBundle === null || opts.inBundle === undefined
        ? evidenceAbsent()
        : evidencePresent(opts.inBundle),
    patched:
      opts.patched === null || opts.patched === undefined
        ? evidenceAbsent()
        : evidencePresent(opts.patched),
    isLink:
      opts.isLink === null || opts.isLink === undefined
        ? evidenceAbsent()
        : evidencePresent(opts.isLink),
    gitHosted:
      opts.gitHosted === null || opts.gitHosted === undefined
        ? evidencePresent(false)
        : evidencePresent(opts.gitHosted),
  };
}

function makeDelta(
  overrides: Partial<NormalizedLockDelta> = {},
): NormalizedLockDelta {
  return {
    file: "package-lock.json",
    format: "npm-v3",
    changeKind: "diff",
    changedPairs: [],
    added: [],
    removed: [],
    unchangedCount: 0,
    snapshotChangedPairs: [],
    snapshotAdded: [],
    snapshotRemoved: [],
    snapshotUnchangedCount: 0,
    overridesBase: evidenceUnsupported("unsupported"),
    overridesHead: evidenceUnsupported("unsupported"),
    patchedDependenciesBase: evidenceUnsupported("unsupported"),
    patchedDependenciesHead: evidenceUnsupported("unsupported"),
    diagnostics: [],
    ...overrides,
  };
}

function makeSnapshot(
  snapshotKey: string,
  basePackageKey: string,
  patched: NormalizedPnpmSnapshotEntry["patched"],
  optional: NormalizedPnpmSnapshotEntry["optional"] = evidenceAbsent(),
): NormalizedPnpmSnapshotEntry {
  return { snapshotKey, basePackageKey, patched, optional };
}

describe("diffLockDelta — CRIT-1 npm 3-layer cascade", () => {
  it("pairs exact locator (Layer 1), unique (name, version) hoist + SRI change (Layer 2), and unique name move+bump (Layer 3)", () => {
    const base = npmDoc({
      "": { name: "app", version: "1.0.0" },
      // Layer 1: exact locator
      "node_modules/exact-pkg": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/exact-pkg/-/exact-pkg-1.0.0.tgz",
        integrity: "sha512-AAAA",
      },
      // Layer 2: pure hoisting with SRI tampering preserved
      "node_modules/app-a/node_modules/hoist-pkg": {
        version: "2.0.0",
        resolved: "https://registry.npmjs.org/hoist-pkg/-/hoist-pkg-2.0.0.tgz",
        integrity: "sha512-BBBB",
      },
      // Layer 3: unique effectiveName move + version bump
      "node_modules/app-b/node_modules/bump-pkg": {
        version: "3.0.0",
        resolved: "https://registry.npmjs.org/bump-pkg/-/bump-pkg-3.0.0.tgz",
        integrity: "sha512-CCCC",
      },
      // Unmatched removal
      "node_modules/removed-pkg": {
        version: "0.1.0",
        resolved: "https://registry.npmjs.org/removed-pkg/-/removed-pkg-0.1.0.tgz",
        integrity: "sha512-DDDD",
      },
    });
    const head = npmDoc({
      "": { name: "app", version: "1.0.0" },
      "node_modules/exact-pkg": {
        version: "1.0.1",
        resolved: "https://registry.npmjs.org/exact-pkg/-/exact-pkg-1.0.1.tgz",
        integrity: "sha512-EEEE",
      },
      "node_modules/hoist-pkg": {
        version: "2.0.0",
        resolved: "https://registry.npmjs.org/hoist-pkg/-/hoist-pkg-2.0.0.tgz",
        integrity: "sha512-TAMPERED",
      },
      "node_modules/bump-pkg": {
        version: "3.1.0",
        resolved: "https://registry.npmjs.org/bump-pkg/-/bump-pkg-3.1.0.tgz",
        integrity: "sha512-FFFF",
      },
      "node_modules/added-pkg": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/added-pkg/-/added-pkg-1.0.0.tgz",
        integrity: "sha512-GGGG",
      },
    });

    const delta = normalizeNpmPair("package-lock.json", base, head);
    const result = diffLockDelta(delta);

    assert.equal(result.diagnostics.length, 0);
    assert.equal(result.ambiguousGroups.length, 0);
    assert.deepEqual(
      result.modified.map((m) => ({
        layer: m.matchLayer,
        base: m.base.locator,
        head: m.head.locator,
      })),
      [
        {
          layer: "name_unique",
          base: "node_modules/app-b/node_modules/bump-pkg",
          head: "node_modules/bump-pkg",
        },
        {
          layer: "exact",
          base: "node_modules/exact-pkg",
          head: "node_modules/exact-pkg",
        },
        {
          layer: "name_version",
          base: "node_modules/app-a/node_modules/hoist-pkg",
          head: "node_modules/hoist-pkg",
        },
      ],
    );

    // Layer 2 preserved SRI difference for LD022
    const hoisted = result.modified.find((m) => m.matchLayer === "name_version")!;
    assert.deepEqual(hoisted.base.integrity, evidencePresent([{ alg: "sha512", digest: "BBBB" }]));
    assert.deepEqual(hoisted.head.integrity, evidencePresent([{ alg: "sha512", digest: "TAMPERED" }]));

    assert.deepEqual(result.added.map((e) => e.locator), ["node_modules/added-pkg"]);
    assert.deepEqual(result.removed.map((e) => e.locator), ["node_modules/removed-pkg"]);
    assert.deepEqual(result.pnpmPatchedAdded, []);
  });

  it("skips Layer 2 (name_version) for pnpm-v9", () => {
    const delta = makeDelta({
      file: "pnpm-lock.yaml",
      format: "pnpm-v9",
      removed: [
        makePkg("foo@1.0.0(a@1)", { effectiveName: "foo", version: "1.0.0" }),
        makePkg("foo@2.0.0", { effectiveName: "foo", version: "2.0.0" }),
      ],
      added: [
        makePkg("foo@1.0.0(a@2)", { effectiveName: "foo", version: "1.0.0" }),
        makePkg("foo@2.1.0", { effectiveName: "foo", version: "2.1.0" }),
      ],
    });
    const result = diffLockDelta(delta);

    // Without Layer 2, both versions remain together in ambiguousGroups for effectiveName "foo"
    assert.equal(result.modified.length, 0);
    assert.equal(result.ambiguousGroups.length, 1);
    assert.equal(result.ambiguousGroups[0]?.effectiveName, "foo");
    assert.equal(result.ambiguousGroups[0]?.removed.length, 2);
    assert.equal(result.ambiguousGroups[0]?.added.length, 2);
    assert.equal(result.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(result.diagnostics.length, 0);
  });

  it("excludes entries with unknown effectiveName from Layer 2 and Layer 3 matching", () => {
    const unknownRem: NormalizedPackageEntry = {
      ...makePkg("node_modules/bad-rem"),
      effectiveName: evidenceUnknown("untrusted secret reason", "NPM_BAD_NAME"),
    };
    const unknownAdd: NormalizedPackageEntry = {
      ...makePkg("node_modules/bad-add"),
      effectiveName: evidenceUnknown("another untrusted reason", "NPM_BAD_NAME"),
    };
    const delta = makeDelta({ removed: [unknownRem], added: [unknownAdd] });
    const result = diffLockDelta(delta);

    assert.equal(result.modified.length, 0);
    assert.equal(result.ambiguousGroups.length, 0);
    assert.deepEqual(result.removed.map((e) => e.locator), ["node_modules/bad-rem"]);
    assert.deepEqual(result.added.map((e) => e.locator), ["node_modules/bad-add"]);
    assert.equal(result.diagnostics.length, 2);
    assert.ok(result.diagnostics.every((d) => d.level === "error" && d.code === "NPM_BAD_NAME"));
    assert.ok(result.diagnostics.every((d) => !d.message.includes("secret")));
  });
});

describe("diffLockDelta — CRIT-2 multi-copy AmbiguousGroup conservation", () => {
  it("marks legitimate npm dedupe [T, T] -> [T] as tupleConserved", () => {
    const base = npmDoc({
      "": { name: "app", version: "1.0.0" },
      "node_modules/a/node_modules/dup": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
        integrity: "sha512-AAAA",
      },
      "node_modules/b/node_modules/dup": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
        integrity: "sha512-AAAA",
      },
    });
    const head = npmDoc({
      "": { name: "app", version: "1.0.0" },
      "node_modules/dup": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
        integrity: "sha512-AAAA",
      },
    });
    const result = diffLockDelta(normalizeNpmPair("package-lock.json", base, head));

    assert.equal(result.diagnostics.length, 0);
    assert.equal(result.modified.length, 0);
    assert.equal(result.ambiguousGroups.length, 1);
    assert.equal(result.ambiguousGroups[0]?.effectiveName, "dup");
    assert.equal(result.ambiguousGroups[0]?.removed.length, 2);
    assert.equal(result.ambiguousGroups[0]?.added.length, 1);
    assert.equal(result.ambiguousGroups[0]?.tupleConserved, true);
  });

  it("marks uniform un-hoist [T] -> [T, T] as tupleConserved", () => {
    const delta = makeDelta({
      removed: [makePkg("node_modules/dup", { effectiveName: "dup", version: "1.0.0" })],
      added: [
        makePkg("node_modules/a/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
        makePkg("node_modules/b/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
      ],
    });
    const result = diffLockDelta(delta);

    assert.equal(result.diagnostics.length, 0);
    assert.equal(result.ambiguousGroups.length, 1);
    assert.equal(result.ambiguousGroups[0]?.tupleConserved, true);
  });

  it("marks legitimate multi-version pnpm bump chalk@4.1.1->4.1.2 + chalk@5.2.0->5.3.0 as tupleConserved", () => {
    const baseYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  chalk@4.1.1:",
      "    resolution: {integrity: sha512-AAA1}",
      "  chalk@5.2.0:",
      "    resolution: {integrity: sha512-BBB1}",
      "snapshots:",
      "  chalk@4.1.1: {}",
      "  chalk@5.2.0: {}",
    ].join("\n");
    const headYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  chalk@4.1.2:",
      "    resolution: {integrity: sha512-AAA2}",
      "  chalk@5.3.0:",
      "    resolution: {integrity: sha512-BBB2}",
      "snapshots:",
      "  chalk@4.1.2: {}",
      "  chalk@5.3.0: {}",
    ].join("\n");

    const delta = normalizePnpmPair("pnpm-lock.yaml", baseYaml, headYaml);
    const result = diffLockDelta(delta);

    assert.equal(result.diagnostics.length, 0);
    assert.equal(result.ambiguousGroups.length, 1);
    assert.equal(result.ambiguousGroups[0]?.effectiveName, "chalk");
    assert.equal(result.ambiguousGroups[0]?.tupleConserved, true);
  });

  it("marks legitimate sha1 append alongside unchanged sha512 across multi-version bump as tupleConserved", () => {
    const delta = makeDelta({
      removed: [
        makePkg("node_modules/a/node_modules/dup", {
          effectiveName: "dup",
          version: "1.0.0",
          integrity: [{ alg: "sha512", digest: "AAAA" }],
        }),
        makePkg("node_modules/b/node_modules/dup", {
          effectiveName: "dup",
          version: "2.0.0",
          integrity: [{ alg: "sha512", digest: "BBBB" }],
        }),
      ],
      added: [
        makePkg("node_modules/c/node_modules/dup", {
          effectiveName: "dup",
          version: "1.0.1",
          integrity: [
            { alg: "sha1", digest: "LEGACY1" },
            { alg: "sha512", digest: "AAAA2" },
          ],
        }),
        makePkg("node_modules/d/node_modules/dup", {
          effectiveName: "dup",
          version: "2.0.1",
          integrity: [{ alg: "sha512", digest: "BBBB2" }],
        }),
      ],
    });
    const result = diffLockDelta(delta);
    assert.equal(result.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(result.diagnostics.length, 0);
  });
});

describe("diffLockDelta — CRIT-3 pnpm packages vs snapshots aggregation", () => {
  it("aggregates multi-context patched:true, ignores peer-dep churn, and tracks in-place flips", () => {
    const baseYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  churn@1.0.0:",
      "    resolution: {integrity: sha512-CCCC}",
      "  multi@1.0.0:",
      "    resolution: {integrity: sha512-MMMM}",
      "  flip@1.0.0:",
      "    resolution: {integrity: sha512-FFFF}",
      "  opt@1.0.0:",
      "    resolution: {integrity: sha512-OOOO}",
      "snapshots:",
      "  churn@1.0.0(peer@1.0.0):",
      "    patched: true",
      "  flip@1.0.0(a@1):",
      "    patched: false",
      "  flip@1.0.0(b@1):",
      "    patched: true",
      "  opt@1.0.0:",
      "    patched: true",
      "    optional: false",
    ].join("\n");
    const headYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  churn@1.0.0:",
      "    resolution: {integrity: sha512-CCCC}",
      "  multi@1.0.0:",
      "    resolution: {integrity: sha512-MMMM}",
      "  flip@1.0.0:",
      "    resolution: {integrity: sha512-FFFF}",
      "  opt@1.0.0:",
      "    resolution: {integrity: sha512-OOOO}",
      "snapshots:",
      "  churn@1.0.0(peer@2.0.0):",
      "    patched: true",
      "  multi@1.0.0(x@1):",
      "    patched: true",
      "  multi@1.0.0(y@1):",
      "    patched: true",
      "  flip@1.0.0(a@1):",
      "    patched: true",
      "  flip@1.0.0(b@1):",
      "    patched: true",
      "    optional: true",
      "  opt@1.0.0:",
      "    patched: true",
      "    optional: true",
    ].join("\n");

    const delta = normalizePnpmPair("pnpm-lock.yaml", baseYaml, headYaml);
    const result = diffLockDelta(delta);

    assert.equal(result.diagnostics.length, 0);
    assert.deepEqual(result.pnpmPatchedAdded, [
      {
        basePackageKey: "flip@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["flip@1.0.0(a@1)"],
      },
      {
        basePackageKey: "multi@1.0.0",
        addedContextCount: 2,
        totalHeadContextCount: 2,
        snapshotKeys: ["multi@1.0.0(x@1)", "multi@1.0.0(y@1)"],
      },
    ]);
  });

  it("handles baseline new pnpm-lock.yaml with patched snapshots", () => {
    const headYaml = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  foo@1.0.0:",
      "    resolution: {integrity: sha512-AAAA}",
      "snapshots:",
      "  foo@1.0.0(a@1):",
      "    patched: true",
      "  foo@1.0.0(b@1):",
      "    patched: true",
    ].join("\n");
    const result = diffLockDelta(normalizePnpmPair("pnpm-lock.yaml", null, headYaml));

    assert.equal(result.changeKind, "baseline");
    assert.equal(result.diagnostics.length, 0);
    assert.deepEqual(result.pnpmPatchedAdded, [
      {
        basePackageKey: "foo@1.0.0",
        addedContextCount: 2,
        totalHeadContextCount: 2,
        snapshotKeys: ["foo@1.0.0(a@1)", "foo@1.0.0(b@1)"],
      },
    ]);
  });

  it("skips snapshots with unknown patched status from pnpmPatchedAdded while preserving diagnostic", () => {
    const delta = makeDelta({
      file: "pnpm-lock.yaml",
      format: "pnpm-v9",
      snapshotAdded: [
        makeSnapshot("foo@1.0.0(a@1)", "foo@1.0.0", evidenceUnknown("bad patched", "PNPM_BAD_PATCHED")),
        makeSnapshot("foo@1.0.0(b@1)", "foo@1.0.0", evidencePresent(true)),
      ],
    });
    const result = diffLockDelta(delta);

    assert.deepEqual(result.pnpmPatchedAdded, [
      {
        basePackageKey: "foo@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["foo@1.0.0(b@1)"],
      },
    ]);
    assert.ok(result.diagnostics.some((d) => d.level === "error" && d.entryKey === "foo@1.0.0(a@1)"));
    assert.ok(result.diagnostics.every((d) => !d.message.includes("bad patched")));
  });
});

describe("buildChangeSet — cross-layer adapter contracts & determinism", () => {
  it("preserves Layer B skip on untouched corrupt legacy entry (complete, 0 diagnostics)", () => {
    const corrupt = {
      version: 99999,
      resolved: "not a valid url %%%",
      integrity: "bogus",
      hasInstallScript: "maybe",
    };
    const base = npmDoc({
      "": { name: "app", version: "1.0.0" },
      "node_modules/legacy": corrupt,
      "node_modules/clean": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/clean/-/clean-1.0.0.tgz",
        integrity: "sha512-AAAA",
      },
    });
    const head = npmDoc({
      "": { name: "app", version: "1.0.0" },
      "node_modules/legacy": corrupt,
      "node_modules/clean": {
        version: "1.0.1",
        resolved: "https://registry.npmjs.org/clean/-/clean-1.0.1.tgz",
        integrity: "sha512-BBBB",
      },
    });

    const lockDelta = normalizeNpmPair("package-lock.json", base, head);
    const changeSet = buildChangeSet({
      lockDeltas: [lockDelta],
      policyDeltas: [],
      files: [{ path: "package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" }],
    });

    assert.equal(changeSet.diagnostics.length, 0);
    assert.equal(changeSet.locks[0]?.modified.length, 1);
    assert.equal(changeSet.locks[0]?.modified[0]?.head.locator, "node_modules/clean");
  });

  it("propagates Evidence.unknown diagnostic on changed corrupt entry", () => {
    const base = npmDoc({
      "": { name: "app", version: "1.0.0" },
      "node_modules/bad": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/bad/-/bad-1.0.0.tgz",
        integrity: "sha512-AAAA",
      },
    });
    const head = npmDoc({
      "": { name: "app", version: "1.0.0" },
      "node_modules/bad": {
        version: "1.0.0",
        resolved: "not a valid url",
        integrity: "sha512-AAAA",
      },
    });

    const lockDelta = normalizeNpmPair("package-lock.json", base, head);
    const changeSet = buildChangeSet({
      lockDeltas: [lockDelta],
      policyDeltas: [],
      files: [{ path: "package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" }],
    });

    assert.ok(changeSet.diagnostics.some((d) => d.level === "error" && d.entryKey === "node_modules/bad"));
  });

  it("integrates policy changes and deletions (.npmrc, pnpm-workspace.yaml, package.json)", () => {
    const npmrcDelta = normalizePolicyPair(".npmrc", "npmrc", "ignore-scripts=true\n", null);
    const wsDelta = normalizePolicyPair(
      "pnpm-workspace.yaml",
      "pnpm-workspace",
      "trustPolicy: no-downgrade\n",
      "trustPolicy: off\n",
    );
    const pkgDelta = normalizePolicyPair(
      "package.json",
      "package-json",
      JSON.stringify({ name: "app" }),
      JSON.stringify({ name: "app", allowScripts: { esbuild: true } }),
    );
    const files: ScannedFile[] = [
      { path: "pnpm-workspace.yaml", role: "policy", format: "pnpm-workspace", changeKind: "diff" },
      { path: ".npmrc", role: "policy", format: "npmrc", changeKind: "deleted" },
      { path: "package.json", role: "policy", format: "package-json", changeKind: "diff" },
    ];

    const cs = buildChangeSet({ lockDeltas: [], policyDeltas: [wsDelta, npmrcDelta, pkgDelta], files });

    assert.equal(cs.diagnostics.length, 0);
    assert.deepEqual(
      cs.policies.map((p) => p.file),
      [".npmrc", "package.json", "pnpm-workspace.yaml"],
    );
    assert.deepEqual(
      cs.files.map((f) => f.path),
      [".npmrc", "package.json", "pnpm-workspace.yaml"],
    );
  });

  it("produces byte-identical canonical JSON across shuffled inputs using code-point order ('Z' < 'a')", () => {
    const deltaZ = makeDelta({
      file: "Z-lock/package-lock.json",
      added: [
        makePkg("node_modules/a", { effectiveName: "a" }),
        makePkg("node_modules/Z", { effectiveName: "Z" }),
      ],
      removed: [
        makePkg("node_modules/x", { effectiveName: "x" }),
        makePkg("node_modules/B", { effectiveName: "B" }),
      ],
    });
    const deltaA = makeDelta({
      file: "a-lock/package-lock.json",
      added: [
        makePkg("node_modules/Z", { effectiveName: "Z" }),
        makePkg("node_modules/a", { effectiveName: "a" }),
      ],
    });
    const files: ScannedFile[] = [
      { path: "a-lock/package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" },
      { path: "Z-lock/package-lock.json", role: "lockfile", format: "npm-v3", changeKind: "diff" },
    ];

    assert.equal(compareCodePoint("Z", "a"), -1);

    const cs1 = buildChangeSet({ lockDeltas: [deltaZ, deltaA], policyDeltas: [], files });
    const cs2 = buildChangeSet({
      lockDeltas: [
        makeDelta({
          ...deltaA,
          added: [...deltaA.added].reverse(),
        }),
        makeDelta({
          ...deltaZ,
          added: [...deltaZ.added].reverse(),
          removed: [...deltaZ.removed].reverse(),
        }),
      ],
      policyDeltas: [],
      files: [...files].reverse(),
    });

    assert.equal(JSON.stringify(cs1), JSON.stringify(cs2));
    assert.deepEqual(cs1.locks.map((l) => l.file), ["Z-lock/package-lock.json", "a-lock/package-lock.json"]);
    assert.deepEqual(cs1.locks[0]?.added.map((e) => e.locator), ["node_modules/Z", "node_modules/a"]);
    assert.deepEqual(cs1.locks[0]?.removed.map((e) => e.locator), ["node_modules/B", "node_modules/x"]);
  });

  it("breaks nullable diagnostic key ties deterministically (null before empty string)", () => {
    const cs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [],
      files: [],
      diagnostics: [
        { level: "error", code: "SAME", file: "", entryKey: "", message: "msg" },
        { level: "error", code: "SAME", file: null, entryKey: "", message: "msg" },
        { level: "error", code: "SAME", file: "", entryKey: null, message: "msg" },
        { level: "error", code: "SAME", file: null, entryKey: null, message: "msg" },
      ],
    });
    const csReversed = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [],
      files: [],
      diagnostics: [
        { level: "error", code: "SAME", file: null, entryKey: null, message: "msg" },
        { level: "error", code: "SAME", file: "", entryKey: null, message: "msg" },
        { level: "error", code: "SAME", file: null, entryKey: "", message: "msg" },
        { level: "error", code: "SAME", file: "", entryKey: "", message: "msg" },
      ],
    });

    assert.deepEqual(cs.diagnostics, csReversed.diagnostics);
    assert.deepEqual(
      cs.diagnostics.map((d) => [d.file, d.entryKey]),
      [
        [null, null],
        [null, ""],
        ["", null],
        ["", ""],
      ],
    );
  });
});

describe("diffLockDelta — Round 1 regression fixes (Step-1 increases, neutral metadata, pnpm peer context)", () => {
  it("allows ordinary Step-1 risk increases across moved copies without DIFF_AMBIGUOUS_SECURITY_SWAP", () => {
    // Two identical moved copies where one gains a bin command (LD030)
    const binGain = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
          makePkg("node_modules/b/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
          makePkg("node_modules/d/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            bin: { cli: "bin/cli.js" },
          }),
        ],
      }),
    );
    assert.equal(binGain.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(binGain.diagnostics.length, 0);

    // One copy gains hasInstallScript: true (LD001)
    const installGain = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
          makePkg("node_modules/b/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
          makePkg("node_modules/d/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            hasInstallScript: true,
          }),
        ],
      }),
    );
    assert.equal(installGain.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(installGain.diagnostics.length, 0);

    // One copy switches to a new HTTPS standard registry host (LD010)
    const newHostUrl = makeUrl({
      scheme: "https",
      hostname: "npm.internal.example",
      pathQuery: "/dup/-/dup-1.0.0.tgz",
      registryPkg: "dup",
      isStandardRegistryTarball: true,
    });
    const hostGain = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
          makePkg("node_modules/b/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
          makePkg("node_modules/d/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            resolvedUrl: newHostUrl,
          }),
        ],
      }),
    );
    assert.equal(hostGain.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(hostGain.diagnostics.length, 0);

    // Uniform un-hoist where the extra copy gains bin
    const unhoistBin = diffLockDelta(
      makeDelta({
        removed: [makePkg("node_modules/dup", { effectiveName: "dup", version: "1.0.0" })],
        added: [
          makePkg("node_modules/a/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
          makePkg("node_modules/b/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            bin: { cli: "bin/cli.js" },
          }),
        ],
      }),
    );
    assert.equal(unhoistBin.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(unhoistBin.diagnostics.length, 0);
  });

  it("allows same-version directional sha1 append during dedupe and rejects the reverse", () => {
    const appendAllowed = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "AAAA" }],
          }),
          makePkg("node_modules/b/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "AAAA" }],
          }),
        ],
        added: [
          makePkg("node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            integrity: [
              { alg: "sha1", digest: "CCCC" },
              { alg: "sha512", digest: "AAAA" },
            ],
          }),
        ],
      }),
    );
    assert.equal(appendAllowed.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(appendAllowed.diagnostics.length, 0);

    const removeRejected = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            integrity: [
              { alg: "sha1", digest: "CCCC" },
              { alg: "sha512", digest: "AAAA" },
            ],
          }),
        ],
        added: [
          makePkg("node_modules/a/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "AAAA" }],
          }),
          makePkg("node_modules/b/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "AAAA" }],
          }),
        ],
      }),
    );
    assert.equal(removeRejected.ambiguousGroups[0]?.tupleConserved, false);
    assert.ok(removeRejected.diagnostics.some((d) => d.code === "DIFF_AMBIGUOUS_SECURITY_SWAP"));
  });

  it("treats absent vs false install flag and omitted vs equal explicitName as neutral during dedupe", () => {
    const installNeutral = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            hasInstallScript: null,
          }),
          makePkg("node_modules/b/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            hasInstallScript: null,
          }),
        ],
        added: [
          makePkg("node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            hasInstallScript: false,
          }),
        ],
      }),
    );
    assert.equal(installNeutral.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(installNeutral.diagnostics.length, 0);

    const aliasNeutral = diffLockDelta(
      makeDelta({
        removed: [
          {
            ...makePkg("node_modules/a/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
            explicitName: evidenceAbsent(),
            derivedName: evidencePresent("dup"),
          },
          {
            ...makePkg("node_modules/b/node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
            explicitName: evidenceAbsent(),
            derivedName: evidencePresent("dup"),
          },
        ],
        added: [
          {
            ...makePkg("node_modules/dup", { effectiveName: "dup", version: "1.0.0" }),
            explicitName: evidencePresent("dup"),
            derivedName: evidencePresent("dup"),
          },
        ],
      }),
    );
    assert.equal(aliasNeutral.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(aliasNeutral.diagnostics.length, 0);
  });

  it("does not cancel pnpm patched snapshots across unrelated peer contexts or optional changes", () => {
    const unrelatedPeer = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        snapshotRemoved: [
          makeSnapshot("dup@1.0.0(react@1)", "dup@1.0.0", evidencePresent(true), evidencePresent(false)),
        ],
        snapshotAdded: [
          makeSnapshot("dup@1.0.0(other@2)", "dup@1.0.0", evidencePresent(true), evidencePresent(false)),
        ],
      }),
    );
    assert.deepEqual(unrelatedPeer.pnpmPatchedAdded, [
      {
        basePackageKey: "dup@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["dup@1.0.0(other@2)"],
      },
    ]);

    const optionalFlip = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        snapshotRemoved: [
          makeSnapshot("dup@1.0.0(react@1)", "dup@1.0.0", evidencePresent(true), evidencePresent(true)),
        ],
        snapshotAdded: [
          makeSnapshot("dup@1.0.0(react@2)", "dup@1.0.0", evidencePresent(true), evidencePresent(false)),
        ],
      }),
    );
    assert.deepEqual(optionalFlip.pnpmPatchedAdded, [
      {
        basePackageKey: "dup@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["dup@1.0.0(react@2)"],
      },
    ]);

    const samePeerVersionChurn = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        snapshotRemoved: [
          makeSnapshot("dup@1.0.0(react@1)", "dup@1.0.0", evidencePresent(true), evidencePresent(false)),
        ],
        snapshotAdded: [
          makeSnapshot("dup@1.0.0(react@2)", "dup@1.0.0", evidencePresent(true), evidenceAbsent()),
        ],
      }),
    );
    assert.deepEqual(samePeerVersionChurn.pnpmPatchedAdded, []);
  });

  it("keeps pnpm totalHeadContextCount delta-only and invariant to unrelated optional edits", () => {
    const withoutOptionalEdit = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        snapshotChangedPairs: [
          {
            key: "flip@1.0.0(a@1)",
            base: makeSnapshot("flip@1.0.0(a@1)", "flip@1.0.0", evidencePresent(false)),
            head: makeSnapshot("flip@1.0.0(a@1)", "flip@1.0.0", evidencePresent(true)),
          },
        ],
      }),
    );
    const withOptionalEdit = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        snapshotChangedPairs: [
          {
            key: "flip@1.0.0(a@1)",
            base: makeSnapshot("flip@1.0.0(a@1)", "flip@1.0.0", evidencePresent(false)),
            head: makeSnapshot("flip@1.0.0(a@1)", "flip@1.0.0", evidencePresent(true)),
          },
          {
            key: "flip@1.0.0(b@1)",
            base: makeSnapshot("flip@1.0.0(b@1)", "flip@1.0.0", evidencePresent(true), evidencePresent(false)),
            head: makeSnapshot("flip@1.0.0(b@1)", "flip@1.0.0", evidencePresent(true), evidencePresent(true)),
          },
        ],
      }),
    );
    assert.deepEqual(withOptionalEdit.pnpmPatchedAdded, withoutOptionalEdit.pnpmPatchedAdded);
    assert.equal(withOptionalEdit.pnpmPatchedAdded[0]?.totalHeadContextCount, 1);
  });
});

describe("diffLockDelta — Round 2 regressions (Step-1 ordering, SHA-1 append, nested pnpm peers)", () => {
  it("allows uniform expansion [plain] -> [bin, bin]", () => {
    const res = diffLockDelta(
      makeDelta({
        removed: [makePkg("node_modules/dup", { effectiveName: "dup", version: "1.0.0" })],
        added: [
          makePkg("node_modules/a/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            bin: { cli: "bin/cli.js" },
          }),
          makePkg("node_modules/b/node_modules/dup", {
            effectiveName: "dup",
            version: "1.0.0",
            bin: { cli: "bin/cli.js" },
          }),
        ],
      }),
    );
    assert.equal(res.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(res.diagnostics.length, 0);
  });

  it("matches [bin(cli), plain] -> [bin(cli)+install, bin(other)] regardless of locator order", () => {
    const remA = makePkg("node_modules/a/node_modules/dup", {
      effectiveName: "dup",
      version: "1.0.0",
      bin: { cli: "bin/cli.js" },
    });
    const remB = makePkg("node_modules/b/node_modules/dup", {
      effectiveName: "dup",
      version: "1.0.0",
    });
    const addA = makePkg("node_modules/c/node_modules/dup", {
      effectiveName: "dup",
      version: "1.0.0",
      bin: { cli: "bin/cli.js" },
      hasInstallScript: true,
    });
    const addB = makePkg("node_modules/d/node_modules/dup", {
      effectiveName: "dup",
      version: "1.0.0",
      bin: { other: "bin/other.js" },
    });

    const forward = diffLockDelta(makeDelta({ removed: [remA, remB], added: [addA, addB] }));
    assert.equal(forward.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(forward.diagnostics.length, 0);

    const reversed = diffLockDelta(
      makeDelta({
        removed: [
          { ...remB, locator: "node_modules/a/node_modules/dup" },
          { ...remA, locator: "node_modules/b/node_modules/dup" },
        ],
        added: [
          { ...addB, locator: "node_modules/c/node_modules/dup" },
          { ...addA, locator: "node_modules/d/node_modules/dup" },
        ],
      }),
    );
    assert.equal(reversed.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(reversed.diagnostics.length, 0);
  });

  it("matches [registry, tarball] -> [directory, git] regardless of locator order", () => {
    const tarballUrl = makeUrl({
      hostname: "cdn.example.com",
      pathQuery: "/dup-1.0.0.tgz",
      registryPkg: null,
      isStandardRegistryTarball: false,
    });
    const gitUrl = makeUrl({
      scheme: "git+https",
      hostname: "github.com",
      pathQuery: "/org/dup.git",
      registryPkg: null,
      isStandardRegistryTarball: false,
      isGitHosted: true,
      gitRepoKey: "github.com:org/dup",
    });
    const reg = (locator: string) =>
      makePkg(locator, { effectiveName: "dup", version: "1.0.0", sourceKind: "registry" });
    const tar = (locator: string) =>
      makePkg(locator, {
        effectiveName: "dup",
        version: "1.0.0",
        sourceKind: "tarball",
        resolvedUrl: tarballUrl,
      });
    const dir = (locator: string): NormalizedPackageEntry => ({
      ...makePkg(locator, {
        effectiveName: "dup",
        version: "1.0.0",
        sourceKind: "directory",
        resolvedUrl: null,
        integrity: null,
      }),
      localPath: evidencePresent({ kind: "within_repo", normalizedPath: "vendor/dup" }),
    });
    const git = (locator: string) =>
      makePkg(locator, {
        effectiveName: "dup",
        version: "1.0.0",
        sourceKind: "git",
        resolvedUrl: gitUrl,
        integrity: null,
        gitHosted: true,
      });

    const forward = diffLockDelta(
      makeDelta({
        removed: [reg("node_modules/a/node_modules/dup"), tar("node_modules/b/node_modules/dup")],
        added: [dir("node_modules/c/node_modules/dup"), git("node_modules/d/node_modules/dup")],
      }),
    );
    assert.equal(forward.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(forward.diagnostics.length, 0);

    const reversed = diffLockDelta(
      makeDelta({
        removed: [tar("node_modules/a/node_modules/dup"), reg("node_modules/b/node_modules/dup")],
        added: [git("node_modules/c/node_modules/dup"), dir("node_modules/d/node_modules/dup")],
      }),
    );
    assert.equal(reversed.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(reversed.diagnostics.length, 0);
  });

  it("matches directional SHA-1 append [S+A, S] -> [S+A+B, S+C] regardless of locator order", () => {
    const s = { alg: "sha512" as const, digest: "SSSS" };
    const a = { alg: "sha1" as const, digest: "AAAA" };
    const b = { alg: "sha1" as const, digest: "BBBB" };
    const c = { alg: "sha1" as const, digest: "CCCC" };

    const forward = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", { effectiveName: "dup", integrity: [s, a] }),
          makePkg("node_modules/b/node_modules/dup", { effectiveName: "dup", integrity: [s] }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", { effectiveName: "dup", integrity: [s, a, b] }),
          makePkg("node_modules/d/node_modules/dup", { effectiveName: "dup", integrity: [s, c] }),
        ],
      }),
    );
    assert.equal(forward.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(forward.diagnostics.length, 0);

    const reversed = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", { effectiveName: "dup", integrity: [s, a] }),
          makePkg("node_modules/b/node_modules/dup", { effectiveName: "dup", integrity: [s] }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", { effectiveName: "dup", integrity: [s, c] }),
          makePkg("node_modules/d/node_modules/dup", { effectiveName: "dup", integrity: [s, a, b] }),
        ],
      }),
    );
    assert.equal(reversed.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(reversed.diagnostics.length, 0);
  });

  it("distinguishes nested pnpm peer identities while canceling nested peer version churn", () => {
    const makeYaml = (snapshotKey: string) =>
      [
        "lockfileVersion: '9.0'",
        "packages:",
        "  dup@1.0.0:",
        "    resolution: {integrity: sha512-AAAA}",
        "snapshots:",
        `  "${snapshotKey}":`,
        "    patched: true",
      ].join("\n");

    const renamedNested = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(react@1(a@1))"),
        makeYaml("dup@1.0.0(react@1(b@1))"),
      ),
    );
    assert.deepEqual(renamedNested.pnpmPatchedAdded, [
      {
        basePackageKey: "dup@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["dup@1.0.0(react@1(b@1))"],
      },
    ]);

    const removedNested = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(react@1(a@1))"),
        makeYaml("dup@1.0.0(react@1)"),
      ),
    );
    assert.deepEqual(removedNested.pnpmPatchedAdded, [
      {
        basePackageKey: "dup@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["dup@1.0.0(react@1)"],
      },
    ]);

    const versionChurnNested = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(react@1(a@1))"),
        makeYaml("dup@1.0.0(react@2(a@2))"),
      ),
    );
    assert.deepEqual(versionChurnNested.pnpmPatchedAdded, []);
  });
});

describe("diffLockDelta — Round 3 regressions (non-uniform expansion & peer collision)", () => {
  it("allows legitimate non-uniform expansions via real npm normalization", () => {
    const plain = {
      version: "1.0.0",
      resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
      integrity: "sha512-AAAA",
    };
    const withBin = {
      ...plain,
      bin: { cli: "bin/cli.js" },
    };
    const withInstall = {
      ...plain,
      hasInstallScript: true,
    };

    const base = npmDoc({
      "": { name: "app", version: "1.0.0" },
      "node_modules/a/node_modules/dup": plain,
      "node_modules/b/node_modules/dup": withBin,
    });

    const addInstall = diffLockDelta(
      normalizeNpmPair(
        "package-lock.json",
        base,
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/c/node_modules/dup": plain,
          "node_modules/d/node_modules/dup": withBin,
          "node_modules/e/node_modules/dup": withInstall,
        }),
      ),
    );
    assert.equal(addInstall.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(addInstall.diagnostics.length, 0);

    const dupBin = diffLockDelta(
      normalizeNpmPair(
        "package-lock.json",
        base,
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/c/node_modules/dup": plain,
          "node_modules/d/node_modules/dup": withBin,
          "node_modules/e/node_modules/dup": withBin,
        }),
      ),
    );
    assert.equal(dupBin.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(dupBin.diagnostics.length, 0);

    const doubleInstall = diffLockDelta(
      normalizeNpmPair(
        "package-lock.json",
        base,
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/c/node_modules/dup": withInstall,
          "node_modules/d/node_modules/dup": withInstall,
          "node_modules/e/node_modules/dup": withBin,
        }),
      ),
    );
    assert.equal(doubleInstall.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(doubleInstall.diagnostics.length, 0);
  });

  it("prevents nested peer tree serialization collisions with leaf peer names", () => {
    const makeYaml = (snapshotKey: string) =>
      [
        "lockfileVersion: '9.0'",
        "packages:",
        "  dup@1.0.0:",
        "    resolution: {integrity: sha512-AAAA}",
        "snapshots:",
        `  "${snapshotKey}":`,
        "    patched: true",
      ].join("\n");

    const collisionA = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(x@1(a@1))"),
        makeYaml("dup@1.0.0(1:x|1:a@1)"),
      ),
    );
    assert.deepEqual(collisionA.pnpmPatchedAdded, [
      {
        basePackageKey: "dup@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["dup@1.0.0(1:x|1:a@1)"],
      },
    ]);

    const collisionB = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(x@1(a@1))"),
        makeYaml("dup@1.0.0(1:x|3:1:a@1)"),
      ),
    );
    assert.deepEqual(collisionB.pnpmPatchedAdded, [
      {
        basePackageKey: "dup@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["dup@1.0.0(1:x|3:1:a@1)"],
      },
    ]);
  });
});

describe("diffLockDelta — Round 4 regressions (budget-feasible expansion & nested npm alias chains)", () => {
  it("finds a feasible budget-conserving assignment for [git, registry+bin(cli)] -> [directory, git+bin(cli), git+bin(cli)]", () => {
    const gitEntry = {
      version: "1.0.0",
      resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
    };
    const regBinEntry = {
      version: "1.0.0",
      resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
      integrity: "sha512-AAAA",
      bin: { cli: "bin/cli.js" },
    };
    const dirEntry = {
      version: "1.0.0",
      resolved: "file:vendor/dup",
    };
    const gitBinEntry = {
      version: "1.0.0",
      resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
      bin: { cli: "bin/cli.js" },
    };

    const forward = diffLockDelta(
      normalizeNpmPair(
        "package-lock.json",
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/a/node_modules/dup": gitEntry,
          "node_modules/b/node_modules/dup": regBinEntry,
        }),
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/c/node_modules/dup": dirEntry,
          "node_modules/d/node_modules/dup": gitBinEntry,
          "node_modules/e/node_modules/dup": gitBinEntry,
        }),
      ),
    );
    assert.equal(forward.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(forward.diagnostics.length, 0);

    const reversed = diffLockDelta(
      normalizeNpmPair(
        "package-lock.json",
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/a/node_modules/dup": regBinEntry,
          "node_modules/b/node_modules/dup": gitEntry,
        }),
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/c/node_modules/dup": gitBinEntry,
          "node_modules/d/node_modules/dup": gitBinEntry,
          "node_modules/e/node_modules/dup": dirEntry,
        }),
      ),
    );
    assert.equal(reversed.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(reversed.diagnostics.length, 0);
  });

  it("preserves full nested @npm: alias chains in pnpm patched context signatures", () => {
    const makeYaml = (snapshotKey: string) =>
      [
        "lockfileVersion: '9.0'",
        "packages:",
        "  dup@1.0.0:",
        "    resolution: {integrity: sha512-AAAA}",
        "snapshots:",
        `  "${snapshotKey}":`,
        "    patched: true",
      ].join("\n");

    const renamed = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(x@npm:y@npm:a@1)"),
        makeYaml("dup@1.0.0(x@npm:y@npm:b@1)"),
      ),
    );
    assert.deepEqual(renamed.pnpmPatchedAdded, [
      {
        basePackageKey: "dup@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["dup@1.0.0(x@npm:y@npm:b@1)"],
      },
    ]);

    const versionBump = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(x@npm:y@npm:a@1)"),
        makeYaml("dup@1.0.0(x@npm:y@npm:a@2)"),
      ),
    );
    assert.deepEqual(versionBump.pnpmPatchedAdded, []);
  });
});

describe("diffLockDelta — Round 5 regressions (17-unit 135-cmd expansion, split-flow clones, scoped embedded '@')", () => {
  it("accepts feasible 17-unit expansion with 135 bin commands regardless of locator order", () => {
    const bigBin: Record<string, string> = {};
    for (let i = 0; i < 135; i += 1) {
      bigBin[`cmd-${i}`] = `bin/cmd-${i}.js`;
    }
    const gitEntry = {
      version: "1.0.0",
      resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
    };
    const regBinEntry = {
      version: "1.0.0",
      resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
      integrity: "sha512-AAAA",
      bin: bigBin,
    };
    const dirEntry = {
      version: "1.0.0",
      resolved: "file:vendor/dup",
    };
    const gitBinEntry = {
      version: "1.0.0",
      resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
      bin: bigBin,
    };

    const headFwd: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
      "node_modules/d0/node_modules/dup": dirEntry,
    };
    const headRev: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
    };
    for (let i = 0; i < 16; i += 1) {
      headFwd[`node_modules/g${i}/node_modules/dup`] = gitBinEntry;
      headRev[`node_modules/g${i}/node_modules/dup`] = gitBinEntry;
    }
    headRev["node_modules/z0/node_modules/dup"] = dirEntry;

    const fwd = diffLockDelta(
      normalizeNpmPair(
        "package-lock.json",
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/a/node_modules/dup": gitEntry,
          "node_modules/b/node_modules/dup": regBinEntry,
        }),
        npmDoc(headFwd),
      ),
    );
    assert.equal(fwd.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(fwd.diagnostics.length, 0);

    const rev = diffLockDelta(
      normalizeNpmPair(
        "package-lock.json",
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/a/node_modules/dup": regBinEntry,
          "node_modules/b/node_modules/dup": gitEntry,
        }),
        npmDoc(headRev),
      ),
    );
    assert.equal(rev.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(rev.diagnostics.length, 0);
  });

  it("handles split-flow clone expansion across both git and registry+bin entries", () => {
    const gitEntry = {
      version: "1.0.0",
      resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
    };
    const regBinEntry = {
      version: "1.0.0",
      resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
      integrity: "sha512-AAAA",
      bin: { cli: "bin/cli.js" },
    };
    const dirEntry = {
      version: "1.0.0",
      resolved: "file:vendor/dup",
    };
    const gitBinEntry = {
      version: "1.0.0",
      resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
      bin: { cli: "bin/cli.js" },
    };
    // Base: [git, reg+bin] (surplusGit=2, surplusBin=2, surplusDir=1, maxClones=2)
    // Feasible split: git->dir, reg+bin->git+bin, clone(reg+bin)->git+bin, clone(git)->git+bin
    const res = diffLockDelta(
      normalizeNpmPair(
        "package-lock.json",
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/a/node_modules/dup": gitEntry,
          "node_modules/b/node_modules/dup": regBinEntry,
        }),
        npmDoc({
          "": { name: "app", version: "1.0.0" },
          "node_modules/c/node_modules/dup": dirEntry,
          "node_modules/d/node_modules/dup": gitBinEntry,
          "node_modules/e/node_modules/dup": gitBinEntry,
          "node_modules/f/node_modules/dup": gitBinEntry,
        }),
      ),
    );
    assert.equal(res.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(res.diagnostics.length, 0);
  });

  it("distinguishes scoped peer identities containing embedded '@' after scope", () => {
    const makeYaml = (snapshotKey: string) =>
      [
        "lockfileVersion: '9.0'",
        "packages:",
        "  dup@1.0.0:",
        "    resolution: {integrity: sha512-AAAA}",
        "snapshots:",
        `  "${snapshotKey}":`,
        "    patched: true",
      ].join("\n");

    const renamed = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(x@npm:@s@a/pkg@1)"),
        makeYaml("dup@1.0.0(x@npm:@s@b/pkg@1)"),
      ),
    );
    assert.deepEqual(renamed.pnpmPatchedAdded, [
      {
        basePackageKey: "dup@1.0.0",
        addedContextCount: 1,
        totalHeadContextCount: 1,
        snapshotKeys: ["dup@1.0.0(x@npm:@s@b/pkg@1)"],
      },
    ]);

    const versionBump = diffLockDelta(
      normalizePnpmPair(
        "pnpm-lock.yaml",
        makeYaml("dup@1.0.0(x@npm:@s@a/pkg@1)"),
        makeYaml("dup@1.0.0(x@npm:@s@a/pkg@2)"),
      ),
    );
    assert.deepEqual(versionBump.pnpmPatchedAdded, []);
  });
});
