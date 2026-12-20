import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { normalizeNpmPair } from "../../src/adapters/npm.js";

const FIXTURES = join(process.cwd(), "tests", "fixtures");

function readFixture(rel: string): string {
  return readFileSync(join(FIXTURES, rel), "utf8");
}

function npmDoc(packages: Record<string, unknown>, lockfileVersion: unknown = 3): string {
  return JSON.stringify({ name: "app", lockfileVersion, packages });
}

describe("normalizeNpmPair — null/deleted & Layer A validation", () => {
  it("fails closed on headText === null without parsing baseText (even v2)", () => {
    const v2 = readFixture("malformed/npm-v2.json");
    const delta = normalizeNpmPair("package-lock.json", v2, null);

    assert.equal(delta.format, "npm-v3");
    assert.equal(delta.changeKind, "diff");
    assert.equal(delta.changedPairs.length, 0);
    assert.equal(delta.added.length, 0);
    assert.equal(delta.removed.length, 0);
    assert.equal(delta.diagnostics.length, 1);
    assert.equal(delta.diagnostics[0]?.level, "error");
    assert.equal(delta.diagnostics[0]?.code, "NPM_MISSING_HEAD");
    assert.equal(delta.diagnostics[0]?.file, "package-lock.json");
    assert.equal(delta.diagnostics[0]?.entryKey, null);
    assert.equal(delta.overridesBase.status, "unsupported");
    assert.equal(delta.overridesHead.status, "unsupported");
    assert.equal(delta.patchedDependenciesBase.status, "unsupported");
    assert.equal(delta.patchedDependenciesHead.status, "unsupported");
  });

  it("sets changeKind baseline when both baseText and headText are null", () => {
    const delta = normalizeNpmPair("package-lock.json", null, null);
    assert.equal(delta.changeKind, "baseline");
    assert.equal(delta.diagnostics[0]?.code, "NPM_MISSING_HEAD");
  });

  it("rejects non-3 lockfileVersion (2, '3', 3.5, 4) in Layer A", () => {
    const v2 = readFixture("malformed/npm-v2.json");
    const valid = npmDoc({});
    for (const bad of [
      v2,
      npmDoc({}, "3"),
      npmDoc({}, 3.5),
      npmDoc({}, 4),
      npmDoc({}, 1),
    ]) {
      const dHead = normalizeNpmPair("package-lock.json", valid, bad);
      assert.equal(dHead.changedPairs.length, 0);
      assert.equal(dHead.added.length, 0);
      assert.ok(dHead.diagnostics.some((d) => d.code === "NPM_UNSUPPORTED_LOCKFILE_VERSION"));

      const dBase = normalizeNpmPair("package-lock.json", bad, valid);
      assert.ok(dBase.diagnostics.some((d) => d.code === "NPM_UNSUPPORTED_LOCKFILE_VERSION"));
    }
  });

  it("rejects packages: [] and missing/null/primitive packages in Layer A", () => {
    const arr = readFixture("malformed/npm-packages-array.json");
    const d1 = normalizeNpmPair("package-lock.json", null, arr);
    assert.ok(d1.diagnostics.some((d) => d.code === "NPM_INVALID_PACKAGES_MAP"));

    const d2 = normalizeNpmPair(
      "package-lock.json",
      null,
      JSON.stringify({ lockfileVersion: 3 }),
    );
    assert.ok(d2.diagnostics.some((d) => d.code === "NPM_INVALID_PACKAGES_MAP"));

    const d3 = normalizeNpmPair(
      "package-lock.json",
      null,
      JSON.stringify({ lockfileVersion: 3, packages: null }),
    );
    assert.ok(d3.diagnostics.some((d) => d.code === "NPM_INVALID_PACKAGES_MAP"));
  });

  it("rejects non-object root document in Layer A", () => {
    const d = normalizeNpmPair("package-lock.json", null, "[]");
    assert.ok(d.diagnostics.some((d) => d.code === "NPM_INVALID_DOCUMENT"));
  });

  it("propagates safe JSON parser diagnostics (e.g. duplicate key) without proceeding to Layer B", () => {
    const dup = '{"lockfileVersion":3,"packages":{"a":1,"a":2}}';
    const d = normalizeNpmPair("package-lock.json", null, dup);
    assert.equal(d.added.length, 0);
    assert.ok(d.diagnostics.some((x) => x.code === "PARSE_DUPLICATE_KEY"));
  });
});

describe("normalizeNpmPair — Layer B delta skip & normalization", () => {
  it("normalizes fixture diff: skips untouched corrupt legacy entry, root, and workspace manifest", () => {
    const base = readFixture("npm/base-clean.json");
    const head = readFixture("npm/head-features.json");
    const delta = normalizeNpmPair("package-lock.json", base, head);

    assert.equal(delta.format, "npm-v3");
    assert.equal(delta.changeKind, "diff");
    assert.equal(delta.diagnostics.length, 0);
    // corrupt-legacy + old-tool are unchanged node_modules entries
    assert.equal(delta.unchangedCount, 2);

    // Only lodash changed
    assert.equal(delta.changedPairs.length, 1);
    const lodash = delta.changedPairs[0]!;
    assert.equal(lodash.key, "node_modules/lodash");
    assert.deepEqual(lodash.base.hasInstallScript, { status: "absent" });
    assert.deepEqual(lodash.head.hasInstallScript, { status: "present", value: true });
    assert.deepEqual(lodash.head.sourceKind, { status: "present", value: "registry" });
    assert.deepEqual(lodash.head.prepare, {
      status: "unsupported",
      reason: "npm lockfile v3 does not record prepare separately",
    });
    assert.deepEqual(lodash.head.hasBin, {
      status: "unsupported",
      reason: "npm lockfile v3 records bin map instead of hasBin",
    });

    // Added entries sorted by code point
    assert.deepEqual(
      delta.added.map((e) => e.locator),
      [
        "node_modules/escape-pkg",
        "node_modules/git-dep",
        "node_modules/my-alias",
        "node_modules/tarball-dep",
        "packages/app/node_modules/hoisted-dep",
      ],
    );

    const escapePkg = delta.added[0]!;
    assert.deepEqual(escapePkg.sourceKind, { status: "present", value: "directory" });
    assert.deepEqual(escapePkg.localPath, {
      status: "present",
      value: { kind: "unsafe_escape", reason: "escapes_repo_root" },
    });
    assert.deepEqual(escapePkg.gitHosted, { status: "present", value: false });

    const gitDep = delta.added[1]!;
    assert.deepEqual(gitDep.sourceKind, { status: "present", value: "git" });
    assert.deepEqual(gitDep.gitHosted, { status: "present", value: true });

    const aliasDep = delta.added[2]!;
    assert.deepEqual(aliasDep.derivedName, { status: "present", value: "my-alias" });
    assert.deepEqual(aliasDep.explicitName, { status: "present", value: "@scope/real-pkg" });
    assert.deepEqual(aliasDep.effectiveName, { status: "present", value: "@scope/real-pkg" });
    assert.deepEqual(aliasDep.bin, { status: "present", value: Object.assign(Object.create(null), { "real-pkg": "cli.js" }) });

    const tarballDep = delta.added[3]!;
    assert.deepEqual(tarballDep.sourceKind, { status: "present", value: "tarball" });
    assert.equal(tarballDep.resolvedUrl.status, "present");
    if (tarballDep.resolvedUrl.status === "present") {
      assert.equal(tarballDep.resolvedUrl.value.publicUrl.includes("SECRET_QUERY_VAL"), false);
      assert.ok(tarballDep.resolvedUrl.value.publicUrl.includes("token=<redacted>"));
    }

    const hoistedDep = delta.added[4]!;
    assert.deepEqual(hoistedDep.derivedName, { status: "present", value: "hoisted-dep" });
    assert.deepEqual(hoistedDep.bin, { status: "present", value: Object.assign(Object.create(null), { hdep: "bin/run.js" }) });

    // Key-order independence for unchanged entries
    const baseReordered = npmDoc({
      "node_modules/x": {
        integrity: "bad",
        resolved: "not a url",
        version: "1.0.0",
      },
    });
    const headReordered = npmDoc({
      "node_modules/x": {
        version: "1.0.0",
        resolved: "not a url",
        integrity: "bad",
      },
    });
    const reorderedDelta = normalizeNpmPair("package-lock.json", baseReordered, headReordered);
    assert.equal(reorderedDelta.diagnostics.length, 0);
    assert.equal(reorderedDelta.unchangedCount, 1);
  });

  it("handles nested node_modules/ using last segment and handles baseline mode", () => {
    const head = npmDoc({
      "node_modules/a/node_modules/@scope/b": {
        version: "1.2.3",
        resolved: "https://registry.npmjs.org/@scope/b/-/b-1.2.3.tgz",
        integrity: "sha512-AAAA",
      },
    });
    const delta = normalizeNpmPair("packages/web/package-lock.json", null, head);
    assert.equal(delta.changeKind, "baseline");
    assert.equal(delta.diagnostics.length, 0);
    assert.equal(delta.added.length, 1);
    assert.deepEqual(delta.added[0]?.derivedName, { status: "present", value: "@scope/b" });
    assert.deepEqual(delta.added[0]?.effectiveName, { status: "present", value: "@scope/b" });
  });

  it("uses lockfileDir for relative local paths", () => {
    const head = npmDoc({
      "node_modules/local-pkg": {
        version: "1.0.0",
        resolved: "file:../shared",
        link: true,
      },
    });
    const delta = normalizeNpmPair("packages/app/package-lock.json", null, head);
    assert.equal(delta.diagnostics.length, 0);
    assert.deepEqual(delta.added[0]?.localPath, {
      status: "present",
      value: { kind: "within_repo", normalizedPath: "packages/shared" },
    });
  });

  it("fails closed on changed corrupt entries without echoing raw URLs or credentials (P4-05 / CRIT-9)", () => {
    const secretUrl = "ht!tp://user:SUPER_SECRET_PASS@evil.example/pkg.tgz?tok=SECRET_TOK";
    const base = npmDoc({
      "node_modules/a": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/a/-/a-1.0.0.tgz",
        integrity: "sha512-AAAA",
      },
    });
    const head = npmDoc({
      "node_modules/a": {
        version: "1.0.0",
        resolved: secretUrl,
        integrity: "md5-AAAA",
        hasInstallScript: "true",
        bin: 123,
      },
    });
    const delta = normalizeNpmPair("package-lock.json", base, head);
    assert.ok(delta.diagnostics.length >= 4);
    for (const d of delta.diagnostics) {
      assert.equal(d.level, "error");
      assert.equal(d.message.includes("SUPER_SECRET_PASS"), false);
      assert.equal(d.message.includes("SECRET_TOK"), false);
      assert.equal(d.message.includes("evil.example"), false);
    }
    const entry = delta.changedPairs[0]!.head;
    assert.equal(entry.sourceKind.status, "unknown");
    assert.equal(entry.resolvedUrl.status, "unknown");
    assert.equal(entry.integrity.status, "unknown");
    assert.equal(entry.hasInstallScript.status, "unknown");
    assert.equal(entry.bin.status, "unknown");
  });

  it("fails closed on malicious non-node_modules entry with resolved/integrity/link/inBundle/patched", () => {
    const head = npmDoc({
      "packages/evil": {
        version: "1.0.0",
        resolved: "https://evil.example/pkg.tgz",
      },
      "packages/../escape": {
        version: "1.0.0",
      },
    });
    const delta = normalizeNpmPair("package-lock.json", null, head);
    assert.equal(delta.added.length, 2);
    assert.ok(delta.diagnostics.some((d) => d.code === "NPM_INVALID_LOCATOR"));
    assert.equal(delta.added[0]?.derivedName.status, "unknown");
    assert.equal(delta.added[1]?.derivedName.status, "unknown");
  });

  it("fails closed on non-object root entry '' and non-object dependency entry", () => {
    const head = npmDoc({
      "": "bad-root",
      "node_modules/bad": "not-an-object",
    });
    const delta = normalizeNpmPair("package-lock.json", null, head);
    assert.ok(delta.diagnostics.some((d) => d.code === "NPM_INVALID_ENTRY" && d.entryKey === ""));
    assert.ok(
      delta.diagnostics.some(
        (d) => d.code === "NPM_INVALID_ENTRY" && d.entryKey === "node_modules/bad",
      ),
    );
    assert.equal(delta.added[0]?.version.status, "unknown");
  });

  it("fails closed on invalid link entries (missing resolved or network URL)", () => {
    const head = npmDoc({
      "node_modules/link-missing": {
        version: "1.0.0",
        link: true,
      },
      "node_modules/link-https": {
        version: "1.0.0",
        link: true,
        resolved: "https://example.com/pkg.tgz",
      },
    });
    const delta = normalizeNpmPair("package-lock.json", null, head);
    const linkMissing = delta.added.find((e) => e.locator === "node_modules/link-missing")!;
    const linkHttps = delta.added.find((e) => e.locator === "node_modules/link-https")!;
    assert.equal(linkMissing.sourceKind.status, "unknown");
    assert.equal(linkMissing.localPath.status, "unknown");
    assert.equal(linkHttps.sourceKind.status, "unknown");
    assert.equal(linkHttps.localPath.status, "unknown");
    assert.equal(
      delta.diagnostics.filter((d) => d.code === "NPM_INVALID_LINK").length,
      2,
    );
  });

  it("fails closed on malformed percent-encoding / NUL in local path without escaping", () => {
    const head = npmDoc({
      "node_modules/bad-local": {
        version: "1.0.0",
        resolved: "file:pkg%00name",
        link: true,
      },
    });
    const delta = normalizeNpmPair("package-lock.json", null, head);
    const entry = delta.added[0]!;
    assert.equal(entry.sourceKind.status, "unknown");
    assert.equal(entry.localPath.status, "unknown");
    assert.ok(delta.diagnostics.length === 1);
  });

  it("fails closed on string bin when effectiveName is unknown", () => {
    const head = npmDoc({
      "node_modules/valid": {
        name: "INVALID NAME",
        bin: "./cli.js",
      },
    });
    const delta = normalizeNpmPair("package-lock.json", null, head);
    const entry = delta.added[0]!;
    assert.equal(entry.effectiveName.status, "unknown");
    assert.equal(entry.bin.status, "unknown");
    assert.ok(delta.diagnostics.some((d) => d.code === "NPM_INVALID_FIELD"));
    assert.ok(delta.diagnostics.some((d) => d.code === "NPM_INVALID_BIN"));
  });

  it("fails closed on invalid isLink type without misclassifying resolved", () => {
    const head = npmDoc({
      "node_modules/weird-link": {
        version: "1.0.0",
        resolved: "https://registry.npmjs.org/weird-link/-/weird-link-1.0.0.tgz",
        link: "yes",
      },
    });
    const delta = normalizeNpmPair("package-lock.json", null, head);
    const entry = delta.added[0]!;
    assert.equal(entry.isLink.status, "unknown");
    assert.equal(entry.sourceKind.status, "unknown");
    assert.equal(entry.resolvedUrl.status, "unknown");
    assert.equal(entry.gitHosted.status, "unknown");
  });

  it("handles removed corrupt entry in Layer B", () => {
    const base = npmDoc({
      "node_modules/gone": {
        version: "1.0.0",
        integrity: "crc32-bad",
      },
    });
    const head = npmDoc({});
    const delta = normalizeNpmPair("package-lock.json", base, head);
    assert.equal(delta.removed.length, 1);
    assert.equal(delta.removed[0]?.integrity.status, "unknown");
    assert.ok(delta.diagnostics.some((d) => d.level === "error"));
  });

  it("rejects invalid npm locator prefixes and malformed workspace paths while preserving untouched skip", () => {
    const badLocators = [
      "../node_modules/x",
      "/node_modules/x",
      "w\\bad/node_modules/x",
      "./node_modules/x",
      "a//node_modules/x",
      "apps//web",
      "apps/./web",
      "node_modules",
      "app/node_modules",
      "node_modules/node_modules",
      "node_modules/@scope/node_modules",
      "node_modules/node_modules/foo",
      "node_modules/@scope/node_modules/foo",
    ];
    const pkgs: Record<string, unknown> = {};
    for (const loc of badLocators) {
      pkgs[loc] = { version: "1.0.0" };
    }
    const head = npmDoc(pkgs);
    const delta = normalizeNpmPair("package-lock.json", null, head);
    assert.equal(delta.added.length, badLocators.length);
    for (const entry of delta.added) {
      assert.equal(entry.derivedName.status, "unknown", entry.locator);
      assert.ok(
        delta.diagnostics.some(
          (d) => d.code === "NPM_INVALID_LOCATOR" && d.entryKey === entry.locator,
        ),
        `Expected NPM_INVALID_LOCATOR for ${entry.locator}`,
      );
    }

    // Untouched legacy invalid locator stays skipped (complete) via Layer B structural equality.
    const untouched = npmDoc({ "../node_modules/x": { version: "1.0.0" } });
    const skipped = normalizeNpmPair("package-lock.json", untouched, untouched);
    assert.deepEqual(skipped.diagnostics, []);
    assert.equal(skipped.unchangedCount, 1);
  });
});
