import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeNpmPair } from "../../src/adapters/npm.js";
import { normalizePnpmPair } from "../../src/adapters/pnpm.js";
import { normalizePolicyPair } from "../../src/adapters/policy.js";
import { buildChangeSet, diffLockDelta } from "../../src/core/diff.js";
import {
  evidenceAbsent,
  evidencePresent,
  evidenceUnknown,
  evidenceUnsupported,
  type CanonicalUrl,
  type NormalizedLockDelta,
  type NormalizedPackageEntry,
  type PolicyDelta,
  type SourceKind,
  type SriSet,
} from "../../src/core/model.js";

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
  const pathQuery = opts.pathQuery ?? "/dup/-/dup-1.0.0.tgz";
  return {
    scheme,
    hostname,
    effectivePort,
    hostPort: `${hostname}:${effectivePort}`,
    pathQuery,
    publicUrl: `${scheme}://${hostname}${pathQuery}`,
    registryPkg: opts.registryPkg === undefined ? "dup" : opts.registryPkg,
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
  const name = opts.effectiveName ?? "dup";
  return {
    locator,
    effectiveName: evidencePresent(name),
    explicitName: evidenceAbsent(),
    derivedName: evidencePresent(name),
    version: evidencePresent(opts.version ?? "1.0.0"),
    sourceKind: evidencePresent(opts.sourceKind ?? "registry"),
    resolvedUrl:
      opts.resolvedUrl === null
        ? evidenceAbsent()
        : evidencePresent(
            opts.resolvedUrl ??
              makeUrl({ registryPkg: name, pathQuery: `/${name}/-/${name}-${opts.version ?? "1.0.0"}.tgz` }),
          ),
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

function makeDelta(overrides: Partial<NormalizedLockDelta> = {}): NormalizedLockDelta {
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

function assertSwapDetected(result: ReturnType<typeof diffLockDelta>, expectedName = "dup"): void {
  assert.equal(result.ambiguousGroups.length, 1);
  assert.equal(result.ambiguousGroups[0]?.effectiveName, expectedName);
  assert.equal(result.ambiguousGroups[0]?.tupleConserved, false);
  assert.ok(
    result.diagnostics.some(
      (d) =>
        d.level === "error" &&
        d.code === "DIFF_AMBIGUOUS_SECURITY_SWAP" &&
        d.entryKey === expectedName,
    ),
  );
}

describe("T-DIFF-01 — cross-entry security attribute swaps", () => {
  const hostA = makeUrl({ hostname: "a.example", registryPkg: null, isStandardRegistryTarball: false });
  const hostB = makeUrl({ hostname: "b.example", registryPkg: null, isStandardRegistryTarball: false });

  it("detects hasInstallScript x host swap with identical cardinalities", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", { resolvedUrl: hostA, hasInstallScript: true }),
          makePkg("node_modules/y/node_modules/dup", { resolvedUrl: hostB, hasInstallScript: false }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", { resolvedUrl: hostB, hasInstallScript: true }),
          makePkg("node_modules/q/node_modules/dup", { resolvedUrl: hostA, hasInstallScript: false }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects prepare x host swap with identical cardinalities", () => {
    const result = diffLockDelta(
      makeDelta({
        format: "pnpm-v9",
        removed: [
          makePkg("dup@1.0.0(a)", { resolvedUrl: hostA, prepare: true }),
          makePkg("dup@1.0.0(b)", { resolvedUrl: hostB, prepare: false }),
        ],
        added: [
          makePkg("dup@1.0.0(c)", { resolvedUrl: hostB, prepare: true }),
          makePkg("dup@1.0.0(d)", { resolvedUrl: hostA, prepare: false }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects bin x host swap with identical cardinalities", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", { resolvedUrl: hostA, bin: { cli: "bin/a.js" } }),
          makePkg("node_modules/y/node_modules/dup", { resolvedUrl: hostB, bin: null }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", { resolvedUrl: hostB, bin: { cli: "bin/a.js" } }),
          makePkg("node_modules/q/node_modules/dup", { resolvedUrl: hostA, bin: null }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects sourceKind x hasInstallScript swap", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", { sourceKind: "registry", hasInstallScript: false }),
          makePkg("node_modules/y/node_modules/dup", { sourceKind: "tarball", resolvedUrl: hostA, hasInstallScript: true }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", { sourceKind: "registry", hasInstallScript: true }),
          makePkg("node_modules/q/node_modules/dup", { sourceKind: "tarball", resolvedUrl: hostA, hasInstallScript: false }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects cross-attribute swap even across bumped versions", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", { version: "1.0.0", resolvedUrl: hostA, hasInstallScript: true }),
          makePkg("node_modules/y/node_modules/dup", { version: "2.0.0", resolvedUrl: hostB, hasInstallScript: false }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", { version: "1.0.1", resolvedUrl: hostB, hasInstallScript: true }),
          makePkg("node_modules/q/node_modules/dup", { version: "2.0.1", resolvedUrl: hostA, hasInstallScript: false }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("still emits DIFF_AMBIGUOUS_SECURITY_SWAP when a decoy medium-risk bin addition accompanies a swap (TM-06)", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", { resolvedUrl: hostA, hasInstallScript: true }),
          makePkg("node_modules/y/node_modules/dup", { resolvedUrl: hostB, hasInstallScript: false }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", {
            resolvedUrl: hostB,
            hasInstallScript: true,
            bin: { decoy: "decoy.js" },
          }),
          makePkg("node_modules/q/node_modules/dup", { resolvedUrl: hostA, hasInstallScript: false }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects bin target path swap on duplicate moved entries with identical bin flag", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", {
            resolvedUrl: hostA,
            bin: { cli: "bin/safe-a.js" },
            hasBin: true,
          }),
          makePkg("node_modules/y/node_modules/dup", {
            resolvedUrl: hostB,
            bin: { cli: "bin/safe-b.js" },
            hasBin: true,
          }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", {
            resolvedUrl: hostA,
            bin: { cli: "bin/safe-b.js" },
            hasBin: true,
          }),
          makePkg("node_modules/q/node_modules/dup", {
            resolvedUrl: hostB,
            bin: { cli: "bin/safe-a.js" },
            hasBin: true,
          }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects 2-to-1 shrinking swap [T(install=true, host=A), T(install=false, host=B)] -> [T(install=true, host=B)]", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", { resolvedUrl: hostA, hasInstallScript: true }),
          makePkg("node_modules/y/node_modules/dup", { resolvedUrl: hostB, hasInstallScript: false }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", { resolvedUrl: hostB, hasInstallScript: true }),
        ],
      }),
    );
    assertSwapDetected(result);
  });
});

describe("T-DIFF-01 — integrity & pathQuery tampering across duplicates/bumps", () => {
  it("detects tampered integrity on moved duplicate same-version locators", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "GOOD1" }],
          }),
          makePkg("node_modules/y/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "GOOD2" }],
          }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "GOOD1" }],
          }),
          makePkg("node_modules/q/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "EVIL2" }],
          }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects tampered pathQuery on moved duplicate same-version locators", () => {
    const urlA = makeUrl({ pathQuery: "/dup/-/dup-1.0.0.tgz?rev=1" });
    const urlEvil = makeUrl({ pathQuery: "/dup/-/dup-1.0.0.tgz?rev=2" });
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", { version: "1.0.0", resolvedUrl: urlA }),
          makePkg("node_modules/y/node_modules/dup", { version: "1.0.0", resolvedUrl: urlA }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", { version: "1.0.0", resolvedUrl: urlA }),
          makePkg("node_modules/q/node_modules/dup", { version: "1.0.0", resolvedUrl: urlEvil }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects integrity drop (sha512 -> absent) on one copy during multi-version bump", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "AAA1" }],
          }),
          makePkg("node_modules/y/node_modules/dup", {
            version: "2.0.0",
            integrity: [{ alg: "sha512", digest: "BBB1" }],
          }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", {
            version: "1.0.1",
            integrity: [{ alg: "sha512", digest: "AAA2" }],
          }),
          makePkg("node_modules/q/node_modules/dup", {
            version: "2.0.1",
            integrity: null,
          }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects integrity downgrade (sha512 -> sha1) on one copy during multi-version bump", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "AAA1" }],
          }),
          makePkg("node_modules/y/node_modules/dup", {
            version: "2.0.0",
            integrity: [{ alg: "sha512", digest: "BBB1" }],
          }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", {
            version: "1.0.1",
            integrity: [{ alg: "sha512", digest: "AAA2" }],
          }),
          makePkg("node_modules/q/node_modules/dup", {
            version: "2.0.1",
            integrity: [{ alg: "sha1", digest: "WEAK" }],
          }),
        ],
      }),
    );
    assertSwapDetected(result);
  });
});

describe("T-DIFF-01 — delimiter collision & Evidence.unknown fail-closed propagation", () => {
  it("prevents separator-collision false pairing on (effectiveName, version) containing |, :, @, \\0", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/rem-a", {
            effectiveName: "a|1:b",
            version: "c\0d@e",
          }),
        ],
        added: [
          makePkg("node_modules/add-a", {
            effectiveName: "a",
            version: "1:b|c\0d@e",
          }),
        ],
      }),
    );

    assert.equal(result.modified.length, 0);
    assert.equal(result.ambiguousGroups.length, 0);
    assert.deepEqual(result.removed.map((e) => e.locator), ["node_modules/rem-a"]);
    assert.deepEqual(result.added.map((e) => e.locator), ["node_modules/add-a"]);
  });

  it("prevents separator-collision false conservation inside bin maps", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/x/node_modules/dup", {
            bin: { "a|1:b": "x\0y" },
          }),
          makePkg("node_modules/y/node_modules/dup", {
            bin: { c: "d" },
          }),
        ],
        added: [
          makePkg("node_modules/p/node_modules/dup", {
            bin: { a: "1:b|x\0y" },
          }),
          makePkg("node_modules/q/node_modules/dup", {
            bin: { c: "d" },
          }),
        ],
      }),
    );

    assertSwapDetected(result);
  });

  it("fails closed when synthetic NormalizedLockDelta has Evidence.unknown and empty diagnostics (including localPath.value.kind === 'unknown')", () => {
    const entryWithUnknownField: NormalizedPackageEntry = {
      ...makePkg("node_modules/unknown-field"),
      localPath: evidencePresent({
        kind: "unknown",
        reason: "TOP_SECRET_PATH_SENTINEL",
        code: "SYNTH_LOCAL_UNKNOWN",
      }),
    };
    const delta = makeDelta({
      added: [entryWithUnknownField],
      diagnostics: [],
    });
    const result = diffLockDelta(delta);

    assert.equal(result.diagnostics.length, 1);
    assert.equal(result.diagnostics[0]?.level, "error");
    assert.equal(result.diagnostics[0]?.code, "SYNTH_LOCAL_UNKNOWN");
    assert.equal(result.diagnostics[0]?.entryKey, "node_modules/unknown-field");
    assert.ok(!result.diagnostics[0]!.message.includes("TOP_SECRET_PATH_SENTINEL"));
  });

  it("fails closed on ambiguous group containing Evidence.unknown (tupleConserved === false)", () => {
    const badPkg: NormalizedPackageEntry = {
      ...makePkg("node_modules/x/node_modules/dup"),
      integrity: evidenceUnknown("SECRET_SRI_SENTINEL"),
    };
    const goodPkg = makePkg("node_modules/y/node_modules/dup");
    const result = diffLockDelta(
      makeDelta({
        removed: [badPkg, goodPkg],
        added: [
          makePkg("node_modules/p/node_modules/dup"),
          makePkg("node_modules/q/node_modules/dup"),
        ],
      }),
    );

    assertSwapDetected(result);
    assert.ok(result.diagnostics.some((d) => d.code === "DIFF_UNKNOWN_EVIDENCE"));
    assert.ok(result.diagnostics.every((d) => !d.message.includes("SECRET_SRI_SENTINEL")));
  });

  it("fails closed when synthetic PolicyDelta has Evidence.unknown and empty diagnostics", () => {
    const policyDelta: PolicyDelta = {
      file: ".npmrc",
      format: "npmrc",
      changeKind: "diff",
      base: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceUnknown("SECRET_TOKEN_SENTINEL", "NPMRC_BAD_URL"),
        scopedRegistries: evidenceAbsent(),
      },
      head: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceAbsent(),
        scopedRegistries: evidenceAbsent(),
      },
      diagnostics: [],
    };
    const cs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [policyDelta],
      files: [{ path: ".npmrc", role: "policy", format: "npmrc", changeKind: "diff" }],
    });

    assert.equal(cs.diagnostics.length, 1);
    assert.equal(cs.diagnostics[0]?.level, "error");
    assert.equal(cs.diagnostics[0]?.code, "NPMRC_BAD_URL");
    assert.equal(cs.diagnostics[0]?.file, ".npmrc");
    assert.ok(!cs.diagnostics[0]!.message.includes("SECRET_TOKEN_SENTINEL"));
  });

  it("fails closed when synthetic PolicyDelta has unknown inside PatchedDependencyEntry", () => {
    const policyDelta: PolicyDelta = {
      file: "pnpm-workspace.yaml",
      format: "pnpm-workspace",
      changeKind: "diff",
      base: {
        allowBuilds: evidenceAbsent(),
        onlyBuiltDependencies: evidenceAbsent(),
        ignoredBuiltDependencies: evidenceAbsent(),
        dangerouslyAllowAllBuilds: evidenceAbsent(),
        trustPolicy: evidenceAbsent(),
        trustPolicyExclude: evidenceAbsent(),
        minimumReleaseAge: evidenceAbsent(),
        overrides: evidenceAbsent(),
        patchedDependencies: evidenceAbsent(),
      },
      head: {
        allowBuilds: evidenceAbsent(),
        onlyBuiltDependencies: evidenceAbsent(),
        ignoredBuiltDependencies: evidenceAbsent(),
        dangerouslyAllowAllBuilds: evidenceAbsent(),
        trustPolicy: evidenceAbsent(),
        trustPolicyExclude: evidenceAbsent(),
        minimumReleaseAge: evidenceAbsent(),
        overrides: evidenceAbsent(),
        patchedDependencies: evidencePresent({
          "pkg@1.0.0": {
            key: "pkg@1.0.0",
            path: evidencePresent("patches/pkg.patch"),
            hash: evidenceUnknown("SECRET_HASH_SENTINEL"),
          },
        }),
      },
      diagnostics: [],
    };
    const cs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [policyDelta],
      files: [{ path: "pnpm-workspace.yaml", role: "policy", format: "pnpm-workspace", changeKind: "diff" }],
    });

    assert.equal(cs.diagnostics.length, 1);
    assert.equal(cs.diagnostics[0]?.level, "error");
    assert.equal(cs.diagnostics[0]?.code, "DIFF_UNKNOWN_EVIDENCE");
    assert.equal(cs.diagnostics[0]?.file, "pnpm-workspace.yaml");
    assert.ok(!cs.diagnostics[0]!.message.includes("SECRET_HASH_SENTINEL"));
  });

  it("fails closed when synthetic NormalizedLockDelta has unknown in overrides or patchedDependencies entries", () => {
    const delta = makeDelta({
      format: "pnpm-v9",
      file: "pnpm-lock.yaml",
      overridesHead: evidenceUnknown("SECRET_OVERRIDE_SENTINEL", "SYNTH_OVERRIDE_BAD"),
      patchedDependenciesHead: evidencePresent({
        "dep@1.0.0": {
          key: "dep@1.0.0",
          path: evidencePresent("patches/dep.patch"),
          hash: evidenceUnknown("SECRET_LOCK_HASH_SENTINEL"),
        },
      }),
      diagnostics: [],
    });
    const result = diffLockDelta(delta);

    assert.ok(
      result.diagnostics.some(
        (d) => d.level === "error" && d.code === "SYNTH_OVERRIDE_BAD" && d.entryKey === null,
      ),
    );
    assert.ok(
      result.diagnostics.some(
        (d) => d.level === "error" && d.code === "DIFF_UNKNOWN_EVIDENCE" && d.entryKey === "dep@1.0.0",
      ),
    );
    assert.ok(result.diagnostics.every((d) => !d.message.includes("SECRET_OVERRIDE_SENTINEL")));
    assert.ok(result.diagnostics.every((d) => !d.message.includes("SECRET_LOCK_HASH_SENTINEL")));
  });
});

describe("T-DIFF-01 — Round 1 security regressions (same-version swaps, stack limits, diagnostic indexing)", () => {
  it("detects same-version SRI x hasInstallScript swap on identical URL", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAA" }],
            hasInstallScript: true,
          }),
          makePkg("node_modules/b/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
            hasInstallScript: false,
          }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAA" }],
            hasInstallScript: false,
          }),
          makePkg("node_modules/d/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
            hasInstallScript: true,
          }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects same-version pathQuery x hasInstallScript swap", () => {
    const q1 = makeUrl({ pathQuery: "/dup/-/dup-1.0.0.tgz?rev=1" });
    const q2 = makeUrl({ pathQuery: "/dup/-/dup-1.0.0.tgz?rev=2" });
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", {
            version: "1.0.0",
            resolvedUrl: q1,
            hasInstallScript: true,
          }),
          makePkg("node_modules/b/node_modules/dup", {
            version: "1.0.0",
            resolvedUrl: q2,
            hasInstallScript: false,
          }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", {
            version: "1.0.0",
            resolvedUrl: q1,
            hasInstallScript: false,
          }),
          makePkg("node_modules/d/node_modules/dup", {
            version: "1.0.0",
            resolvedUrl: q2,
            hasInstallScript: true,
          }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects 2-to-1 shrinking bin x SRI swap", () => {
    const result = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAA" }],
            bin: { cli: "bin/a.js" },
          }),
          makePkg("node_modules/b/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
            bin: null,
          }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
            bin: { cli: "bin/a.js" },
          }),
        ],
      }),
    );
    assertSwapDetected(result);
  });

  it("detects install flag transfer between duplicated version buckets", () => {
    const pnpmResult = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        removed: [
          makePkg("dup@1.0.0(a)", { version: "1.0.0", hasInstallScript: true }),
          makePkg("dup@1.0.0(b)", { version: "1.0.0", hasInstallScript: false }),
          makePkg("dup@2.0.0(c)", { version: "2.0.0", hasInstallScript: false }),
        ],
        added: [
          makePkg("dup@1.0.0(d)", { version: "1.0.0", hasInstallScript: false }),
          makePkg("dup@2.0.0(e)", { version: "2.0.0", hasInstallScript: true }),
        ],
      }),
    );
    assertSwapDetected(pnpmResult);

    const npmResult = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", { version: "1.0.0", hasInstallScript: true }),
          makePkg("node_modules/b/node_modules/dup", { version: "1.0.0", hasInstallScript: false }),
          makePkg("node_modules/c/node_modules/dup", { version: "2.0.0", hasInstallScript: false }),
          makePkg("node_modules/c2/node_modules/dup", { version: "2.0.0", hasInstallScript: false }),
        ],
        added: [
          makePkg("node_modules/d/node_modules/dup", { version: "1.0.0", hasInstallScript: false }),
          makePkg("node_modules/e/node_modules/dup", { version: "2.0.0", hasInstallScript: true }),
          makePkg("node_modules/e2/node_modules/dup", { version: "2.0.0", hasInstallScript: false }),
        ],
      }),
    );
    assertSwapDetected(npmResult);

    // When npm Layer 2 uniquely pairs (dup, 2.0.0), the flag flip stays visible on modified[0] for LD001
    const npmLayer2 = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", { version: "1.0.0", hasInstallScript: true }),
          makePkg("node_modules/b/node_modules/dup", { version: "1.0.0", hasInstallScript: false }),
          makePkg("node_modules/c/node_modules/dup", { version: "2.0.0", hasInstallScript: false }),
        ],
        added: [
          makePkg("node_modules/d/node_modules/dup", { version: "1.0.0", hasInstallScript: false }),
          makePkg("node_modules/e/node_modules/dup", { version: "2.0.0", hasInstallScript: true }),
        ],
      }),
    );
    assert.equal(npmLayer2.modified.length, 1);
    assert.equal(npmLayer2.modified[0]?.matchLayer, "name_version");
    assert.deepEqual(npmLayer2.modified[0]?.base.hasInstallScript, evidencePresent(false));
    assert.deepEqual(npmLayer2.modified[0]?.head.hasInstallScript, evidencePresent(true));
  });

  it("aggregates 130,000+ diagnostics from a real .npmrc pair without RangeError", () => {
    const lines = ["registry=https://registry.npmjs.org/"];
    for (let i = 0; i < 65_001; i += 1) {
      lines.push("registry=https://registry.npmjs.org/");
    }
    const text = lines.join("\n") + "\n";
    const policyDelta = normalizePolicyPair(".npmrc", "npmrc", text, text);
    assert.ok(policyDelta.diagnostics.length >= 130_000);

    const cs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [policyDelta],
      files: [{ path: ".npmrc", role: "policy", format: "npmrc", changeKind: "diff" }],
    });
    assert.equal(cs.diagnostics.length, policyDelta.diagnostics.length);
  });

  it("preserves independent unknown diagnostics and deduplicates real pnpm overrides errors", () => {
    // Unrelated error at same locator must not suppress unknown integrity diagnostic
    const badPkg: NormalizedPackageEntry = {
      ...makePkg("node_modules/bad"),
      resolvedUrl: evidenceUnknown("SECRET_URL_SENTINEL", "NPM_INVALID_URL"),
      integrity: evidenceUnknown("SECRET_SRI_SENTINEL", "NPM_INVALID_SRI"),
    };
    const lockRes = diffLockDelta(
      makeDelta({
        added: [badPkg],
        diagnostics: [
          {
            level: "error",
            code: "NPM_INVALID_URL",
            file: "package-lock.json",
            entryKey: "node_modules/bad",
            message: "Invalid resolved URL",
          },
        ],
      }),
    );
    assert.equal(lockRes.diagnostics.filter((d) => d.code === "NPM_INVALID_URL").length, 1);
    assert.equal(lockRes.diagnostics.filter((d) => d.code === "NPM_INVALID_SRI").length, 1);

    // Policy error on allowScripts must not suppress independent unknown overrides
    const policyDelta: PolicyDelta = {
      file: "package.json",
      format: "package-json",
      changeKind: "diff",
      base: {
        allowScripts: evidenceAbsent(),
        overrides: evidenceAbsent(),
        pnpmOnlyBuiltDependencies: evidenceAbsent(),
        pnpmNeverBuiltDependencies: evidenceAbsent(),
        pnpmOverrides: evidenceAbsent(),
        pnpmPatchedDependencies: evidenceAbsent(),
      },
      head: {
        allowScripts: evidenceUnknown("SECRET_ALLOW", "POLICY_INVALID_FIELD"),
        overrides: evidenceUnknown("SECRET_OVERRIDES", "POLICY_INVALID_FIELD"),
        pnpmOnlyBuiltDependencies: evidenceAbsent(),
        pnpmNeverBuiltDependencies: evidenceAbsent(),
        pnpmOverrides: evidenceAbsent(),
        pnpmPatchedDependencies: evidenceAbsent(),
      },
      diagnostics: [
        {
          level: "error",
          code: "POLICY_INVALID_FIELD",
          file: "package.json",
          entryKey: "allowScripts",
          message: "Invalid allowScripts",
        },
      ],
    };
    const cs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [policyDelta],
      files: [{ path: "package.json", role: "policy", format: "package-json", changeKind: "diff" }],
    });
    assert.equal(cs.diagnostics.length, 2);
    assert.ok(cs.diagnostics.some((d) => d.entryKey === "allowScripts"));
    assert.ok(cs.diagnostics.some((d) => d.entryKey === "overrides"));

    // Real pnpm overrides: { dep: 9 } emits exactly one PNPM_INVALID_OVERRIDES diagnostic
    const headYaml = [
      "lockfileVersion: '9.0'",
      "overrides:",
      "  dep: 9",
      "packages: {}",
      "snapshots: {}",
    ].join("\n");
    const pnpmRes = diffLockDelta(normalizePnpmPair("pnpm-lock.yaml", null, headYaml));
    const overrideErrs = pnpmRes.diagnostics.filter((d) => d.code === "PNPM_INVALID_OVERRIDES");
    assert.equal(overrideErrs.length, 1);
    assert.equal(overrideErrs[0]?.entryKey, "dep");
  });

  it("handles 10,000 unknown entries in linear time", () => {
    const count = 10_000;
    const added: NormalizedPackageEntry[] = [];
    for (let i = 0; i < count; i += 1) {
      added.push({
        ...makePkg(`node_modules/pkg-${i}`, { effectiveName: `pkg-${i}` }),
        integrity: evidenceUnknown("bad", "SYNTH_SRI_BAD"),
      });
    }
    const start = performance.now();
    const res = diffLockDelta(makeDelta({ added }));
    const elapsedMs = performance.now() - start;

    assert.equal(res.diagnostics.length, count);
    assert.ok(elapsedMs < 2_000, `Expected <2000ms for 10,000 unknown entries, got ${elapsedMs}ms`);
  });
});

describe("T-DIFF-01 — Round 2 security regressions (bin command transfer, non-quadratic matching, switch integrity, diagnostic masking)", () => {
  it("detects bin command reassignment onto an already-nonempty bin map (real npm normalization)", () => {
    const base = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/a/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAA",
          bin: { cli: "bin/a.js" },
        },
        "node_modules/b/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAB",
          bin: { existing: "bin/e.js" },
        },
      },
    });
    const headSameTarget = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/c/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAB",
          bin: { existing: "bin/e.js", cli: "bin/a.js" },
        },
      },
    });
    assertSwapDetected(diffLockDelta(normalizeNpmPair("package-lock.json", base, headSameTarget)));

    const headChangedTarget = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/c/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAB",
          bin: { existing: "bin/e.js", cli: "bin/evil.js" },
        },
      },
    });
    assertSwapDetected(diffLockDelta(normalizeNpmPair("package-lock.json", base, headChangedTarget)));

    // 3-to-2 partial command transfer (still no surplus for "cli")
    const base3 = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/a/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAA",
          bin: { cli: "bin/a.js" },
        },
        "node_modules/b/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAB",
          bin: { existing: "bin/e.js" },
        },
        "node_modules/z/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAC",
        },
      },
    });
    const head2 = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/c/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAB",
          bin: { existing: "bin/e.js", cli: "bin/a.js" },
        },
        "node_modules/y/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-SHAC",
        },
      },
    });
    assertSwapDetected(diffLockDelta(normalizeNpmPair("package-lock.json", base3, head2)));
  });

  it("handles 2,000 moved copies with changed strong digests in linear time", () => {
    const count = 2_000;
    const basePkgsIdentical: Record<string, unknown> = { "": { name: "app", version: "1.0.0" } };
    const headPkgsIdentical: Record<string, unknown> = { "": { name: "app", version: "1.0.0" } };
    for (let i = 0; i < count; i += 1) {
      basePkgsIdentical[`node_modules/a${i}/node_modules/dup`] = {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
        integrity: "sha512-AAAA",
      };
      headPkgsIdentical[`node_modules/b${i}/node_modules/dup`] = {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
        integrity: "sha512-BBBB",
      };
    }
    const identicalDelta = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgsIdentical }),
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: headPkgsIdentical }),
    );
    const t0 = performance.now();
    const identicalRes = diffLockDelta(identicalDelta);
    const tIdentical = performance.now() - t0;
    assertSwapDetected(identicalRes);
    assert.ok(tIdentical < 1_000, `Expected <1000ms for 2000 identical copies, got ${tIdentical}ms`);

    const basePkgsDistinct: Record<string, unknown> = { "": { name: "app", version: "1.0.0" } };
    const headPkgsDistinct: Record<string, unknown> = { "": { name: "app", version: "1.0.0" } };
    for (let i = 0; i < count; i += 1) {
      const tag = String(i).padStart(4, "0");
      basePkgsDistinct[`node_modules/a${i}/node_modules/dup`] = {
        version: "1.0.0",
        resolved: `https://registry.npmjs.org/dup/-/dup-1.0.0.tgz?id=${tag}`,
        integrity: `sha512-AAA${tag}`,
      };
      headPkgsDistinct[`node_modules/b${i}/node_modules/dup`] = {
        version: "1.0.0",
        resolved: `https://registry.npmjs.org/dup/-/dup-1.0.0.tgz?id=${tag}`,
        integrity: `sha512-BBB${tag}`,
      };
    }
    const distinctDelta = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgsDistinct }),
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: headPkgsDistinct }),
    );
    const t1 = performance.now();
    const distinctRes = diffLockDelta(distinctDelta);
    const tDistinct = performance.now() - t1;
    assertSwapDetected(distinctRes);
    assert.ok(tDistinct < 1_000, `Expected <1000ms for 2000 distinct copies, got ${tDistinct}ms`);
  });

  it("rejects sha512 -> sha1 integrity downgrades on git, directory, and binary switches while allowing normal switches", () => {
    // Real npm: registry sha512 -> git sha1 / directory sha1 rejected
    const npmBase = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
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
      },
    });
    const npmGitSha1 = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/c/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-AAAA",
        },
        "node_modules/d/node_modules/dup": {
          version: "1.0.0",
          resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
          integrity: "sha1-WEAK",
        },
      },
    });
    assertSwapDetected(diffLockDelta(normalizeNpmPair("package-lock.json", npmBase, npmGitSha1)));

    const npmGitNoSri = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/c/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-AAAA",
        },
        "node_modules/d/node_modules/dup": {
          version: "1.0.0",
          resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
        },
      },
    });
    const npmGitOk = diffLockDelta(normalizeNpmPair("package-lock.json", npmBase, npmGitNoSri));
    assert.equal(npmGitOk.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(npmGitOk.diagnostics.length, 0);

    const npmDirSha1 = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/c/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-AAAA",
        },
        "node_modules/d/node_modules/dup": {
          version: "1.0.0",
          resolved: "file:vendor/dup",
          integrity: "sha1-WEAK",
        },
      },
    });
    assertSwapDetected(diffLockDelta(normalizeNpmPair("package-lock.json", npmBase, npmDirSha1)));

    const npmDirNoSri = JSON.stringify({
      name: "app",
      lockfileVersion: 3,
      packages: {
        "": { name: "app", version: "1.0.0" },
        "node_modules/c/node_modules/dup": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
          integrity: "sha512-AAAA",
        },
        "node_modules/d/node_modules/dup": {
          version: "1.0.0",
          resolved: "file:vendor/dup",
        },
      },
    });
    const npmDirOk = diffLockDelta(normalizeNpmPair("package-lock.json", npmBase, npmDirNoSri));
    assert.equal(npmDirOk.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(npmDirOk.diagnostics.length, 0);

    // Real pnpm: registry sha512 -> binary sha1 rejected; binary sha512 allowed
    const pnpmBase = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  dup@1.0.0:",
      "    resolution: {integrity: sha512-AAAA}",
      "  dup@1.0.1:",
      "    resolution: {integrity: sha512-AAAA}",
      "snapshots:",
      "  dup@1.0.0: {}",
      "  dup@1.0.1: {}",
    ].join("\n");
    const pnpmBinarySha1 = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  dup@1.0.2:",
      "    resolution: {type: binary, archive: tarball, url: https://cdn.example/dup.tgz, bin: dup, integrity: sha1-WEAK}",
      "  dup@1.0.3:",
      "    resolution: {integrity: sha512-AAAA}",
      "snapshots:",
      "  dup@1.0.2: {}",
      "  dup@1.0.3: {}",
    ].join("\n");
    assertSwapDetected(diffLockDelta(normalizePnpmPair("pnpm-lock.yaml", pnpmBase, pnpmBinarySha1)));

    const pnpmBinarySha512 = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  dup@1.0.2:",
      "    resolution: {type: binary, archive: tarball, url: https://cdn.example/dup.tgz, bin: dup, integrity: sha512-BBBB}",
      "  dup@1.0.3:",
      "    resolution: {integrity: sha512-AAAA}",
      "snapshots:",
      "  dup@1.0.2: {}",
      "  dup@1.0.3: {}",
    ].join("\n");
    const pnpmBinaryOk = diffLockDelta(normalizePnpmPair("pnpm-lock.yaml", pnpmBase, pnpmBinarySha512));
    assert.equal(pnpmBinaryOk.ambiguousGroups.length, 1);
    assert.equal(pnpmBinaryOk.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(pnpmBinaryOk.diagnostics.length, 0);
  });

  it("does not mask defaultRegistry or per-entry patchedDependencies unknowns with unrelated errors", () => {
    // Scoped-registry line:1 error must not mask independent unknown defaultRegistry with same code
    const npmrcPolicy: PolicyDelta = {
      file: ".npmrc",
      format: "npmrc",
      changeKind: "diff",
      base: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceUnknown("SECRET_DEFAULT", "NPMRC_INVALID_REGISTRY_URL"),
        scopedRegistries: evidenceUnknown("SECRET_SCOPED", "NPMRC_INVALID_REGISTRY_URL"),
      },
      head: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceAbsent(),
        scopedRegistries: evidenceAbsent(),
      },
      diagnostics: [
        {
          level: "error",
          code: "NPMRC_INVALID_REGISTRY_URL",
          file: ".npmrc",
          entryKey: "line:1",
          message: "Invalid URL for scoped registry on line 1",
        },
      ],
    };
    const npmrcCs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [npmrcPolicy],
      files: [{ path: ".npmrc", role: "policy", format: "npmrc", changeKind: "diff" }],
    });
    assert.ok(npmrcCs.diagnostics.some((d) => d.entryKey === "line:1"));
    assert.ok(npmrcCs.diagnostics.some((d) => d.entryKey === "registry"));
    assert.ok(!npmrcCs.diagnostics.some((d) => d.entryKey === "scopedRegistries"));

    // Lock patchedDependencies: top-level unknown + per-entry unknown must both emit regardless of base/head order
    const lockForward = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        patchedDependenciesBase: evidenceUnknown("SECRET_TOP", "PNPM_INVALID_PATCHED_DEP"),
        patchedDependenciesHead: evidencePresent({
          "pkg@1.0.0": {
            key: "pkg@1.0.0",
            path: evidenceUnknown("SECRET_ENTRY", "PNPM_INVALID_PATCHED_DEP"),
            hash: evidencePresent("abc"),
          },
        }),
      }),
    );
    const lockReversed = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        patchedDependenciesBase: evidencePresent({
          "pkg@1.0.0": {
            key: "pkg@1.0.0",
            path: evidenceUnknown("SECRET_ENTRY", "PNPM_INVALID_PATCHED_DEP"),
            hash: evidencePresent("abc"),
          },
        }),
        patchedDependenciesHead: evidenceUnknown("SECRET_TOP", "PNPM_INVALID_PATCHED_DEP"),
      }),
    );
    assert.deepEqual(lockForward.diagnostics, lockReversed.diagnostics);
    assert.deepEqual(
      lockForward.diagnostics.map((d) => d.entryKey),
      [null, "pkg@1.0.0"],
    );

    // Policy patchedDependencies: top-level unknown + per-entry unknown must both emit symmetrically
    const makeWsPolicy = (topInBase: boolean): PolicyDelta => {
      const top = evidenceUnknown("SECRET_TOP", "POLICY_INVALID_FIELD");
      const perEntry = evidencePresent({
        "pkg@1.0.0": {
          key: "pkg@1.0.0",
          path: evidenceUnknown("SECRET_ENTRY", "POLICY_INVALID_FIELD"),
          hash: evidenceAbsent(),
        },
      });
      return {
        file: "pnpm-workspace.yaml",
        format: "pnpm-workspace",
        changeKind: "diff",
        base: {
          allowBuilds: evidenceAbsent(),
          onlyBuiltDependencies: evidenceAbsent(),
          ignoredBuiltDependencies: evidenceAbsent(),
          dangerouslyAllowAllBuilds: evidenceAbsent(),
          trustPolicy: evidenceAbsent(),
          trustPolicyExclude: evidenceAbsent(),
          minimumReleaseAge: evidenceAbsent(),
          overrides: evidenceAbsent(),
          patchedDependencies: topInBase ? top : perEntry,
        },
        head: {
          allowBuilds: evidenceAbsent(),
          onlyBuiltDependencies: evidenceAbsent(),
          ignoredBuiltDependencies: evidenceAbsent(),
          dangerouslyAllowAllBuilds: evidenceAbsent(),
          trustPolicy: evidenceAbsent(),
          trustPolicyExclude: evidenceAbsent(),
          minimumReleaseAge: evidenceAbsent(),
          overrides: evidenceAbsent(),
          patchedDependencies: topInBase ? perEntry : top,
        },
        diagnostics: [],
      };
    };
    const wsForward = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [makeWsPolicy(true)],
      files: [{ path: "pnpm-workspace.yaml", role: "policy", format: "pnpm-workspace", changeKind: "diff" }],
    });
    const wsReversed = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [makeWsPolicy(false)],
      files: [{ path: "pnpm-workspace.yaml", role: "policy", format: "pnpm-workspace", changeKind: "diff" }],
    });
    assert.deepEqual(wsForward.diagnostics, wsReversed.diagnostics);
    assert.deepEqual(
      wsForward.diagnostics.map((d) => d.entryKey),
      ["patchedDependencies", "pkg@1.0.0"],
    );
  });
});

describe("T-DIFF-01 — Round 3 security regressions (expansion swaps, bin allocation amplification, synthetic masking)", () => {
  it("does not allow non-uniform expansion to mask a swap or drop an unmatched removed entry", () => {
    const swapBin = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAA" }],
          }),
          makePkg("node_modules/b/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
            bin: { cli: "bin/cli.js" },
          }),
        ],
        added: [
          makePkg("node_modules/c/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAA" }],
            bin: { cli: "bin/cli.js" },
          }),
          makePkg("node_modules/d/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
          }),
          makePkg("node_modules/e/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
          }),
        ],
      }),
    );
    assertSwapDetected(swapBin);

    const droppedUnmatched = diffLockDelta(
      makeDelta({
        removed: [
          makePkg("node_modules/a/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAA" }],
            hasInstallScript: true,
          }),
          makePkg("node_modules/b/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
            hasInstallScript: false,
          }),
          makePkg("node_modules/c/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAC" }],
            hasInstallScript: true,
          }),
        ],
        added: [
          makePkg("node_modules/d/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAA" }],
            hasInstallScript: true,
          }),
          makePkg("node_modules/e/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAA" }],
            hasInstallScript: true,
          }),
          makePkg("node_modules/f/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
            hasInstallScript: true,
          }),
          makePkg("node_modules/g/node_modules/dup", {
            version: "1.0.0",
            integrity: [{ alg: "sha512", digest: "SHAB" }],
            hasInstallScript: true,
          }),
        ],
      }),
    );
    assertSwapDetected(droppedUnmatched);
  });

  it("handles 3,000 removed versions vs 1 new version with 3,000 bin commands without quadratic allocation", () => {
    const basePkgs: Record<string, unknown> = { "": { name: "app", version: "1.0.0" } };
    for (let i = 0; i < 3_000; i += 1) {
      basePkgs[`node_modules/p${i}/node_modules/dup`] = {
        version: `1.0.${i}`,
        resolved: `https://registry.npmjs.org/dup/-/dup-1.0.${i}.tgz`,
        integrity: "sha512-AAAA",
      };
    }
    const bigBin: Record<string, string> = {};
    for (let i = 0; i < 3_000; i += 1) {
      bigBin[`cmd-${i}`] = `bin/cmd-${i}.js`;
    }
    const headPkgs: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
      "node_modules/dup": {
        version: "2.0.0",
        resolved: "https://registry.npmjs.org/dup/-/dup-2.0.0.tgz",
        integrity: "sha512-BBBB",
        bin: bigBin,
      },
    };
    const delta = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgs }),
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: headPkgs }),
    );
    const start = performance.now();
    const res = diffLockDelta(delta);
    const elapsedMs = performance.now() - start;

    assert.equal(res.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(res.diagnostics.length, 0);
    assert.ok(elapsedMs < 500, `Expected <500ms for 3,000 x 3,000 bin command check, got ${elapsedMs}ms`);
  });

  it("does not mask unknown scopedRegistries or lock overrides with unrelated same-code diagnostics", () => {
    const npmrcPolicy: PolicyDelta = {
      file: ".npmrc",
      format: "npmrc",
      changeKind: "diff",
      base: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceUnknown("SECRET_DEFAULT", "NPMRC_AMBIGUOUS_KEY_CASING"),
        scopedRegistries: evidenceUnknown("SECRET_SCOPED", "NPMRC_AMBIGUOUS_KEY_CASING"),
      },
      head: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceAbsent(),
        scopedRegistries: evidenceAbsent(),
      },
      diagnostics: [
        {
          level: "error",
          code: "NPMRC_AMBIGUOUS_KEY_CASING",
          file: ".npmrc",
          entryKey: "line:1",
          message: "Ambiguous casing for registry key on line 1",
        },
      ],
    };
    const npmrcCs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [npmrcPolicy],
      files: [{ path: ".npmrc", role: "policy", format: "npmrc", changeKind: "diff" }],
    });
    assert.ok(npmrcCs.diagnostics.some((d) => d.entryKey === "line:1"));
    assert.ok(npmrcCs.diagnostics.some((d) => d.entryKey === "scopedRegistries"));
    assert.ok(!npmrcCs.diagnostics.some((d) => d.entryKey === "registry"));

    const lockRes = diffLockDelta(
      makeDelta({
        file: "pnpm-lock.yaml",
        format: "pnpm-v9",
        overridesHead: evidenceUnknown("SECRET_OVERRIDES", "PNPM_INVALID_OVERRIDES"),
        diagnostics: [
          {
            level: "error",
            code: "PNPM_INVALID_OVERRIDES",
            file: "pnpm-lock.yaml",
            entryKey: "pkg@1.0.0",
            message: "unrelated error",
          },
        ],
      }),
    );
    assert.equal(lockRes.diagnostics.filter((d) => d.code === "PNPM_INVALID_OVERRIDES").length, 2);
    assert.ok(lockRes.diagnostics.some((d) => d.entryKey === "pkg@1.0.0"));
    assert.ok(lockRes.diagnostics.some((d) => d.entryKey === null));
  });
});

describe("T-DIFF-01 — Round 4 security regressions (cached SRI work budget & anchored npmrc patterns)", () => {
  it("evaluates 3,000 shared-sha512 + distinct-sha1 copies against one large sha1 set quickly and accurately", () => {
    const count = 3_000;
    const basePkgs: Record<string, unknown> = { "": { name: "app", version: "1.0.0" } };
    const allSha1: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const digest = `AAAA${String(i).padStart(4, "0")}`;
      allSha1.push(`sha1-${digest}`);
      basePkgs[`node_modules/p${i}/node_modules/dup`] = {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
        integrity: `sha512-SSSS sha1-${digest}`,
      };
    }

    const headAllMatch = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgs }),
      JSON.stringify({
        name: "app",
        lockfileVersion: 3,
        packages: {
          "": { name: "app", version: "1.0.0" },
          "node_modules/dup": {
            version: "1.0.0",
            resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
            integrity: `sha512-SSSS ${allSha1.join(" ")}`,
          },
        },
      }),
    );
    const t0 = performance.now();
    const resAll = diffLockDelta(headAllMatch);
    const elapsedAll = performance.now() - t0;
    assert.equal(resAll.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(resAll.diagnostics.length, 0);
    assert.ok(elapsedAll < 500, `Expected <500ms for 3,000-SRI match, got ${elapsedAll}ms`);

    // Omitting one SHA-1 still matches any other base entry whose SHA-1 is present
    const headMissingOne = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgs }),
      JSON.stringify({
        name: "app",
        lockfileVersion: 3,
        packages: {
          "": { name: "app", version: "1.0.0" },
          "node_modules/dup": {
            version: "1.0.0",
            resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
            integrity: `sha512-SSSS ${allSha1.slice(1).join(" ")}`,
          },
        },
      }),
    );
    const t1 = performance.now();
    const resMissingOne = diffLockDelta(headMissingOne);
    const elapsedMissingOne = performance.now() - t1;
    assert.equal(resMissingOne.ambiguousGroups[0]?.tupleConserved, true);
    assert.equal(resMissingOne.diagnostics.length, 0);
    assert.ok(
      elapsedMissingOne < 500,
      `Expected <500ms for 3,000-SRI partial match, got ${elapsedMissingOne}ms`,
    );

    // Replacing all SHA-1 digests with disjoint ones must fail closed quickly
    const disjointSha1: string[] = [];
    for (let i = 0; i < count; i += 1) {
      disjointSha1.push(`sha1-ZZZZ${String(i).padStart(4, "0")}`);
    }
    const headDisjoint = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgs }),
      JSON.stringify({
        name: "app",
        lockfileVersion: 3,
        packages: {
          "": { name: "app", version: "1.0.0" },
          "node_modules/dup": {
            version: "1.0.0",
            resolved: "https://registry.npmjs.org/dup/-/dup-1.0.0.tgz",
            integrity: `sha512-SSSS ${disjointSha1.join(" ")}`,
          },
        },
      }),
    );
    const t2 = performance.now();
    const resDisjoint = diffLockDelta(headDisjoint);
    const elapsedDisjoint = performance.now() - t2;
    assertSwapDetected(resDisjoint);
    assert.ok(
      elapsedDisjoint < 500,
      `Expected <500ms for 3,000-SRI disjoint rejection, got ${elapsedDisjoint}ms`,
    );
  });

  it("does not mask unknown scopedRegistries with an 'unscoped registry' line diagnostic", () => {
    const npmrcPolicy: PolicyDelta = {
      file: ".npmrc",
      format: "npmrc",
      changeKind: "diff",
      base: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceAbsent(),
        scopedRegistries: evidenceUnknown("SECRET_SCOPED", "NPMRC_INVALID_REGISTRY_URL"),
      },
      head: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceAbsent(),
        scopedRegistries: evidenceAbsent(),
      },
      diagnostics: [
        {
          level: "error",
          code: "NPMRC_INVALID_REGISTRY_URL",
          file: ".npmrc",
          entryKey: "line:1",
          message: "Invalid URL for unscoped registry on line 1",
        },
      ],
    };
    const cs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [npmrcPolicy],
      files: [{ path: ".npmrc", role: "policy", format: "npmrc", changeKind: "diff" }],
    });
    assert.ok(cs.diagnostics.some((d) => d.entryKey === "line:1"));
    assert.ok(cs.diagnostics.some((d) => d.entryKey === "scopedRegistries"));
  });
});

describe("T-DIFF-01 — Round 5 security regressions (work-budgeted reweighting & DFS, strict scoped npmrc regex)", () => {
  it("fails closed quickly on command reweighting amplification (1,000 cmds x 90 versions)", () => {
    const bigBin: Record<string, string> = {};
    for (let i = 0; i < 1_000; i += 1) {
      bigBin[`cmd-${i}`] = `bin/cmd-${i}.js`;
    }
    const basePkgs: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
      "node_modules/g0/node_modules/dup": {
        version: "1.0.0",
        resolved: "git+https://github.com/org/dup.git#0123456789abcdef0123456789abcdef01234567",
        bin: bigBin,
      },
    };
    const headPkgs: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
    };
    for (let i = 0; i < 90; i += 1) {
      basePkgs[`node_modules/r${i}/node_modules/dup`] = {
        version: `1.0.${i + 1}`,
        resolved: `https://registry.npmjs.org/dup/-/dup-1.0.${i + 1}.tgz`,
        integrity: "sha512-AAAA",
      };
      headPkgs[`node_modules/h${i}/node_modules/dup`] = {
        version: `2.0.${i}`,
        resolved: `https://registry.npmjs.org/dup/-/dup-2.0.${i}.tgz`,
        integrity: "sha512-BBBB",
        bin: i < 2 ? bigBin : { [`other-${i}`]: `bin/other-${i}.js` },
      };
    }

    const delta = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgs }),
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: headPkgs }),
    );
    const t0 = performance.now();
    const res = diffLockDelta(delta);
    const elapsedMs = performance.now() - t0;

    assertSwapDetected(res);
    assert.ok(elapsedMs < 500, `Expected <500ms for command reweighting attack, got ${elapsedMs}ms`);
  });

  it("fails closed quickly in exact DFS with 500 commands across 8 infeasible git targets", () => {
    const bigBin: Record<string, string> = {};
    for (let i = 0; i < 500; i += 1) {
      bigBin[`cmd-${i}`] = `bin/cmd-${i}.js`;
    }
    const basePkgs: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
      "node_modules/g0/node_modules/dup": {
        version: "1.0.0",
        resolved: "git+https://github.com/org/repo-a.git#0123456789abcdef0123456789abcdef01234567",
      },
    };
    const headPkgs: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
    };
    for (let i = 0; i < 8; i += 1) {
      basePkgs[`node_modules/r${i}/node_modules/dup`] = {
        version: `1.0.${i + 1}`,
        resolved: `https://registry.npmjs.org/dup/-/dup-1.0.${i + 1}.tgz`,
        integrity: "sha512-AAAA",
      };
      headPkgs[`node_modules/h${i}/node_modules/dup`] = {
        version: "2.0.0",
        resolved: "git+https://github.com/org/repo-b.git#fedcba9876543210fedcba9876543210fedcba98",
        bin: bigBin,
      };
    }

    const delta = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgs }),
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: headPkgs }),
    );
    const t0 = performance.now();
    const res = diffLockDelta(delta);
    const elapsedMs = performance.now() - t0;

    assertSwapDetected(res);
    assert.ok(elapsedMs < 500, `Expected <500ms for exact DFS command pruning, got ${elapsedMs}ms`);
  });

  it("bounds work cleanly when 3,000 degree-1 peeled entries coexist with an infeasible residual component", () => {
    const bigBin: Record<string, string> = {};
    for (let i = 0; i < 500; i += 1) {
      bigBin[`cmd-${i}`] = `bin/cmd-${i}.js`;
    }
    const basePkgs: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
      "node_modules/g0/node_modules/dup": {
        version: "1.0.0",
        resolved: "git+https://github.com/org/repo-a.git#0123456789abcdef0123456789abcdef01234567",
      },
    };
    const headPkgs: Record<string, unknown> = {
      "": { name: "app", version: "1.0.0" },
    };
    for (let i = 0; i < 3_000; i += 1) {
      const digest = `P${String(i).padStart(4, "0")}`;
      basePkgs[`node_modules/p${i}/node_modules/dup`] = {
        version: "1.0.0",
        resolved: `https://registry.npmjs.org/dup/-/dup-1.0.0.tgz?p=${i}`,
        integrity: `sha512-${digest}`,
      };
      headPkgs[`node_modules/q${i}/node_modules/dup`] = {
        version: "1.0.0",
        resolved: `https://registry.npmjs.org/dup/-/dup-1.0.0.tgz?p=${i}`,
        integrity: `sha512-${digest}`,
        hasInstallScript: true,
      };
    }
    for (let i = 0; i < 8; i += 1) {
      basePkgs[`node_modules/r${i}/node_modules/dup`] = {
        version: `2.0.${i}`,
        resolved: `https://registry.npmjs.org/dup/-/dup-2.0.${i}.tgz`,
        integrity: "sha512-AAAA",
      };
      headPkgs[`node_modules/h${i}/node_modules/dup`] = {
        version: "3.0.0",
        resolved: "git+https://github.com/org/repo-b.git#fedcba9876543210fedcba9876543210fedcba98",
        bin: bigBin,
      };
    }

    const delta = normalizeNpmPair(
      "package-lock.json",
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: basePkgs }),
      JSON.stringify({ name: "app", lockfileVersion: 3, packages: headPkgs }),
    );
    const t0 = performance.now();
    const res = diffLockDelta(delta);
    const elapsedMs = performance.now() - t0;

    assertSwapDetected(res);
    assert.ok(elapsedMs < 500, `Expected <500ms for peeled + infeasible residual, got ${elapsedMs}ms`);
  });

  it("matches only 'Missing value for scoped registry' for NPMRC_INVALID_VALUE", () => {
    const invalidMsgPolicy: PolicyDelta = {
      file: ".npmrc",
      format: "npmrc",
      changeKind: "diff",
      base: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceAbsent(),
        scopedRegistries: evidenceUnknown("SECRET_SCOPED", "NPMRC_INVALID_VALUE"),
      },
      head: {
        ignoreScripts: evidenceAbsent(),
        defaultRegistry: evidenceAbsent(),
        scopedRegistries: evidenceAbsent(),
      },
      diagnostics: [
        {
          level: "error",
          code: "NPMRC_INVALID_VALUE",
          file: ".npmrc",
          entryKey: "line:1",
          message: "Invalid value for scoped registry on line 1",
        },
      ],
    };
    const invalidCs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [invalidMsgPolicy],
      files: [{ path: ".npmrc", role: "policy", format: "npmrc", changeKind: "diff" }],
    });
    assert.ok(invalidCs.diagnostics.some((d) => d.entryKey === "line:1"));
    assert.ok(invalidCs.diagnostics.some((d) => d.entryKey === "scopedRegistries"));

    const missingMsgPolicy: PolicyDelta = {
      ...invalidMsgPolicy,
      diagnostics: [
        {
          level: "error",
          code: "NPMRC_INVALID_VALUE",
          file: ".npmrc",
          entryKey: "line:1",
          message: "Missing value for scoped registry on line 1",
        },
      ],
    };
    const missingCs = buildChangeSet({
      lockDeltas: [],
      policyDeltas: [missingMsgPolicy],
      files: [{ path: ".npmrc", role: "policy", format: "npmrc", changeKind: "diff" }],
    });
    assert.equal(missingCs.diagnostics.length, 1);
    assert.equal(missingCs.diagnostics[0]?.entryKey, "line:1");
  });
});
