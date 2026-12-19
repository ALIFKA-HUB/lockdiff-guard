import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { parseDocument } from "yaml";

const REPO_ROOT = process.cwd();
const VERIFY_DEPS_SCRIPT = path.join(REPO_ROOT, "scripts", "verify-deps.mjs");

function runVerifyDeps(targetDir: string) {
  return spawnSync(process.execPath, [VERIFY_DEPS_SCRIPT, targetDir], {
    encoding: "utf8",
  });
}

function withTempRepo(
  pkgJson: Record<string, unknown>,
  srcFiles: Record<string, string>,
  fn: (dir: string) => void,
): void {
  const dir = mkdtempSync(path.join(tmpdir(), "lockdiff-guard-m0-"));
  try {
    writeFileSync(path.join(dir, "package.json"), JSON.stringify(pkgJson, null, 2), "utf8");
    for (const [relPath, content] of Object.entries(srcFiles)) {
      const fullPath = path.join(dir, relPath);
      mkdirSync(path.dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, content, "utf8");
    }
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("M0 scaffold smoke tests", () => {
  it("loads verified npm/cli v12 allowScripts canonical fixture", () => {
    const fixturePath = path.join(
      REPO_ROOT,
      "tests",
      "fixtures",
      "policy",
      "npm-allow-scripts.json",
    );
    const parsed = JSON.parse(readFileSync(fixturePath, "utf8")) as {
      allowScripts?: Record<string, unknown>;
    };
    assert.ok(parsed.allowScripts && typeof parsed.allowScripts === "object");
    const entries = Object.entries(parsed.allowScripts);
    assert.ok(entries.length >= 6);
    for (const [spec, allowed] of entries) {
      assert.equal(typeof spec, "string");
      assert.equal(typeof allowed, "boolean", `Expected boolean value for ${spec}`);
    }
    assert.equal(parsed.allowScripts["sharp@0.33.2"], true);
    assert.equal(parsed.allowScripts["esbuild@0.24.0 || 0.24.2"], true);
    assert.equal(parsed.allowScripts["canvas"], true);
    assert.equal(parsed.allowScripts["core-js"], false);
  });

  it("supports strict YAML.parseDocument via sole runtime dependency yaml", () => {
    const doc = parseDocument("lockfileVersion: '9.0'\npackages: {}\n", {
      schema: "core",
      strict: true,
      uniqueKeys: true,
      merge: false,
      customTags: [],
      resolveKnownTags: false,
    });
    assert.equal(doc.errors.length, 0);
    assert.deepEqual(doc.toJS({ maxAliasCount: 0 }), {
      lockfileVersion: "9.0",
      packages: {},
    });
  });

  it("verify-deps passes when deps === ['yaml'] and source only mentions fetch in strings/comments/identifiers/regex", () => {
    withTempRepo(
      { name: "fixture-ok", dependencies: { yaml: "2.9.1" } },
      {
        "src/git.ts": [
          "// Never call git fetch during offline scans.",
          "/* fetch-depth: 2 is required for synthetic PR merge commits */",
          "export const fetchDepth = 2;",
          "export const hint = 'Set fetch-depth: 2 (or 0) on actions/checkout';",
          "export const msg = `Do not run git fetch (depth=${fetchDepth})`;",
          "export const urlPattern = /^https?:\\/\\/['\"]?fetch/;",
        ].join("\n"),
      },
      (dir) => {
        const res = runVerifyDeps(dir);
        assert.equal(res.status, 0, `Expected pass, got stderr: ${res.stderr}`);
      },
    );
  });

  it("verify-deps rejects extra production dependencies", () => {
    withTempRepo(
      { name: "fixture-bad-deps", dependencies: { yaml: "2.9.1", undici: "7.0.0" } },
      {},
      (dir) => {
        const res = runVerifyDeps(dir);
        assert.notEqual(res.status, 0);
        assert.match(res.stderr, /dependencies/i);
      },
    );
  });

  it("verify-deps rejects forbidden HTTP client imports and global fetch calls", () => {
    const forbiddenSamples = [
      `import https from "node:https";\nexport const x = https;\n`,
      `import { request } from 'http';\nexport const x = request;\n`,
      `import 'node:http2';\n`,
      `export async function load() { return import("undici"); }\n`,
      `import { Octokit } from "@octokit/rest";\nexport const o = Octokit;\n`,
      `export async function bad() { return fetch("https://example.com"); }\n`,
      `export function bad2() { return globalThis.fetch("https://example.com"); }\n`,
      `export function bad3() { return globalThis["fetch"]("https://example.com"); }\n`,
      "export function bad4() { return `${fetch('https://example.com')}`; }\n",
    ];

    for (const sample of forbiddenSamples) {
      withTempRepo(
        { name: "fixture-bad-http", dependencies: { yaml: "2.9.1" } },
        { "src/bad.ts": sample },
        (dir) => {
          const res = runVerifyDeps(dir);
          assert.notEqual(res.status, 0, `Expected failure for sample: ${sample}`);
          assert.match(res.stderr, /forbidden HTTP/i, `Unexpected stderr for sample: ${sample}\n${res.stderr}`);
        },
      );
    }
  });
});
