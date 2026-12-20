import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { normalizePnpmPair } from "../../src/adapters/pnpm.js";

const FIXTURES = join(process.cwd(), "tests", "fixtures");

function readFixture(rel: string): string {
  return readFileSync(join(FIXTURES, rel), "utf8");
}

describe("normalizePnpmPair — null/deleted & Layer A validation", () => {
  it("fails closed on headText === null without parsing v6 baseText", () => {
    const v6 = readFixture("malformed/pnpm-v6.yaml");
    const delta = normalizePnpmPair("pnpm-lock.yaml", v6, null);

    assert.equal(delta.format, "pnpm-v9");
    assert.equal(delta.changeKind, "diff");
    assert.equal(delta.diagnostics.length, 1);
    assert.equal(delta.diagnostics[0]?.level, "error");
    assert.equal(delta.diagnostics[0]?.code, "PNPM_MISSING_HEAD");
    assert.equal(delta.diagnostics[0]?.file, "pnpm-lock.yaml");
    assert.equal(delta.diagnostics[0]?.entryKey, null);
  });

  it("rejects pnpm v6, numeric 9.1, string '9', and invalid packages/snapshots maps in Layer A", () => {
    const v6 = readFixture("malformed/pnpm-v6.yaml");
    const snapArr = readFixture("malformed/pnpm-snapshots-array.yaml");
    const valid = "lockfileVersion: '9.0'\npackages: {}\nsnapshots: {}\n";

    assert.ok(
      normalizePnpmPair("pnpm-lock.yaml", valid, v6).diagnostics.some(
        (d) => d.code === "PNPM_UNSUPPORTED_LOCKFILE_VERSION",
      ),
    );
    assert.ok(
      normalizePnpmPair("pnpm-lock.yaml", null, "lockfileVersion: '9'\n").diagnostics.some(
        (d) => d.code === "PNPM_UNSUPPORTED_LOCKFILE_VERSION",
      ),
    );
    assert.ok(
      normalizePnpmPair("pnpm-lock.yaml", null, "lockfileVersion: 9.1\n").diagnostics.some(
        (d) => d.code === "PNPM_UNSUPPORTED_LOCKFILE_VERSION",
      ),
    );
    assert.ok(
      normalizePnpmPair("pnpm-lock.yaml", null, "lockfileVersion: '9.0'\npackages: []\n").diagnostics.some(
        (d) => d.code === "PNPM_INVALID_PACKAGES_MAP",
      ),
    );
    assert.ok(
      normalizePnpmPair("pnpm-lock.yaml", null, snapArr).diagnostics.some(
        (d) => d.code === "PNPM_INVALID_SNAPSHOTS_MAP",
      ),
    );
    assert.ok(
      normalizePnpmPair("pnpm-lock.yaml", null, "[]\n").diagnostics.some(
        (d) => d.code === "PNPM_INVALID_DOCUMENT",
      ),
    );
  });

  it("accepts numeric lockfileVersion: 9.0", () => {
    const delta = normalizePnpmPair(
      "pnpm-lock.yaml",
      null,
      "lockfileVersion: 9.0\npackages:\n  foo@1.0.0:\n    resolution:\n      integrity: sha512-AAAA\n",
    );
    assert.equal(delta.diagnostics.length, 0);
    assert.equal(delta.added.length, 1);
    assert.deepEqual(delta.added[0]?.sourceKind, { status: "present", value: "registry" });
  });
});

describe("normalizePnpmPair — CRIT-3 separation, Layer B skip & all 5 resolutions", () => {
  it("normalizes fixture diff: skips untouched corrupt legacy entries and separates packages vs snapshots", () => {
    const base = readFixture("pnpm/base-v9.yaml");
    const head = readFixture("pnpm/head-v9.yaml");
    const delta = normalizePnpmPair("pnpm-lock.yaml", base, head);

    assert.equal(delta.format, "pnpm-v9");
    assert.equal(delta.changeKind, "diff");
    assert.equal(delta.diagnostics.length, 0);
    assert.equal(delta.unchangedCount, 1); // corrupt-legacy@0.1.0
    assert.equal(delta.snapshotUnchangedCount, 2); // corrupt-legacy@0.1.0 + lodash@4.17.21

    // packages changed
    assert.equal(delta.changedPairs.length, 1);
    const lodash = delta.changedPairs[0]!;
    assert.equal(lodash.key, "lodash@4.17.21");
    assert.deepEqual(lodash.base.hasBin, { status: "absent" });
    assert.deepEqual(lodash.head.hasBin, { status: "present", value: true });
    assert.equal(lodash.head.hasInstallScript.status, "unsupported");
    assert.equal(lodash.head.bin.status, "unsupported");
    assert.equal(lodash.head.inBundle.status, "unsupported");
    assert.equal(lodash.head.patched.status, "unsupported");
    assert.equal(lodash.head.isLink.status, "unsupported");

    // packages removed
    assert.deepEqual(
      delta.removed.map((e) => e.locator),
      ["old-pkg@1.0.0"],
    );

    // packages added (all 5 resolution variants)
    assert.deepEqual(
      delta.added.map((e) => e.locator),
      [
        "bin-pkg@1.0.0",
        "dir-pkg@1.0.0",
        "git-pkg@1.0.0",
        "react-dom@18.3.1",
        "tar-pkg@1.0.0",
      ],
    );

    const binPkg = delta.added[0]!;
    assert.deepEqual(binPkg.sourceKind, { status: "present", value: "binary" });
    assert.equal(binPkg.resolvedUrl.status, "present");
    assert.equal(binPkg.integrity.status, "present");
    assert.deepEqual(binPkg.gitHosted, { status: "present", value: false });

    const dirPkg = delta.added[1]!;
    assert.deepEqual(dirPkg.sourceKind, { status: "present", value: "directory" });
    assert.deepEqual(dirPkg.localPath, {
      status: "present",
      value: { kind: "unsafe_escape", reason: "escapes_repo_root" },
    });

    const gitPkg = delta.added[2]!;
    assert.deepEqual(gitPkg.sourceKind, { status: "present", value: "git" });
    assert.deepEqual(gitPkg.gitHosted, { status: "present", value: true });
    assert.deepEqual(gitPkg.prepare, { status: "present", value: true });

    const regPkg = delta.added[3]!;
    assert.deepEqual(regPkg.sourceKind, { status: "present", value: "registry" });
    assert.deepEqual(regPkg.resolvedUrl, { status: "absent" });
    assert.equal(regPkg.integrity.status, "present");

    const tarPkg = delta.added[4]!;
    assert.deepEqual(tarPkg.sourceKind, { status: "present", value: "tarball" });
    assert.equal(tarPkg.resolvedUrl.status, "present");
    if (tarPkg.resolvedUrl.status === "present") {
      assert.equal(tarPkg.resolvedUrl.value.publicUrl.includes("SUPER_SECRET"), false);
      assert.ok(tarPkg.resolvedUrl.value.publicUrl.includes("token=<redacted>"));
    }

    // snapshots separated with nested peer suffixes and (patch_hash=...) stripped
    assert.equal(delta.snapshotAdded.length, 1);
    const snap = delta.snapshotAdded[0]!;
    assert.equal(
      snap.snapshotKey,
      "react-dom@18.3.1(react@18.3.1(types@1.0.0))(patch_hash=abc123def456)",
    );
    assert.equal(snap.basePackageKey, "react-dom@18.3.1");
    assert.deepEqual(snap.patched, { status: "present", value: true });
    assert.deepEqual(snap.optional, { status: "present", value: false });

    assert.deepEqual(
      delta.snapshotRemoved.map((s) => s.snapshotKey),
      ["old-pkg@1.0.0"],
    );

    // overrides & patchedDependencies
    assert.equal(delta.overridesBase.status, "present");
    assert.equal(delta.overridesHead.status, "present");
    if (delta.overridesHead.status === "present") {
      assert.equal(delta.overridesHead.value["foo>bar"], "2.0.0");
    }

    assert.equal(delta.patchedDependenciesBase.status, "absent");
    assert.equal(delta.patchedDependenciesHead.status, "present");
    if (delta.patchedDependenciesHead.status === "present") {
      const pd = delta.patchedDependenciesHead.value["react-dom@18.3.1"]!;
      assert.deepEqual(pd.path, { status: "present", value: "patches/react-dom@18.3.1.patch" });
      assert.deepEqual(pd.hash, { status: "present", value: "abc123def456" });
    }
  });

  it("skips Layer B validation for untouched corrupt overrides and patchedDependencies", () => {
    const doc = [
      "lockfileVersion: '9.0'",
      "overrides:",
      "  bad: 123",
      "patchedDependencies:",
      "  bad@1.0.0: not-an-object",
      "packages: {}",
      "snapshots: {}",
      "",
    ].join("\n");
    const delta = normalizePnpmPair("pnpm-lock.yaml", doc, doc);
    assert.equal(delta.diagnostics.length, 0);
    assert.deepEqual(delta.overridesBase, { status: "absent" });
    assert.deepEqual(delta.overridesHead, { status: "absent" });
    assert.deepEqual(delta.patchedDependenciesBase, { status: "absent" });
    assert.deepEqual(delta.patchedDependenciesHead, { status: "absent" });
  });

  it("detects patchedDependencies hash change and invalid fields", () => {
    const base = [
      "lockfileVersion: '9.0'",
      "patchedDependencies:",
      "  foo@1.0.0:",
      "    path: patches/foo.patch",
      "    hash: aaa111",
      "",
    ].join("\n");
    const head = [
      "lockfileVersion: '9.0'",
      "patchedDependencies:",
      "  foo@1.0.0:",
      "    path: patches/foo.patch",
      "    hash: bbb222",
      "  bad@1.0.0:",
      "    path: ''",
      "    hash: 42",
      "",
    ].join("\n");
    const delta = normalizePnpmPair("pnpm-lock.yaml", base, head);
    assert.equal(delta.patchedDependenciesBase.status, "present");
    assert.equal(delta.patchedDependenciesHead.status, "present");
    if (
      delta.patchedDependenciesBase.status === "present" &&
      delta.patchedDependenciesHead.status === "present"
    ) {
      assert.deepEqual(delta.patchedDependenciesBase.value["foo@1.0.0"]?.hash, {
        status: "present",
        value: "aaa111",
      });
      assert.deepEqual(delta.patchedDependenciesHead.value["foo@1.0.0"]?.hash, {
        status: "present",
        value: "bbb222",
      });
      assert.equal(delta.patchedDependenciesHead.value["bad@1.0.0"]?.path.status, "unknown");
      assert.equal(delta.patchedDependenciesHead.value["bad@1.0.0"]?.hash.status, "unknown");
    }
    assert.ok(delta.diagnostics.some((d) => d.code === "PNPM_INVALID_PATCHED_DEP"));
  });

  it("fails closed on ambiguous/contradictory resolution and never echoes raw URLs", () => {
    const ambig = readFixture("malformed/pnpm-ambiguous-resolution.yaml");
    const delta = normalizePnpmPair("pnpm-lock.yaml", null, ambig);
    assert.equal(delta.added[0]?.sourceKind.status, "unknown");
    assert.ok(delta.diagnostics.some((d) => d.code === "PNPM_INVALID_RESOLUTION"));

    const secret = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  bad@1.0.0:",
      "    resolution:",
      "      tarball: 'ht!tp://user:TOP_SECRET_CRED@evil.example/x.tgz'",
      "      integrity: md5-bad",
      "",
    ].join("\n");
    const d2 = normalizePnpmPair("pnpm-lock.yaml", null, secret);
    assert.equal(d2.added[0]?.sourceKind.status, "unknown");
    assert.equal(d2.added[0]?.integrity.status, "unknown");
    for (const diag of d2.diagnostics) {
      assert.equal(diag.message.includes("TOP_SECRET_CRED"), false);
      assert.equal(diag.message.includes("evil.example"), false);
    }
  });

  it("fails closed on unbalanced snapshot key and invalid patched boolean", () => {
    const doc = [
      "lockfileVersion: '9.0'",
      "snapshots:",
      "  'pkg@1.0.0(unbalanced':",
      "    patched: true",
      "  'pkg@1.0.0(extra))':",
      "    patched: 'yes'",
      "",
    ].join("\n");
    const delta = normalizePnpmPair("pnpm-lock.yaml", null, doc);
    assert.equal(
      delta.diagnostics.filter((d) => d.code === "PNPM_INVALID_SNAPSHOT_KEY").length,
      2,
    );
    assert.equal(delta.snapshotAdded[0]?.patched.status, "unknown");
    assert.equal(delta.snapshotAdded[1]?.patched.status, "unknown");
  });

  it("parses scoped pnpm package keys with peer suffixes cleanly", () => {
    const doc = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  '@scope/pkg@1.2.3':",
      "    resolution:",
      "      integrity: sha512-AAAA",
      "snapshots:",
      "  '@scope/pkg@1.2.3(@types/node@20.0.0)(patch_hash=xyz)':",
      "    patched: true",
      "",
    ].join("\n");
    const delta = normalizePnpmPair("pnpm-lock.yaml", null, doc);
    assert.equal(delta.diagnostics.length, 0);
    assert.deepEqual(delta.added[0]?.derivedName, { status: "present", value: "@scope/pkg" });
    assert.deepEqual(delta.added[0]?.version, { status: "present", value: "1.2.3" });
    assert.equal(delta.snapshotAdded[0]?.basePackageKey, "@scope/pkg@1.2.3");
  });

  it("validates TarballResolution gitHosted flag and GitResolution commit requirement", () => {
    const doc = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  git-no-commit@1.0.0:",
      "    resolution:",
      "      repo: 'git+https://github.com/org/repo.git'",
      "  tar-git@1.0.0:",
      "    resolution:",
      "      tarball: 'https://custom-git.example/org/repo.tgz'",
      "      gitHosted: true",
      "      integrity: sha512-AAAA",
      "",
    ].join("\n");
    const delta = normalizePnpmPair("pnpm-lock.yaml", null, doc);
    const noCommit = delta.added.find((e) => e.locator === "git-no-commit@1.0.0")!;
    const tarGit = delta.added.find((e) => e.locator === "tar-git@1.0.0")!;
    assert.equal(noCommit.sourceKind.status, "unknown");
    assert.ok(delta.diagnostics.some((d) => d.code === "PNPM_INVALID_RESOLUTION"));
    assert.deepEqual(tarGit.sourceKind, { status: "present", value: "tarball" });
    assert.deepEqual(tarGit.gitHosted, { status: "present", value: true });
  });

  it("fails closed on invalid overrides value and non-object override map", () => {
    const doc = [
      "lockfileVersion: '9.0'",
      "overrides:",
      "  bad: 42",
      "",
    ].join("\n");
    const d1 = normalizePnpmPair("pnpm-lock.yaml", null, doc);
    assert.equal(d1.overridesHead.status, "unknown");
    assert.ok(d1.diagnostics.some((d) => d.code === "PNPM_INVALID_OVERRIDES"));

    const d2 = normalizePnpmPair("pnpm-lock.yaml", null, "lockfileVersion: '9.0'\noverrides: []\n");
    assert.equal(d2.overridesHead.status, "unknown");
    assert.ok(d2.diagnostics.some((d) => d.code === "PNPM_INVALID_OVERRIDES"));
  });

  it("fails closed on malformed percent-encoding / NUL in pnpm DirectoryResolution", () => {
    const doc = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  dir-bad@1.0.0:",
      "    resolution:",
      "      type: directory",
      "      directory: 'pkg%00bad'",
      "",
    ].join("\n");
    const delta = normalizePnpmPair("pnpm-lock.yaml", null, doc);
    assert.equal(delta.added[0]?.sourceKind.status, "unknown");
    assert.equal(delta.added[0]?.localPath.status, "unknown");
    assert.equal(delta.diagnostics.length, 1);
  });

  it("rejects contradictory or unknown pnpm resolution types and unexpected variant fields", () => {
    const cases: readonly { readonly name: string; readonly res: string }[] = [
      { name: "git + directory", res: "      type: git\n      directory: foo\n" },
      { name: "registry + tarball", res: "      type: registry\n      tarball: https://a.test\n" },
      { name: "bogus + tarball", res: "      type: bogus\n      tarball: https://a.test\n" },
      { name: "integrity + url", res: "      integrity: sha512-AAA\n      url: http://a.test\n" },
    ];
    for (const c of cases) {
      const doc = `lockfileVersion: '9.0'\npackages:\n  bad@1.0.0:\n    resolution:\n${c.res}`;
      const delta = normalizePnpmPair("pnpm-lock.yaml", null, doc);
      assert.equal(delta.added[0]?.sourceKind.status, "unknown", c.name);
      assert.ok(
        delta.diagnostics.some((d) => d.code === "PNPM_INVALID_RESOLUTION"),
        `Expected PNPM_INVALID_RESOLUTION for ${c.name}`,
      );
    }
  });

  it("validates all required BinaryResolution fields and rejects incomplete or invalid entries", () => {
    const invalidCases: readonly { readonly name: string; readonly res: string }[] = [
      { name: "type only", res: "      type: binary\n" },
      {
        name: "missing url",
        res: "      type: binary\n      integrity: sha512-AAAA\n      archive: tarball\n      bin: bin/tool\n",
      },
      {
        name: "missing integrity",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      archive: tarball\n      bin: bin/tool\n",
      },
      {
        name: "missing archive",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      bin: bin/tool\n",
      },
      {
        name: "invalid archive",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      archive: rar\n      bin: bin/tool\n",
      },
      {
        name: "missing bin",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      archive: zip\n",
      },
      {
        name: "empty bin map",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      archive: file\n      bin: {}\n",
      },
      {
        name: "escaping bin path",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      archive: tarball\n      bin: '../escape'\n",
      },
      {
        name: "whitespace string bin",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      archive: tarball\n      bin: ' '\n",
      },
      {
        name: "whitespace bin map value",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      archive: tarball\n      bin:\n        tool: ' '\n",
      },
      {
        name: "whitespace bin map key",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      archive: tarball\n      bin:\n        ' ': tool\n",
      },
      {
        name: "whitespace prefix",
        res: "      type: binary\n      url: https://cdn.test/tool.tgz\n      integrity: sha512-AAAA\n      archive: tarball\n      bin: tool\n      prefix: ' '\n",
      },
    ];
    for (const c of invalidCases) {
      const doc = `lockfileVersion: '9.0'\npackages:\n  tool@1.0.0:\n    resolution:\n${c.res}`;
      const delta = normalizePnpmPair("pnpm-lock.yaml", null, doc);
      assert.equal(delta.added[0]?.sourceKind.status, "unknown", c.name);
      assert.ok(
        delta.diagnostics.some((d) => d.code === "PNPM_INVALID_RESOLUTION"),
        `Expected PNPM_INVALID_RESOLUTION for ${c.name}`,
      );
    }

    const validMapDoc = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  tool@1.0.0:",
      "    resolution:",
      "      type: binary",
      "      url: https://cdn.test/tool.zip",
      "      integrity: sha512-AAAA",
      "      archive: zip",
      "      bin:",
      "        tool: bin/tool",
      "      prefix: dist/bin",
      "",
    ].join("\n");
    const validMap = normalizePnpmPair("pnpm-lock.yaml", null, validMapDoc);
    assert.deepEqual(validMap.diagnostics, []);
    assert.deepEqual(validMap.added[0]?.sourceKind, { status: "present", value: "binary" });
  });

  it("validates Git commit SHA format strictly and rejects whitespace/non-SHA/zero OIDs", () => {
    for (const badCommit of ["' '", "'\\t'", "not-a-sha", `'${"0".repeat(40)}'`]) {
      const doc = [
        "lockfileVersion: '9.0'",
        "packages:",
        "  g@1.0.0:",
        "    resolution:",
        "      repo: 'git+https://github.com/org/repo.git'",
        `      commit: ${badCommit}`,
        "",
      ].join("\n");
      const delta = normalizePnpmPair("pnpm-lock.yaml", null, doc);
      assert.equal(delta.added[0]?.sourceKind.status, "unknown", badCommit);
      assert.ok(delta.diagnostics.some((d) => d.code === "PNPM_INVALID_RESOLUTION"));
    }

    const sha40 = "a".repeat(40);
    const sha64 = "b".repeat(64);
    const okDoc = [
      "lockfileVersion: '9.0'",
      "packages:",
      "  g40@1.0.0:",
      "    resolution:",
      "      repo: 'git+https://github.com/org/repo.git'",
      `      commit: '${sha40}'`,
      "  g64@1.0.0:",
      "    resolution:",
      "      repo: 'git+https://github.com/org/repo.git'",
      `      commit: '${sha64}'`,
      "",
    ].join("\n");
    const okDelta = normalizePnpmPair("pnpm-lock.yaml", null, okDoc);
    assert.deepEqual(okDelta.diagnostics, []);
    assert.equal(okDelta.added.length, 2);
  });

  it("rejects malformed snapshot suffix contents (whitespace, empty nested parens, empty patch_hash, NUL)", () => {
    const doc = [
      "lockfileVersion: '9.0'",
      "snapshots:",
      "  'x@1( )':",
      "    patched: true",
      "  'x@1(peer@2())':",
      "    patched: true",
      "  'x@1(patch_hash=)':",
      "    patched: true",
      '  "x@1(a\\0b)":',
      "    patched: true",
      "",
    ].join("\n");
    const delta = normalizePnpmPair("pnpm-lock.yaml", null, doc);
    assert.equal(delta.diagnostics.length, 4);
    for (const d of delta.diagnostics) {
      assert.equal(d.code, "PNPM_INVALID_SNAPSHOT_KEY");
    }
    for (const snap of delta.snapshotAdded) {
      assert.equal(snap.patched.status, "unknown");
      assert.equal(snap.optional.status, "unknown");
    }
  });

  it("rejects malformed snapshot peer specs while accepting valid nested npm aliases", () => {
    const badDoc = [
      "lockfileVersion: '9.0'",
      "snapshots:",
      "  'x@1(peer@@)':",
      "    patched: true",
      "  'x@1(a@npm:)':",
      "    patched: true",
      "  'x@1(peer@../foo)':",
      "    patched: true",
      "  'x@1(peer@./foo)':",
      "    patched: true",
      "  'x@1(peer@.../foo)':",
      "    patched: true",
      "  'x@1(peer@github.com/../foo)':",
      "    patched: true",
      "",
    ].join("\n");
    const bad = normalizePnpmPair("pnpm-lock.yaml", null, badDoc);
    assert.equal(bad.diagnostics.length, 6);
    assert.ok(bad.diagnostics.every((d) => d.code === "PNPM_INVALID_SNAPSHOT_KEY"));
    assert.ok(bad.snapshotAdded.every((s) => s.patched.status === "unknown"));

    const okDoc = [
      "lockfileVersion: '9.0'",
      "snapshots:",
      "  'x@1(a@npm:@scope/real@1.2.3)':",
      "    patched: true",
      "  'x@1(a@npm:b@npm:c@1.0.0)':",
      "    patched: false",
      "  'x@1(peer@github.com/org/repo/abcdef)':",
      "    patched: false",
      "",
    ].join("\n");
    const ok = normalizePnpmPair("pnpm-lock.yaml", null, okDoc);
    assert.deepEqual(ok.diagnostics, []);
    assert.equal(ok.snapshotAdded.length, 3);
    assert.equal(ok.snapshotAdded[0]?.basePackageKey, "x@1");
    assert.equal(ok.snapshotAdded[1]?.basePackageKey, "x@1");
    assert.equal(ok.snapshotAdded[2]?.basePackageKey, "x@1");
  });
});
