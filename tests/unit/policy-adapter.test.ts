import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { normalizePolicyPair } from "../../src/adapters/policy.js";
import { compareCodePoint } from "../../src/core/canonical.js";
import { evidenceAbsent, evidencePresent } from "../../src/core/model.js";

const REPO_ROOT = process.cwd();
const FIXTURES_DIR = path.join(REPO_ROOT, "tests", "fixtures", "policy");

function readFixture(name: string): string {
  return readFileSync(path.join(FIXTURES_DIR, name), "utf8");
}

function assertSortedCodePoint(values: readonly string[]): void {
  const sorted = [...values].sort(compareCodePoint);
  assert.deepEqual(values, sorted);
}

describe("policy adapter: .npmrc", () => {
  it("parses allowlisted keys, comments, bare ignore-scripts, scoped registries, and discards secrets", () => {
    const baseText = readFixture("npmrc-base.npmrc");
    const headText = readFixture("npmrc-head.npmrc");

    const delta = normalizePolicyPair(".npmrc", "npmrc", baseText, headText);
    assert.equal(delta.format, "npmrc");
    assert.equal(delta.changeKind, "diff");
    assert.equal(delta.file, ".npmrc");
    assert.deepEqual(delta.diagnostics, []);

    assert.deepEqual(delta.base.ignoreScripts, evidencePresent(true));
    assert.equal(delta.base.defaultRegistry.status, "present");
    assert.equal(delta.base.defaultRegistry.value.publicUrl, "https://registry.npmjs.org/");
    assert.equal(delta.base.scopedRegistries.status, "present");
    assert.equal(Object.getPrototypeOf(delta.base.scopedRegistries.value), null);
    assert.equal(
      delta.base.scopedRegistries.value["@myorg"]?.publicUrl,
      "https://npm.myorg.example/",
    );

    assert.deepEqual(delta.head.ignoreScripts, evidencePresent(false));
    assert.equal(delta.head.defaultRegistry.status, "present");
    assert.equal(delta.head.defaultRegistry.value.scheme, "http");
    assert.equal(
      delta.head.defaultRegistry.value.publicUrl,
      "http://registry.insecure.example/",
    );
    assert.equal(delta.head.scopedRegistries.status, "present");
    assert.equal(
      delta.head.scopedRegistries.value["@myorg"]?.publicUrl,
      "https://alt.myorg.example/",
    );
  });

  it("handles bare ignore-scripts, quoted values, inline comments, and code-point sorted scopes", () => {
    const head = [
      "ignore-scripts",
      '@zeta:registry = "https://zeta.example/npm/" # trailing comment',
      "@alpha:registry='https://alpha.example/npm/';semicolon comment",
      "always-auth",
      "  \t  ",
      "# comment",
      "; another comment",
    ].join("\n");

    const delta = normalizePolicyPair(".npmrc", "npmrc", null, head);
    assert.equal(delta.changeKind, "baseline");
    assert.deepEqual(delta.diagnostics, []);
    assert.deepEqual(delta.base.ignoreScripts, evidenceAbsent());
    assert.deepEqual(delta.base.defaultRegistry, evidenceAbsent());
    assert.deepEqual(delta.base.scopedRegistries, evidenceAbsent());

    assert.deepEqual(delta.head.ignoreScripts, evidencePresent(true));
    assert.equal(delta.head.scopedRegistries.status, "present");
    assert.equal(Object.getPrototypeOf(delta.head.scopedRegistries.value), null);
    const scopeKeys = Object.keys(delta.head.scopedRegistries.value);
    assert.deepEqual(scopeKeys, ["@alpha", "@zeta"]);
    assertSortedCodePoint(scopeKeys);
  });

  it("produces identical results for LF and CRLF line endings", () => {
    const lf = [
      "ignore-scripts=true",
      "registry=https://registry.example/?token=abc",
      "@org:registry=https://org.example/",
      "//registry.example/:_authToken=${NPM_TOKEN}",
      "",
    ].join("\n");
    const crlf = lf.replaceAll("\n", "\r\n");

    const dLf = normalizePolicyPair(".npmrc", "npmrc", lf, lf);
    const dCrlf = normalizePolicyPair(".npmrc", "npmrc", crlf, crlf);
    assert.deepEqual(dCrlf, dLf);
    assert.equal(dLf.head.defaultRegistry.status, "present");
    assert.match(dLf.head.defaultRegistry.value.pathQuery, /^\/\?token=sha256:[0-9a-f]{64}$/);
    assert.equal(dLf.head.defaultRegistry.value.publicUrl, "https://registry.example/?token=<redacted>");
    assert.equal(JSON.stringify(dLf).includes("token=abc"), false);
  });

  it("digests query-only changes on default and scoped registries while keeping publicUrl redacted", () => {
    const base = [
      "registry=https://registry.example/npm/?v=secret_query_one",
      "@scope:registry=https://scoped.example/npm/?v=secret_scoped_one",
      "",
    ].join("\n");
    const head = [
      "registry=https://registry.example/npm/?v=secret_query_two",
      "@scope:registry=https://scoped.example/npm/?v=secret_scoped_two",
      "",
    ].join("\n");

    const delta = normalizePolicyPair(".npmrc", "npmrc", base, head);
    assert.deepEqual(delta.diagnostics, []);
    assert.equal(delta.base.defaultRegistry.status, "present");
    assert.equal(delta.head.defaultRegistry.status, "present");
    assert.equal(delta.base.scopedRegistries.status, "present");
    assert.equal(delta.head.scopedRegistries.status, "present");

    assert.equal(
      delta.base.defaultRegistry.value.publicUrl,
      "https://registry.example/npm/?v=<redacted>",
    );
    assert.equal(
      delta.head.defaultRegistry.value.publicUrl,
      delta.base.defaultRegistry.value.publicUrl,
    );
    assert.match(delta.base.defaultRegistry.value.pathQuery, /^\/npm\/\?v=sha256:[0-9a-f]{64}$/);
    assert.match(delta.head.defaultRegistry.value.pathQuery, /^\/npm\/\?v=sha256:[0-9a-f]{64}$/);
    assert.notEqual(
      delta.base.defaultRegistry.value.pathQuery,
      delta.head.defaultRegistry.value.pathQuery,
    );

    const baseScoped = delta.base.scopedRegistries.value["@scope"];
    const headScoped = delta.head.scopedRegistries.value["@scope"];
    assert.ok(baseScoped !== undefined && headScoped !== undefined);
    assert.equal(baseScoped.publicUrl, "https://scoped.example/npm/?v=<redacted>");
    assert.equal(headScoped.publicUrl, baseScoped.publicUrl);
    assert.match(baseScoped.pathQuery, /^\/npm\/\?v=sha256:[0-9a-f]{64}$/);
    assert.match(headScoped.pathQuery, /^\/npm\/\?v=sha256:[0-9a-f]{64}$/);
    assert.notEqual(baseScoped.pathQuery, headScoped.pathQuery);

    const serialized = JSON.stringify(delta);
    for (const raw of [
      "secret_query_one",
      "secret_query_two",
      "secret_scoped_one",
      "secret_scoped_two",
    ]) {
      assert.equal(serialized.includes(raw), false, `Raw query value leaked: ${raw}`);
    }
  });

  it("canonicalizes reordered query params and detects repeated-key value changes without leaks", () => {
    const ordered = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      "registry=https://registry.example/?a=val_alpha&b=val_beta\n",
      "registry=https://registry.example/?b=val_beta&a=val_alpha\n",
    );
    assert.deepEqual(ordered.diagnostics, []);
    assert.equal(ordered.base.defaultRegistry.status, "present");
    assert.equal(ordered.head.defaultRegistry.status, "present");
    assert.equal(
      ordered.base.defaultRegistry.value.pathQuery,
      ordered.head.defaultRegistry.value.pathQuery,
    );
    assert.equal(
      ordered.base.defaultRegistry.value.publicUrl,
      ordered.head.defaultRegistry.value.publicUrl,
    );
    assert.match(
      ordered.base.defaultRegistry.value.pathQuery,
      /^\/\?a=sha256:[0-9a-f]{64}&b=sha256:[0-9a-f]{64}$/,
    );
    assert.equal(JSON.stringify(ordered).includes("val_alpha"), false);
    assert.equal(JSON.stringify(ordered).includes("val_beta"), false);

    const repeatedReordered = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      "registry=https://registry.example/?a=rep_val_one&a=rep_val_two\n",
      "registry=https://registry.example/?a=rep_val_two&a=rep_val_one\n",
    );
    assert.deepEqual(repeatedReordered.diagnostics, []);
    assert.equal(repeatedReordered.base.defaultRegistry.status, "present");
    assert.equal(repeatedReordered.head.defaultRegistry.status, "present");
    assert.equal(
      repeatedReordered.base.defaultRegistry.value.pathQuery,
      repeatedReordered.head.defaultRegistry.value.pathQuery,
    );
    assert.match(
      repeatedReordered.base.defaultRegistry.value.pathQuery,
      /^\/\?a=sha256:[0-9a-f]{64}&a=sha256:[0-9a-f]{64}$/,
    );
    assert.equal(JSON.stringify(repeatedReordered).includes("rep_val_one"), false);
    assert.equal(JSON.stringify(repeatedReordered).includes("rep_val_two"), false);

    const repeatedChanged = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      "registry=https://registry.example/?a=rep_val_one&a=rep_val_two\n",
      "registry=https://registry.example/?a=rep_val_one&a=rep_val_three\n",
    );
    assert.deepEqual(repeatedChanged.diagnostics, []);
    assert.equal(repeatedChanged.base.defaultRegistry.status, "present");
    assert.equal(repeatedChanged.head.defaultRegistry.status, "present");
    assert.notEqual(
      repeatedChanged.base.defaultRegistry.value.pathQuery,
      repeatedChanged.head.defaultRegistry.value.pathQuery,
    );
    assert.equal(
      repeatedChanged.base.defaultRegistry.value.publicUrl,
      repeatedChanged.head.defaultRegistry.value.publicUrl,
    );
    const serializedChanged = JSON.stringify(repeatedChanged);
    for (const raw of ["rep_val_one", "rep_val_two", "rep_val_three"]) {
      assert.equal(serializedChanged.includes(raw), false, `Raw query value leaked: ${raw}`);
    }
  });

  it("preserves base snapshot on deletion so LD007/LD015 trigger", () => {
    const baseText = readFixture("npmrc-base.npmrc");
    const delta = normalizePolicyPair(".npmrc", "npmrc", baseText, null);
    assert.equal(delta.changeKind, "deleted");
    assert.deepEqual(delta.diagnostics, []);
    assert.deepEqual(delta.base.ignoreScripts, evidencePresent(true));
    assert.equal(delta.base.defaultRegistry.status, "present");
    assert.deepEqual(delta.head.ignoreScripts, evidenceAbsent());
    assert.deepEqual(delta.head.defaultRegistry, evidenceAbsent());
    assert.deepEqual(delta.head.scopedRegistries, evidenceAbsent());
  });

  it("fails closed with POLICY_EMPTY_PAIR when both baseText and headText are null", () => {
    const delta = normalizePolicyPair(".npmrc", "npmrc", null, null);
    assert.equal(delta.diagnostics.length, 1);
    assert.equal(delta.diagnostics[0]?.code, "POLICY_EMPTY_PAIR");
    assert.equal(delta.diagnostics[0]?.level, "error");
    assert.deepEqual(delta.base.ignoreScripts, evidenceAbsent());
    assert.deepEqual(delta.head.ignoreScripts, evidenceAbsent());
  });

  it("fails closed on ${ENV_VAR} in security keys/values while ignoring _authToken=${NPM_TOKEN}", () => {
    const ok = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "//registry.npmjs.org/:_authToken=${NPM_TOKEN}\n",
    );
    assert.deepEqual(ok.diagnostics, []);

    const valInterp = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "ignore-scripts=${ENABLE_SCRIPTS}\n",
    );
    assert.equal(valInterp.head.ignoreScripts.status, "unknown");
    assert.equal(valInterp.diagnostics[0]?.code, "NPMRC_ENV_INTERPOLATION");

    const regInterp = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "registry=${CUSTOM_REG}\n",
    );
    assert.equal(regInterp.head.defaultRegistry.status, "unknown");
    assert.equal(regInterp.diagnostics[0]?.code, "NPMRC_ENV_INTERPOLATION");

    const keyInterp = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "${DYNAMIC_KEY}=false\n",
    );
    assert.equal(keyInterp.head.ignoreScripts.status, "unknown");
    assert.equal(keyInterp.head.defaultRegistry.status, "unknown");
    assert.equal(keyInterp.head.scopedRegistries.status, "unknown");
    assert.equal(keyInterp.diagnostics[0]?.code, "NPMRC_ENV_INTERPOLATION");

    const bareKeyInterp = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "${DYNAMIC_BARE}\n",
    );
    assert.equal(bareKeyInterp.head.ignoreScripts.status, "unknown");
    assert.equal(bareKeyInterp.diagnostics[0]?.code, "NPMRC_ENV_INTERPOLATION");
  });

  it("fails closed on duplicate security keys", () => {
    const dupIgnore = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "ignore-scripts=true\nignore-scripts=false\n",
    );
    assert.equal(dupIgnore.head.ignoreScripts.status, "unknown");
    assert.ok(dupIgnore.diagnostics.some((d) => d.code === "NPMRC_DUPLICATE_KEY"));

    const dupBare = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "ignore-scripts\nignore-scripts=false\n",
    );
    assert.equal(dupBare.head.ignoreScripts.status, "unknown");
    assert.ok(dupBare.diagnostics.some((d) => d.code === "NPMRC_DUPLICATE_KEY"));

    const dupReg = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "registry=https://a.example/\nregistry=https://b.example/\n",
    );
    assert.equal(dupReg.head.defaultRegistry.status, "unknown");
    assert.ok(dupReg.diagnostics.some((d) => d.code === "NPMRC_DUPLICATE_KEY"));

    const dupScope = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "@org:registry=https://a.example/\n@org:registry=https://b.example/\n",
    );
    assert.equal(dupScope.head.scopedRegistries.status, "unknown");
    assert.ok(dupScope.diagnostics.some((d) => d.code === "NPMRC_DUPLICATE_KEY"));
  });

  it("fails closed on non-canonical casing, invalid scope, bare registry, sections, and invalid values", () => {
    const nonCanonIgnore = normalizePolicyPair(".npmrc", "npmrc", null, "IGNORE-SCRIPTS=false\n");
    assert.equal(nonCanonIgnore.head.ignoreScripts.status, "unknown");
    assert.equal(nonCanonIgnore.diagnostics[0]?.code, "NPMRC_AMBIGUOUS_KEY_CASING");

    const nonCanonReg = normalizePolicyPair(".npmrc", "npmrc", null, "Registry=https://a.example/\n");
    assert.equal(nonCanonReg.head.defaultRegistry.status, "unknown");
    assert.equal(nonCanonReg.diagnostics[0]?.code, "NPMRC_AMBIGUOUS_KEY_CASING");

    const badScope = normalizePolicyPair(".npmrc", "npmrc", null, "@org:Registry=https://a.example/\n");
    assert.equal(badScope.head.scopedRegistries.status, "unknown");
    assert.equal(badScope.diagnostics[0]?.code, "NPMRC_INVALID_KEY");

    const dotScope = normalizePolicyPair(".npmrc", "npmrc", null, "@.:registry=https://a.example/\n");
    assert.equal(dotScope.head.scopedRegistries.status, "unknown");
    assert.equal(dotScope.diagnostics[0]?.code, "NPMRC_INVALID_KEY");

    const bareReg = normalizePolicyPair(".npmrc", "npmrc", null, "registry\n");
    assert.equal(bareReg.head.defaultRegistry.status, "unknown");
    assert.equal(bareReg.diagnostics[0]?.code, "NPMRC_INVALID_VALUE");

    const bareScopedReg = normalizePolicyPair(".npmrc", "npmrc", null, "@org:registry\n");
    assert.equal(bareScopedReg.head.scopedRegistries.status, "unknown");
    assert.equal(bareScopedReg.diagnostics[0]?.code, "NPMRC_INVALID_VALUE");

    const section = normalizePolicyPair(".npmrc", "npmrc", null, "[auth]\nignore-scripts=true\n");
    assert.equal(section.head.ignoreScripts.status, "unknown");
    assert.equal(section.diagnostics[0]?.code, "NPMRC_UNSUPPORTED_SECTION");

    for (const badBool of ["", "1", "0", "yes", "TRUE", '"true" trailing', '"unclosed']) {
      const res = normalizePolicyPair(".npmrc", "npmrc", null, `ignore-scripts=${badBool}\n`);
      assert.equal(res.head.ignoreScripts.status, "unknown", `Expected unknown for ${badBool}`);
      assert.equal(res.diagnostics[0]?.code, "NPMRC_INVALID_VALUE");
    }

    for (const badUrl of ["ftp://reg.example/", "not-a-url", "file:///etc/passwd"]) {
      const res = normalizePolicyPair(".npmrc", "npmrc", null, `registry=${badUrl}\n`);
      assert.equal(res.head.defaultRegistry.status, "unknown", `Expected unknown for ${badUrl}`);
      assert.equal(res.diagnostics[0]?.code, "NPMRC_INVALID_REGISTRY_URL");
    }
  });

  it("rejects BOM, NUL, control chars, standalone CR, and enforces size/entry/scalar caps", () => {
    for (const [label, content] of [
      ["BOM", "\uFEFFignore-scripts=true\n"],
      ["NUL", "ignore-scripts=true\0\n"],
      ["BEL", "ignore-scripts=true\x07\n"],
      ["standalone CR", "ignore-scripts=true\rignore-scripts=false\n"],
      ["trailing CR", "ignore-scripts=true\r"],
    ] as const) {
      const res = normalizePolicyPair(".npmrc", "npmrc", null, content);
      assert.equal(res.head.ignoreScripts.status, "unknown", label);
      assert.equal(res.diagnostics[0]?.code, "NPMRC_INVALID_CHAR", label);
    }

    const tooLarge = normalizePolicyPair(".npmrc", "npmrc", null, "ignore-scripts=true\n", {
      maxFileBytes: 5,
    });
    assert.equal(tooLarge.head.ignoreScripts.status, "unknown");
    assert.equal(tooLarge.diagnostics[0]?.code, "LIMIT_FILE_TOO_LARGE");

    const tooMany = normalizePolicyPair(".npmrc", "npmrc", null, "a=1\nb=2\nc=3\n", {
      maxEntries: 2,
    });
    assert.equal(tooMany.head.ignoreScripts.status, "unknown");
    assert.equal(tooMany.diagnostics[0]?.code, "LIMIT_ENTRIES_EXCEEDED");

    const lineTooLong = normalizePolicyPair(".npmrc", "npmrc", null, "ignore-scripts=true\n", {
      maxScalarBytes: 8,
    });
    assert.equal(lineTooLong.head.ignoreScripts.status, "unknown");
    assert.equal(lineTooLong.diagnostics[0]?.code, "LIMIT_SCALAR_TOO_LARGE");
  });

  it("rejects unbalanced quotes on bare keys and security-like keys while discarding others", () => {
    const bareUnbalanced = normalizePolicyPair(".npmrc", "npmrc", null, '"unclosed\n');
    assert.equal(bareUnbalanced.head.ignoreScripts.status, "unknown");
    assert.equal(bareUnbalanced.diagnostics[0]?.code, "NPMRC_SYNTAX_ERROR");

    const secUnbalanced = normalizePolicyPair(".npmrc", "npmrc", null, '"ignore-scripts=false\n');
    assert.equal(secUnbalanced.head.ignoreScripts.status, "unknown");
    assert.equal(secUnbalanced.diagnostics[0]?.code, "NPMRC_SYNTAX_ERROR");

    const nonSecUnbalanced = normalizePolicyPair(".npmrc", "npmrc", null, '"always-auth=true\n');
    assert.deepEqual(nonSecUnbalanced.diagnostics, []);
  });

  it("strips inline comments on bare ignore-scripts before assignment and interpolation checks", () => {
    const bareWithAssignComment = normalizePolicyPair(".npmrc", "npmrc", null, "ignore-scripts # k=v\n");
    assert.deepEqual(bareWithAssignComment.diagnostics, []);
    assert.deepEqual(bareWithAssignComment.head.ignoreScripts, evidencePresent(true));

    const dupAfterBareComment = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "ignore-scripts # k=v\nignore-scripts=false\n",
    );
    assert.equal(dupAfterBareComment.head.ignoreScripts.status, "unknown");
    assert.equal(dupAfterBareComment.diagnostics[0]?.code, "NPMRC_DUPLICATE_KEY");

    const bareWithEnvComment = normalizePolicyPair(".npmrc", "npmrc", null, "ignore-scripts # ${ENV}\n");
    assert.deepEqual(bareWithEnvComment.diagnostics, []);
    assert.deepEqual(bareWithEnvComment.head.ignoreScripts, evidencePresent(true));
  });

  it("preserves field-level unknown evidence when later valid assignments appear", () => {
    const regAfterBad = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "registry # bad\nregistry=https://good.test/\n",
    );
    assert.equal(regAfterBad.head.defaultRegistry.status, "unknown");
    assert.ok(regAfterBad.diagnostics.some((d) => d.code === "NPMRC_INVALID_VALUE"));

    const bareAfterAmbig = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "IGNORE-SCRIPTS=false\nignore-scripts\n",
    );
    assert.equal(bareAfterAmbig.head.ignoreScripts.status, "unknown");
    assert.ok(bareAfterAmbig.diagnostics.some((d) => d.code === "NPMRC_AMBIGUOUS_KEY_CASING"));

    const assignAfterAmbig = normalizePolicyPair(
      ".npmrc",
      "npmrc",
      null,
      "IGNORE-SCRIPTS=false\nignore-scripts=true\n",
    );
    assert.equal(assignAfterAmbig.head.ignoreScripts.status, "unknown");
    assert.ok(assignAfterAmbig.diagnostics.some((d) => d.code === "NPMRC_AMBIGUOUS_KEY_CASING"));
  });
});

describe("policy adapter: pnpm-workspace.yaml", () => {
  it("normalizes all 9 fields on baseline from fixture", () => {
    const full = readFixture("pnpm-workspace-full.yaml");
    const delta = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", null, full);

    assert.equal(delta.format, "pnpm-workspace");
    assert.equal(delta.changeKind, "baseline");
    assert.deepEqual(delta.diagnostics, []);

    assert.equal(delta.head.allowBuilds.status, "present");
    assert.equal(Object.getPrototypeOf(delta.head.allowBuilds.value), null);
    assert.deepEqual(Object.keys(delta.head.allowBuilds.value), [
      "@scope/native",
      "esbuild",
      "sharp",
    ]);
    assert.equal(delta.head.allowBuilds.value["@scope/native"], "0.1.0");
    assert.equal(delta.head.allowBuilds.value["esbuild"], true);
    assert.equal(delta.head.allowBuilds.value["sharp"], false);

    assert.deepEqual(delta.head.onlyBuiltDependencies, evidencePresent(["esbuild", "sharp"]));
    assert.deepEqual(delta.head.ignoredBuiltDependencies, evidencePresent(["core-js"]));
    assert.deepEqual(delta.head.dangerouslyAllowAllBuilds, evidencePresent(false));
    assert.deepEqual(delta.head.trustPolicy, evidencePresent("no-downgrade"));
    assert.deepEqual(delta.head.trustPolicyExclude, evidencePresent(["legacy-pkg"]));
    assert.deepEqual(delta.head.minimumReleaseAge, evidencePresent(1440));

    assert.equal(delta.head.overrides.status, "present");
    assert.equal(Object.getPrototypeOf(delta.head.overrides.value), null);
    assert.deepEqual(Object.keys(delta.head.overrides.value), ["foo>bar", "lodash"]);

    assert.equal(delta.head.patchedDependencies.status, "present");
    assert.equal(Object.getPrototypeOf(delta.head.patchedDependencies.value), null);
    assert.deepEqual(delta.head.patchedDependencies.value["pkg-a@1.0.0"], {
      key: "pkg-a@1.0.0",
      path: evidencePresent("patches/pkg-a.patch"),
      hash: evidenceAbsent(),
    });
  });

  it("preserves base snapshot on deletion so LD008/LD009 trigger", () => {
    const full = readFixture("pnpm-workspace-full.yaml");
    const delta = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", full, null);
    assert.equal(delta.changeKind, "deleted");
    assert.deepEqual(delta.diagnostics, []);
    assert.deepEqual(delta.base.trustPolicy, evidencePresent("no-downgrade"));
    assert.deepEqual(delta.base.minimumReleaseAge, evidencePresent(1440));
    assert.deepEqual(delta.head.trustPolicy, evidenceAbsent());
    assert.deepEqual(delta.head.minimumReleaseAge, evidenceAbsent());
  });

  it("treats empty or comment-only YAML as all-absent without errors and rejects explicit null roots", () => {
    for (const emptyText of [
      "",
      "# just a comment\n\n",
      "---\n# cleared\n...\n",
      "%YAML 1.2\n---\n# empty\n...\n",
    ]) {
      const delta = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", null, emptyText);
      assert.deepEqual(delta.diagnostics, [], `Expected empty YAML valid: ${JSON.stringify(emptyText)}`);
      assert.deepEqual(delta.head.allowBuilds, evidenceAbsent());
      assert.deepEqual(delta.head.overrides, evidenceAbsent());
      assert.deepEqual(delta.head.patchedDependencies, evidenceAbsent());
    }

    for (const nullText of [
      "null\n",
      "~\n",
      "Null\n",
      "---\nnull\n",
      "!!null ''\n",
      "%YAML 1.2\n---\nnull\n",
    ]) {
      const delta = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", null, nullText);
      assert.equal(
        delta.diagnostics[0]?.code,
        "POLICY_INVALID_DOCUMENT",
        `Expected explicit null rejected: ${JSON.stringify(nullText)}`,
      );
      assert.equal(delta.head.allowBuilds.status, "unknown");
    }
  });

  it("fails closed at Layer A for non-mapping root or empty pair", () => {
    const arrRoot = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", null, "- a\n- b\n");
    assert.equal(arrRoot.diagnostics[0]?.code, "POLICY_INVALID_DOCUMENT");
    assert.equal(arrRoot.head.allowBuilds.status, "unknown");
    assert.equal(arrRoot.head.minimumReleaseAge.status, "unknown");

    const empty = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", null, null);
    assert.equal(empty.diagnostics[0]?.code, "POLICY_EMPTY_PAIR");
  });

  it("skips untouched corrupt fields in Layer B and rejects changed corrupt fields (CRIT-9)", () => {
    const base = [
      "packages:",
      "  - packages/*",
      "allowBuilds: 123",
      "minimumReleaseAge: -5",
      "trustPolicy: no-downgrade",
    ].join("\n");
    const head = [
      "packages:",
      "  - packages/*",
      "  - apps/*",
      "allowBuilds: 123",
      "minimumReleaseAge: -5",
      "trustPolicy: no-downgrade",
    ].join("\n");

    const unchanged = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", base, head);
    assert.deepEqual(unchanged.diagnostics, []);
    assert.deepEqual(unchanged.base.allowBuilds, evidenceAbsent());
    assert.deepEqual(unchanged.head.allowBuilds, evidenceAbsent());
    assert.deepEqual(unchanged.base.minimumReleaseAge, evidenceAbsent());
    assert.deepEqual(unchanged.head.minimumReleaseAge, evidenceAbsent());

    const changedCorrupt = normalizePolicyPair(
      "pnpm-workspace.yaml",
      "pnpm-workspace",
      base,
      [
        "allowBuilds: 'bad'",
        "onlyBuiltDependencies: 'not-array'",
        "ignoredBuiltDependencies: [123]",
        "dangerouslyAllowAllBuilds: 'yes'",
        "trustPolicy: '   '",
        "trustPolicyExclude: [true]",
        "minimumReleaseAge: -1",
        "overrides: { a: 123 }",
        "patchedDependencies: { a: false }",
      ].join("\n"),
    );
    assert.equal(changedCorrupt.head.allowBuilds.status, "unknown");
    assert.equal(changedCorrupt.head.onlyBuiltDependencies.status, "unknown");
    assert.equal(changedCorrupt.head.ignoredBuiltDependencies.status, "unknown");
    assert.equal(changedCorrupt.head.dangerouslyAllowAllBuilds.status, "unknown");
    assert.equal(changedCorrupt.head.trustPolicy.status, "unknown");
    assert.equal(changedCorrupt.head.trustPolicyExclude.status, "unknown");
    assert.equal(changedCorrupt.head.minimumReleaseAge.status, "unknown");
    assert.equal(changedCorrupt.head.overrides.status, "unknown");
    assert.equal(changedCorrupt.head.patchedDependencies.status, "unknown");
    assert.ok(changedCorrupt.diagnostics.every((d) => d.code === "POLICY_INVALID_FIELD"));
  });

  it("normalizes -0 minimumReleaseAge to 0 and skips key-reordered maps", () => {
    const negZero = normalizePolicyPair(
      "pnpm-workspace.yaml",
      "pnpm-workspace",
      null,
      "minimumReleaseAge: -0\n",
    );
    assert.deepEqual(negZero.diagnostics, []);
    assert.equal(negZero.head.minimumReleaseAge.status, "present");
    assert.equal(Object.is(negZero.head.minimumReleaseAge.value, 0), true);

    const base = "overrides:\n  a: '1'\n  b: '2'\n";
    const head = "overrides:\n  b: '2'\n  a: '1'\n";
    const reordered = normalizePolicyPair("pnpm-workspace.yaml", "pnpm-workspace", base, head);
    assert.deepEqual(reordered.diagnostics, []);
    assert.deepEqual(reordered.base.overrides, evidenceAbsent());
    assert.deepEqual(reordered.head.overrides, evidenceAbsent());
  });
});

describe("policy adapter: package.json", () => {
  it("parses canonical npm-allow-scripts.json fixture as Record<string, boolean>", () => {
    const fixtureText = readFixture("npm-allow-scripts.json");
    const delta = normalizePolicyPair("package.json", "package-json", null, fixtureText);

    assert.equal(delta.format, "package-json");
    assert.equal(delta.changeKind, "baseline");
    assert.deepEqual(delta.diagnostics, []);
    assert.equal(delta.head.allowScripts.status, "present");
    assert.equal(Object.getPrototypeOf(delta.head.allowScripts.value), null);
    assert.equal(delta.head.allowScripts.value["sharp@0.33.2"], true);
    assert.equal(delta.head.allowScripts.value["core-js"], false);
    assertSortedCodePoint(Object.keys(delta.head.allowScripts.value));
    for (const v of Object.values(delta.head.allowScripts.value)) {
      assert.equal(typeof v, "boolean");
    }
  });

  it("rejects non-boolean allowScripts values (CRIT-9)", () => {
    const delta = normalizePolicyPair(
      "package.json",
      "package-json",
      JSON.stringify({ allowScripts: { sharp: true } }),
      JSON.stringify({ allowScripts: { sharp: "true" } }),
    );
    assert.equal(delta.base.allowScripts.status, "present");
    assert.equal(delta.head.allowScripts.status, "unknown");
    assert.equal(delta.diagnostics.length, 1);
    assert.equal(delta.diagnostics[0]?.code, "POLICY_INVALID_FIELD");
    assert.equal(delta.diagnostics[0]?.entryKey, "allowScripts");
  });

  it("normalizes nested overrides (including '.' selector) and all 4 pnpm.* sub-fields", () => {
    const base = readFixture("package-json-policy-base.json");
    const head = readFixture("package-json-policy-head.json");
    const delta = normalizePolicyPair("package.json", "package-json", base, head);

    assert.deepEqual(delta.diagnostics, []);
    assert.equal(delta.head.allowScripts.status, "present");
    assert.deepEqual(Object.keys(delta.head.allowScripts.value), ["canvas", "sharp@0.33.2"]);

    assert.equal(delta.head.overrides.status, "present");
    assert.equal(Object.getPrototypeOf(delta.head.overrides.value), null);
    assert.deepEqual(Object.keys(delta.head.overrides.value), ["bar", "foo"]);
    const barOverride = delta.head.overrides.value["bar"];
    assert.ok(barOverride !== null && typeof barOverride === "object" && !Array.isArray(barOverride));
    const barMap = barOverride as Readonly<Record<string, unknown>>;
    assert.deepEqual(Object.keys(barMap), [".", "baz"]);
    assert.equal(barMap["."], "2.0.0");
    assert.equal(barMap["baz"], "3.1.0");

    assert.deepEqual(delta.head.pnpmOnlyBuiltDependencies, evidencePresent(["esbuild", "sharp"]));
    assert.deepEqual(
      delta.head.pnpmNeverBuiltDependencies,
      evidencePresent(["core-js", "telemetry"]),
    );
    assert.equal(delta.head.pnpmOverrides.status, "present");
    assert.deepEqual(Object.keys(delta.head.pnpmOverrides.value), ["lodash", "undici"]);
    assert.equal(delta.head.pnpmPatchedDependencies.status, "present");
    assert.deepEqual(Object.keys(delta.head.pnpmPatchedDependencies.value), [
      "dep@1.0.0",
      "other@2.0.0",
    ]);
    assert.deepEqual(delta.head.pnpmPatchedDependencies.value["other@2.0.0"], {
      key: "other@2.0.0",
      path: evidencePresent("patches/other.patch"),
      hash: evidenceAbsent(),
    });
  });

  it("keeps non-policy edits complete even when untouched allowScripts/overrides/pnpm are corrupt", () => {
    const base = JSON.stringify({
      name: "app",
      scripts: { test: "node --test" },
      allowScripts: { bad: "not-bool" },
      overrides: { bad: 123 },
      pnpm: "not-an-object",
    });
    const head = JSON.stringify({
      name: "app",
      scripts: { test: "node --test --watch" },
      allowScripts: { bad: "not-bool" },
      overrides: { bad: 123 },
      pnpm: "not-an-object",
    });

    const delta = normalizePolicyPair("package.json", "package-json", base, head);
    assert.deepEqual(delta.diagnostics, []);
    assert.deepEqual(delta.base.allowScripts, evidenceAbsent());
    assert.deepEqual(delta.head.allowScripts, evidenceAbsent());
    assert.deepEqual(delta.base.overrides, evidenceAbsent());
    assert.deepEqual(delta.head.overrides, evidenceAbsent());
    assert.deepEqual(delta.base.pnpmOnlyBuiltDependencies, evidenceAbsent());
    assert.deepEqual(delta.head.pnpmOnlyBuiltDependencies, evidenceAbsent());
    assert.deepEqual(delta.base.pnpmNeverBuiltDependencies, evidenceAbsent());
    assert.deepEqual(delta.head.pnpmNeverBuiltDependencies, evidenceAbsent());
    assert.deepEqual(delta.base.pnpmOverrides, evidenceAbsent());
    assert.deepEqual(delta.head.pnpmOverrides, evidenceAbsent());
    assert.deepEqual(delta.base.pnpmPatchedDependencies, evidenceAbsent());
    assert.deepEqual(delta.head.pnpmPatchedDependencies, evidenceAbsent());
  });

  it("emits 1 diagnostic and marks all 4 pnpm.* fields unknown when changed pnpm is not an object", () => {
    const base = JSON.stringify({ pnpm: { onlyBuiltDependencies: ["esbuild"] } });
    const head = JSON.stringify({ pnpm: 42 });

    const delta = normalizePolicyPair("package.json", "package-json", base, head);
    assert.equal(delta.diagnostics.length, 1);
    assert.equal(delta.diagnostics[0]?.code, "POLICY_INVALID_FIELD");
    assert.equal(delta.diagnostics[0]?.entryKey, "pnpm");
    assert.equal(delta.head.pnpmOnlyBuiltDependencies.status, "unknown");
    assert.equal(delta.head.pnpmNeverBuiltDependencies.status, "unknown");
    assert.equal(delta.head.pnpmOverrides.status, "unknown");
    assert.equal(delta.head.pnpmPatchedDependencies.status, "unknown");
  });

  it("rejects invalid root JSON, empty pair, and invalid nested overrides", () => {
    const arrRoot = normalizePolicyPair("package.json", "package-json", null, "[]");
    assert.equal(arrRoot.diagnostics[0]?.code, "POLICY_INVALID_DOCUMENT");
    assert.equal(arrRoot.head.allowScripts.status, "unknown");

    const empty = normalizePolicyPair("package.json", "package-json", null, null);
    assert.equal(empty.diagnostics[0]?.code, "POLICY_EMPTY_PAIR");

    const badNested = normalizePolicyPair(
      "package.json",
      "package-json",
      null,
      JSON.stringify({ overrides: { foo: { ".": ["not-string"] } } }),
    );
    assert.equal(badNested.head.overrides.status, "unknown");
    assert.equal(badNested.diagnostics[0]?.code, "POLICY_INVALID_FIELD");
  });
});
