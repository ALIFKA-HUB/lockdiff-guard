import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { MAX_MARKDOWN_BYTES } from "../../src/reporters/markdown.js";

interface MetafileShape {
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly outputs?: Readonly<
    Record<
      string,
      {
        readonly imports: ReadonlyArray<{ readonly path: string; readonly kind?: string }>;
      }
    >
  >;
}

interface BuildBundleResult {
  readonly code: string;
  readonly bytes: number;
  readonly sha256: string;
  readonly metafile: MetafileShape;
  readonly outPath: string;
}

interface BuildActionModule {
  buildActionBundle(options?: {
    readonly rootDir?: string;
    readonly write?: boolean;
  }): Promise<BuildBundleResult>;
}

interface VerifyBundleResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly sha256: string;
  readonly bytes: number;
  readonly inputCount: number;
}

interface VerifyBundleModule {
  ALLOWED_BUNDLE_MODULES: ReadonlySet<string>;
  REQUIRED_YAML_NOTICE_STRINGS: readonly string[];
  auditMetafile(metafile: MetafileShape): readonly string[];
  auditBundleContent(
    bundleText: string,
    metafile: MetafileShape,
    options?: {
      readonly rootDir?: string;
      readonly homeDir?: string;
      readonly platform?: string;
    },
  ): readonly string[];
  compareBundleBytes(
    diskBuf: Buffer,
    expectedCode: string,
    platform?: string,
  ): boolean;
  runVerifyBundle(
    rootDir?: string,
    options?: { readonly bundlePath?: string },
  ): Promise<VerifyBundleResult>;
}

const REPO_ROOT = process.cwd();
const DIST_BUNDLE_PATH = path.join(REPO_ROOT, "dist", "index.js");

const EXPECTED_ACTION_OUTPUTS = [
  "status",
  "decision",
  "blocking-count",
  "warning-count",
  "diagnostic-count",
] as const;

const GIT_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  LC_ALL: "C",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_TERMINAL_PROMPT: "0",
  GIT_AUTHOR_NAME: "Test Author",
  GIT_AUTHOR_EMAIL: "author@example.test",
  GIT_COMMITTER_NAME: "Test Committer",
  GIT_COMMITTER_EMAIL: "committer@example.test",
  GIT_AUTHOR_DATE: "2026-01-01T00:00:00Z",
  GIT_COMMITTER_DATE: "2026-01-01T00:00:00Z",
};

const VALID_INTEGRITY_A =
  "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
const VALID_INTEGRITY_B =
  "sha512-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB==";
const VALID_INTEGRITY_C =
  "sha512-CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC==";

async function loadBuildAction(): Promise<BuildActionModule> {
  const url = pathToFileURL(path.join(REPO_ROOT, "scripts", "build-action.mjs")).href;
  return (await import(url)) as BuildActionModule;
}

async function loadVerifyBundle(): Promise<VerifyBundleModule> {
  const url = pathToFileURL(path.join(REPO_ROOT, "scripts", "verify-bundle.mjs")).href;
  return (await import(url)) as VerifyBundleModule;
}

function git(cwd: string, args: readonly string[]): string {
  return execFileSync("git", [...args], {
    cwd,
    env: GIT_ENV,
    windowsHide: true,
    encoding: "utf8",
  }).trim();
}

function withTempDir(
  prefix: string,
  fn: (dir: string) => Promise<void> | void,
): Promise<void> {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  return Promise.resolve()
    .then(() => fn(dir))
    .finally(() => {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    });
}

function writeEventFile(dir: string, baseSha: string, headSha: string): string {
  const eventPath = path.join(dir, "event.json");
  writeFileSync(
    eventPath,
    JSON.stringify({
      pull_request: {
        base: { sha: baseSha },
        head: { sha: headSha },
      },
    }),
    "utf8",
  );
  return eventPath;
}

function makeCleanNpmLock(
  extraPackages?: Readonly<Record<string, Record<string, unknown>>>,
): string {
  return JSON.stringify(
    {
      name: "bundle-e2e-app",
      version: "1.0.0",
      lockfileVersion: 3,
      requires: true,
      packages: {
        "": { name: "bundle-e2e-app", version: "1.0.0" },
        "node_modules/safe-pkg": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/safe-pkg/-/safe-pkg-1.0.0.tgz",
          integrity: VALID_INTEGRITY_A,
        },
        ...(extraPackages ?? {}),
      },
    },
    null,
    2,
  );
}

function makeCleanPnpmLock(): string {
  return [
    "lockfileVersion: '9.0'",
    "",
    "packages:",
    "  lodash@4.17.21:",
    "    resolution:",
    `      integrity: ${VALID_INTEGRITY_A}`,
    "",
    "snapshots:",
    "  lodash@4.17.21: {}",
    "",
  ].join("\n");
}

function makeBlockingPnpmLock(): string {
  return [
    "lockfileVersion: '9.0'",
    "",
    "packages:",
    "  lodash@4.17.21:",
    "    resolution:",
    `      integrity: ${VALID_INTEGRITY_A}`,
    "  tar-pkg@1.0.0:",
    "    resolution:",
    "      tarball: https://evil.example.com/tar-pkg/-/tar-pkg-1.0.0.tgz",
    `      integrity: ${VALID_INTEGRITY_C}`,
    "    prepare: true",
    "",
    "snapshots:",
    "  lodash@4.17.21: {}",
    "  tar-pkg@1.0.0: {}",
    "",
  ].join("\n");
}

function createRepoWithPrMerge(
  repoDir: string,
  opts: {
    readonly baseFiles: Readonly<Record<string, string>>;
    readonly headFiles: Readonly<Record<string, string>>;
  },
): { readonly baseSha: string; readonly headSha: string } {
  mkdirSync(repoDir, { recursive: true });
  git(repoDir, ["init", "--initial-branch=main"]);
  for (const [relPath, content] of Object.entries(opts.baseFiles)) {
    const full = path.join(repoDir, relPath);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
  git(repoDir, ["add", "-A"]);
  git(repoDir, ["commit", "-m", "base commit"]);
  const baseSha = git(repoDir, ["rev-parse", "HEAD"]);

  git(repoDir, ["checkout", "-b", "pr-branch"]);
  for (const [relPath, content] of Object.entries(opts.headFiles)) {
    const full = path.join(repoDir, relPath);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content, "utf8");
  }
  git(repoDir, ["add", "-A"]);
  git(repoDir, ["commit", "--allow-empty", "-m", "pr head commit"]);
  const headSha = git(repoDir, ["rev-parse", "HEAD"]);

  git(repoDir, ["checkout", "main"]);
  git(repoDir, ["merge", "--no-ff", "pr-branch", "-m", "Merge PR"]);
  return { baseSha, headSha };
}

function cloneShallowDepth(srcDir: string, dstDir: string, depth: number): void {
  const fileUrl = `file://${srcDir.replaceAll("\\", "/")}`;
  git(path.dirname(dstDir), [
    "clone",
    `--depth=${depth}`,
    "--no-single-branch",
    fileUrl,
    dstDir,
  ]);
}

function parseGithubOutputHeredoc(raw: string): {
  readonly entries: Readonly<Record<string, string>>;
  readonly keys: readonly string[];
} {
  assert.ok(raw.endsWith("\n"), "GITHUB_OUTPUT must end with newline");
  const lines = raw.slice(0, -1).split("\n");
  const entries: Record<string, string> = Object.create(null) as Record<string, string>;
  const keys: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const header = lines[i]!;
    const sep = header.indexOf("<<");
    assert.ok(sep > 0, `Malformed GITHUB_OUTPUT header line: ${JSON.stringify(header)}`);
    const key = header.slice(0, sep);
    const delimiter = header.slice(sep + 2);
    assert.match(delimiter, /^ghadelimiter_[0-9a-f]{32}$/, "Delimiter must be CSPRNG hex");
    assert.ok(!Object.hasOwn(entries, key), `Duplicate GITHUB_OUTPUT key: ${key}`);

    const valueLines: string[] = [];
    i += 1;
    let closed = false;
    while (i < lines.length) {
      const line = lines[i]!;
      if (line === delimiter) {
        closed = true;
        i += 1;
        break;
      }
      valueLines.push(line);
      i += 1;
    }
    assert.ok(closed, `Unclosed heredoc delimiter for key ${key}`);
    const value = valueLines.join("\n");
    assert.ok(!value.includes("\n"), `Output value for ${key} must be single-line scalar`);
    assert.ok(!value.includes("\r"), `Output value for ${key} must not contain CR`);
    entries[key] = value;
    keys.push(key);
  }

  return { entries: { ...entries }, keys };
}

function runBundleSubprocess(
  cwd: string,
  envOverrides: Readonly<Record<string, string | undefined>>,
) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env["GITHUB_OUTPUT"];
  delete env["GITHUB_STEP_SUMMARY"];
  delete env["INPUT_FAIL-ON"];
  delete env["INPUT_ALLOW-HOSTS"];
  delete env["INPUT_IGNORE-PATHS"];
  delete env["INPUT_IGNORE-RULES"];
  for (const [key, val] of Object.entries(envOverrides)) {
    if (val === undefined) {
      delete env[key];
    } else {
      env[key] = val;
    }
  }

  return spawnSync(process.execPath, [DIST_BUNDLE_PATH], {
    cwd,
    env,
    windowsHide: true,
    encoding: "utf8",
  });
}

describe("T-SUPPLY-01: bundle dependency, HTTP import, and path audit", () => {
  it("verifies dist/index.js cleanly with src/ + node_modules/yaml/ inputs only", async () => {
    assert.ok(existsSync(DIST_BUNDLE_PATH), "dist/index.js must exist");
    const { buildActionBundle } = await loadBuildAction();
    const { runVerifyBundle } = await loadVerifyBundle();

    const verifyResult = await runVerifyBundle(REPO_ROOT);
    assert.equal(verifyResult.ok, true, `verify:bundle errors: ${verifyResult.errors.join("; ")}`);
    assert.equal(verifyResult.errors.length, 0);
    assert.ok(verifyResult.bytes > 0);
    assert.match(verifyResult.sha256, /^[0-9a-f]{64}$/);
    assert.ok(verifyResult.inputCount > 0);

    const built = await buildActionBundle({ rootDir: REPO_ROOT, write: false });
    const inputKeys = Object.keys(built.metafile.inputs);
    assert.equal(inputKeys.length, verifyResult.inputCount);
    for (const rawKey of inputKeys) {
      const normKey = rawKey.split("\\").join("/");
      assert.ok(
        normKey.startsWith("src/") || normKey.startsWith("node_modules/yaml/"),
        `Unexpected bundle input: ${normKey}`,
      );
    }
  });

  it("rejects forbidden HTTP/network imports, fetch calls, and leaked devDependencies", async () => {
    const { auditBundleContent, REQUIRED_YAML_NOTICE_STRINGS } = await loadVerifyBundle();
    const validNoticeBanner = `/*!\n${REQUIRED_YAML_NOTICE_STRINGS.map((s) => ` * ${s}`).join("\n")}\n */\n`;
    const cleanMetafile: MetafileShape = {
      inputs: { "src/action.ts": {} },
      outputs: { "action.js": { imports: [] } },
    };

    const rejectedSnippets: ReadonlyArray<{
      readonly label: string;
      readonly code: string;
      readonly match: RegExp;
    }> = [
      {
        label: "node:https import",
        code: 'import "node:https";\nexport const ok = true;\n',
        match: /node:https/,
      },
      {
        label: "https bare import",
        code: 'import "https";\nexport const ok = true;\n',
        match: /"https"/,
      },
      {
        label: "node:net import",
        code: 'import "node:net";\nexport const ok = true;\n',
        match: /node:net/,
      },
      {
        label: "node:http2 import",
        code: 'import "node:http2";\nexport const ok = true;\n',
        match: /node:http2/,
      },
      {
        label: "node:tls import",
        code: 'import "node:tls";\nexport const ok = true;\n',
        match: /node:tls/,
      },
      {
        label: "undici require",
        code: 'const u = require("undici");\nexport default u;\n',
        match: /undici/,
      },
      {
        label: "non-allowlisted require(node:https)",
        code: 'const h = require("node:https");\nexport default h;\n',
        match: /node:https/,
      },
      {
        label: "fetch call",
        code: 'export const run = () => fetch("https://example.test");\n',
        match: /fetch/i,
      },
      {
        label: "globalThis.fetch",
        code: "export const f = globalThis.fetch;\n",
        match: /fetch/i,
      },
      {
        label: "globalThis['fetch']",
        code: 'export const f = globalThis["fetch"];\n',
        match: /fetch/i,
      },
      {
        label: "process['getBuiltinModule']",
        code: 'export const g = process["getBuiltinModule"];\n',
        match: /getBuiltinModule/,
      },
      {
        label: "module['createRequire']",
        code: 'export const c = module["createRequire"];\n',
        match: /createRequire/,
      },
      {
        label: "dynamic import node:dns",
        code: 'export const load = () => import("node:dns");\n',
        match: /node:dns/,
      },
      {
        label: "dynamic import allowlisted node:fs",
        code: 'export const load = () => import("node:fs");\n',
        match: /Disallowed dynamic import\("node:fs"\)/,
      },
      {
        label: "dynamic import allowlisted node:buffer",
        code: 'export const load = () => import("node:buffer");\n',
        match: /Disallowed dynamic import\("node:buffer"\)/,
      },
      {
        label: "dynamic import(expr)",
        code: "export const load = (mod) => import(mod);\n",
        match: /dynamic import\(\) with non-static specifier/,
      },
      {
        label: "template expr dynamic import",
        code: "export const x = `${import('node:dns')}`;\n",
        match: /node:dns/,
      },
      {
        label: "computed require(name)",
        code: "export const load = (name) => require(name);\n",
        match: /dynamic require\(\) call/,
      },
      {
        label: "template literal require",
        code: "export const load = (x) => require(`${x}`);\n",
        match: /dynamic require\(\) call/,
      },
      {
        label: "require.call(null, 'node:fs')",
        code: 'export const f = require.call(null, "node:fs");\n',
        match: /loader \.call\(\) invocation/,
      },
      {
        label: "require.apply(null, ['node:fs'])",
        code: 'export const f = require.apply(null, ["node:fs"]);\n',
        match: /loader \.apply\(\) invocation/,
      },
      {
        label: "indirect (0, require)('node:https')",
        code: 'export const f = (0, require)("node:https");\n',
        match: /node:https/,
      },
      {
        label: "indirect (0, require)(name)",
        code: "export const f = (name) => (0, require)(name);\n",
        match: /dynamic require/,
      },
      {
        label: "syntax error rejected",
        code: "const broken = (;\n",
        match: /syntax check/i,
      },
    ];

    for (const tc of rejectedSnippets) {
      const errors = auditBundleContent(`${validNoticeBanner}${tc.code}`, cleanMetafile, {
        rootDir: REPO_ROOT,
      });
      assert.ok(
        errors.some((e) => tc.match.test(e)),
        `auditBundleContent must reject ${tc.label} matching ${tc.match}, got: ${errors.join("; ")}`,
      );
    }

    // Allowed buffer/node:buffer specifiers in both code and metafile.outputs
    const allowedBufferMetafile: MetafileShape = {
      inputs: { "src/action.ts": {} },
      outputs: {
        "action.js": {
          imports: [{ path: "buffer" }, { path: "node:buffer" }],
        },
      },
    };
    const allowedBufferErrors = auditBundleContent(
      `${validNoticeBanner}import "node:buffer";\nimport "buffer";\nexport const ok = true;\n`,
      allowedBufferMetafile,
      { rootDir: REPO_ROOT, homeDir: os.homedir() },
    );
    assert.deepEqual(allowedBufferErrors, []);

    // Simulated disallowed metafile.outputs[*].imports entries
    for (const badImport of ["node:http", "undici"]) {
      const badOutputMetafile: MetafileShape = {
        inputs: { "src/action.ts": {} },
        outputs: { "action.js": { imports: [{ path: badImport }] } },
      };
      const outErrors = auditBundleContent(
        `${validNoticeBanner}export const ok = true;\n`,
        badOutputMetafile,
        { rootDir: REPO_ROOT },
      );
      assert.ok(
        outErrors.some((e) => e.includes(badImport)),
        `Expected disallowed metafile output import error for ${badImport}, got: ${outErrors.join("; ")}`,
      );
    }

    // Simulated leaked devDependency in metafile
    const leakedMetafile: MetafileShape = {
      inputs: {
        "src/action.ts": {},
        "node_modules/esbuild/lib/main.js": {},
      },
      outputs: { "action.js": { imports: [] } },
    };
    const metaErrors = auditBundleContent(
      `${validNoticeBanner}export const ok = true;\n`,
      leakedMetafile,
      { rootDir: REPO_ROOT },
    );
    assert.ok(
      metaErrors.some((e) => e.includes("node_modules/esbuild/lib/main.js")),
      `Expected devDependency leak error, got: ${metaErrors.join("; ")}`,
    );

    // Non-import prose inside template literals must not false-positive
    const benignTemplate = `${validNoticeBanner}export const msg = \`Changed package from "\${name}" to "\${nextName}".\`;\n`;
    const benignErrors = auditBundleContent(benignTemplate, cleanMetafile, {
      rootDir: REPO_ROOT,
      homeDir: os.homedir(),
    });
    assert.deepEqual(benignErrors, []);
  });

  it("embeds verbatim yaml ISC license notices and rejects copies missing any notice string (P1-3)", async () => {
    const {
      ALLOWED_BUNDLE_MODULES,
      auditBundleContent,
      REQUIRED_YAML_NOTICE_STRINGS,
    } = await loadVerifyBundle();
    assert.ok(ALLOWED_BUNDLE_MODULES.has("buffer"));
    assert.ok(ALLOWED_BUNDLE_MODULES.has("node:buffer"));
    for (const netMod of [
      "http",
      "https",
      "http2",
      "net",
      "tls",
      "dns",
      "dgram",
      "undici",
      "node:http",
      "node:https",
      "node:http2",
      "node:net",
      "node:tls",
      "node:dns",
      "node:dgram",
    ]) {
      assert.equal(ALLOWED_BUNDLE_MODULES.has(netMod), false, `Must never allow ${netMod}`);
    }
    const { buildActionBundle } = await loadBuildAction();
    const built = await buildActionBundle({ rootDir: REPO_ROOT, write: false });
    const diskText = readFileSync(DIST_BUNDLE_PATH, "utf8");

    assert.equal(REQUIRED_YAML_NOTICE_STRINGS.length, 3);
    for (const notice of REQUIRED_YAML_NOTICE_STRINGS) {
      assert.ok(
        diskText.includes(notice),
        `dist/index.js must retain yaml ISC notice string: ${notice}`,
      );
      const mutated = diskText.replace(notice, "[removed]");
      const errors = auditBundleContent(mutated, built.metafile, { rootDir: REPO_ROOT });
      assert.ok(
        errors.some((e) => e.includes("yaml ISC license notice") && e.includes(JSON.stringify(notice))),
        `auditBundleContent must reject bundle missing "${notice}", got: ${errors.join("; ")}`,
      );
    }
  });

  it("validates metafile.inputs strictly by path segments while allowing src/rules/scripts.ts (P2-1)", async () => {
    const { auditMetafile } = await loadVerifyBundle();
    const { buildActionBundle } = await loadBuildAction();

    const rejectedInputs = [
      "node_modules/yaml/node_modules/extra/index.js",
      "src/node_modules/extra/index.js",
      "src/../node_modules/extra/index.js",
      "/abs/src/index.ts",
      "C:/src/index.ts",
      "src\\index.ts",
      "src/./index.ts",
      "src/tests/x.ts",
      "src/scripts/x.ts",
    ];

    for (const badInput of rejectedInputs) {
      const errors = auditMetafile({
        inputs: { [badInput]: {} },
        outputs: { "action.js": { imports: [] } },
      });
      assert.ok(
        errors.length > 0,
        `auditMetafile must reject input path "${badInput}"`,
      );
    }

    const scriptsRuleErrors = auditMetafile({
      inputs: { "src/rules/scripts.ts": {} },
      outputs: { "action.js": { imports: [] } },
    });
    assert.deepEqual(scriptsRuleErrors, []);

    const built = await buildActionBundle({ rootDir: REPO_ROOT, write: false });
    assert.deepEqual(auditMetafile(built.metafile), []);
  });

  it("rejects a 1-byte mutated copy of the real dist/index.js via options.bundlePath and --bundle CLI (P2-5)", async () => {
    const { runVerifyBundle } = await loadVerifyBundle();
    const verifyScriptPath = path.join(REPO_ROOT, "scripts", "verify-bundle.mjs");

    await withTempDir("lockdiff-verify-mutated-", async (tmpDir) => {
      const mutatedPath = path.join(tmpDir, "index.js");
      const realText = readFileSync(DIST_BUNDLE_PATH, "utf8");
      const marker = "Third-party notices bundled in this artifact:";
      assert.ok(realText.includes(marker), "Expected header banner comment marker in dist/index.js");
      const mutatedText = realText.replace(
        marker,
        "Third-party notices bundled in this artifact;",
      );
      assert.notEqual(mutatedText, realText);
      writeFileSync(mutatedPath, mutatedText, "utf8");

      const apiResult = await runVerifyBundle(REPO_ROOT, { bundlePath: mutatedPath });
      assert.equal(apiResult.ok, false);
      assert.equal(
        apiResult.errors.length,
        1,
        `Expected sole deterministic rebuild mismatch error, got: ${apiResult.errors.join("; ")}`,
      );
      assert.match(apiResult.errors[0]!, /does not match deterministic rebuild from source/);

      const cliRes = spawnSync(process.execPath, [verifyScriptPath, "--bundle", mutatedPath], {
        cwd: REPO_ROOT,
        windowsHide: true,
        encoding: "utf8",
      });
      assert.equal(cliRes.status, 1, `Expected exit 1, got ${cliRes.status}: ${cliRes.stderr}`);
      assert.match(cliRes.stderr, /does not match deterministic rebuild from source/);
      assert.ok(!cliRes.stderr.includes("syntax check"), `Unexpected syntax error in stderr: ${cliRes.stderr}`);

      // Invalid CLI flags fail closed with exit 1
      for (const badArgs of [["--bundle"], ["--bundle", mutatedPath, "--bundle", mutatedPath], ["--unknown"]]) {
        const badRes = spawnSync(process.execPath, [verifyScriptPath, ...badArgs], {
          cwd: REPO_ROOT,
          windowsHide: true,
          encoding: "utf8",
        });
        assert.equal(badRes.status, 1, `Expected exit 1 for args ${JSON.stringify(badArgs)}`);
      }
    });
  });
});

describe("T-RELEASE-01: deterministic rebuild and byte comparison", () => {
  it("produces byte-for-byte identical output across repeated in-memory builds", async () => {
    const { buildActionBundle } = await loadBuildAction();
    const first = await buildActionBundle({ rootDir: REPO_ROOT, write: false });
    const second = await buildActionBundle({ rootDir: REPO_ROOT, write: false });

    assert.equal(first.sha256, second.sha256);
    assert.equal(first.bytes, second.bytes);
    assert.equal(first.code, second.code);
  });

  it("detects 1-byte mutations and handles CRLF/lone-CR/invalid-UTF8 rules accurately", async () => {
    const { compareBundleBytes } = await loadVerifyBundle();
    const expected = "const a = 1;\nexport { a };\n";
    const expectedBuf = Buffer.from(expected, "utf8");
    const crlfBuf = Buffer.from(expected.replaceAll("\n", "\r\n"), "utf8");

    // Exact match passes on both platforms
    assert.equal(compareBundleBytes(expectedBuf, expected, "linux"), true);
    assert.equal(compareBundleBytes(expectedBuf, expected, "win32"), true);

    // 1-byte flip fails on both linux and win32
    const flipped = Buffer.from(expectedBuf);
    flipped[0] = flipped[0]! ^ 0x01;
    assert.equal(compareBundleBytes(flipped, expected, "linux"), false);
    assert.equal(compareBundleBytes(flipped, expected, "win32"), false);

    // Append 1 space fails on both linux and win32
    const appended = Buffer.from(`${expected} `, "utf8");
    assert.equal(compareBundleBytes(appended, expected, "linux"), false);
    assert.equal(compareBundleBytes(appended, expected, "win32"), false);

    // CRLF passes on win32, fails on linux
    assert.equal(compareBundleBytes(crlfBuf, expected, "win32"), true);
    assert.equal(compareBundleBytes(crlfBuf, expected, "linux"), false);

    // Lone CR fails on win32 (and linux)
    const loneCr = Buffer.from("const a = 1;\rexport { a };\n", "utf8");
    assert.equal(compareBundleBytes(loneCr, expected, "win32"), false);
    assert.equal(compareBundleBytes(loneCr, expected, "linux"), false);

    // Invalid UTF-8 fails on win32 (and linux)
    const invalidUtf8 = Buffer.from([0x63, 0x6f, 0x6e, 0x73, 0x74, 0xff, 0xfe]);
    assert.equal(compareBundleBytes(invalidUtf8, expected, "win32"), false);
    assert.equal(compareBundleBytes(invalidUtf8, expected, "linux"), false);
  });
});

describe("E2E subprocess execution of dist/index.js", () => {
  it("passes a clean PR on synthetic fetch-depth: 2 merge commit (exit 0)", async () => {
    await withTempDir("lockdiff-bundle-pass-", (root) => {
      const origin = path.join(root, "origin");
      const clone = path.join(root, "clone");
      const { baseSha, headSha } = createRepoWithPrMerge(origin, {
        baseFiles: {
          "package-lock.json": makeCleanNpmLock(),
          "pnpm-lock.yaml": makeCleanPnpmLock(),
        },
        headFiles: {
          "package-lock.json": makeCleanNpmLock({
            "node_modules/nice-pkg": {
              version: "1.0.0",
              resolved: "https://registry.npmjs.org/nice-pkg/-/nice-pkg-1.0.0.tgz",
              integrity: VALID_INTEGRITY_B,
            },
          }),
          "pnpm-lock.yaml": makeCleanPnpmLock(),
        },
      });
      cloneShallowDepth(origin, clone, 2);

      const eventPath = writeEventFile(root, baseSha, headSha);
      const outputPath = path.join(root, "github-output.txt");
      const summaryPath = path.join(root, "github-summary.md");

      const res = runBundleSubprocess(clone, {
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_OUTPUT: outputPath,
        GITHUB_STEP_SUMMARY: summaryPath,
      });

      assert.equal(res.error, undefined);
      assert.equal(res.stderr, "");
      assert.equal(res.status, 0);
      assert.equal(
        res.stdout,
        "lockdiff-guard: pass (status=complete, blocking=0, warnings=0, diagnostics=0)\n",
      );

      const parsedOut = parseGithubOutputHeredoc(readFileSync(outputPath, "utf8"));
      assert.deepEqual(parsedOut.keys, EXPECTED_ACTION_OUTPUTS);
      assert.deepEqual(parsedOut.entries, {
        status: "complete",
        decision: "pass",
        "blocking-count": "0",
        "warning-count": "0",
        "diagnostic-count": "0",
      });

      const summaryBytes = readFileSync(summaryPath);
      assert.ok(summaryBytes.byteLength < MAX_MARKDOWN_BYTES);
      const summary = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        summaryBytes,
      );
      assert.ok(summary.includes("## lockdiff-guard: PASSED"));
    });
  });

  it("blocks a PR modifying both package-lock.json v3 and pnpm-lock.yaml v9.0 (exit 1)", async () => {
    await withTempDir("lockdiff-bundle-block-", (root) => {
      const origin = path.join(root, "origin");
      const clone = path.join(root, "clone");
      const { baseSha, headSha } = createRepoWithPrMerge(origin, {
        baseFiles: {
          "package-lock.json": makeCleanNpmLock(),
          "pnpm-lock.yaml": makeCleanPnpmLock(),
        },
        headFiles: {
          "package-lock.json": makeCleanNpmLock({
            "node_modules/safe-pkg": {
              version: "1.0.0",
              resolved: "https://registry.npmjs.org/safe-pkg/-/safe-pkg-1.0.0.tgz",
              integrity: VALID_INTEGRITY_A,
              hasInstallScript: true,
            },
          }),
          "pnpm-lock.yaml": makeBlockingPnpmLock(),
        },
      });
      cloneShallowDepth(origin, clone, 2);

      const eventPath = writeEventFile(root, baseSha, headSha);
      const outputPath = path.join(root, "github-output.txt");
      const summaryPath = path.join(root, "github-summary.md");

      const res = runBundleSubprocess(clone, {
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_OUTPUT: outputPath,
        GITHUB_STEP_SUMMARY: summaryPath,
      });

      assert.equal(res.error, undefined);
      assert.equal(res.stderr, "");
      assert.equal(res.status, 1);
      assert.ok(!res.stdout.includes("Dynamic require"), "Must not hit CJS dynamic require error");
      assert.ok(res.stdout.includes("::error "), "Expected ::error annotations on stdout");

      const parsedOut = parseGithubOutputHeredoc(readFileSync(outputPath, "utf8"));
      assert.deepEqual(parsedOut.keys, EXPECTED_ACTION_OUTPUTS);
      assert.equal(parsedOut.entries["status"], "complete");
      assert.equal(parsedOut.entries["decision"], "block");
      assert.ok(
        Number(parsedOut.entries["blocking-count"]) >= 2,
        `Expected blocking-count >= 2, got ${parsedOut.entries["blocking-count"]}`,
      );
      assert.equal(parsedOut.entries["diagnostic-count"], "0");

      const summaryBytes = readFileSync(summaryPath);
      assert.ok(summaryBytes.byteLength < MAX_MARKDOWN_BYTES);
      const summary = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        summaryBytes,
      );
      assert.ok(summary.includes("package-lock.json"));
      assert.ok(summary.includes("pnpm-lock.yaml"));
      assert.ok(summary.includes("LD001"));
    });
  });

  it("fails closed with GIT_SHALLOW_CHECKOUT on fetch-depth: 1 PR (exit 2)", async () => {
    await withTempDir("lockdiff-bundle-shallow-", (root) => {
      const origin = path.join(root, "origin");
      const clone = path.join(root, "clone");
      const { baseSha, headSha } = createRepoWithPrMerge(origin, {
        baseFiles: { "package-lock.json": makeCleanNpmLock() },
        headFiles: {
          "package-lock.json": makeCleanNpmLock({
            "node_modules/safe-pkg": {
              version: "1.0.0",
              resolved: "https://registry.npmjs.org/safe-pkg/-/safe-pkg-1.0.0.tgz",
              integrity: VALID_INTEGRITY_A,
              hasInstallScript: true,
            },
          }),
        },
      });
      cloneShallowDepth(origin, clone, 1);

      const eventPath = writeEventFile(root, baseSha, headSha);
      const outputPath = path.join(root, "github-output.txt");

      const res = runBundleSubprocess(clone, {
        GITHUB_EVENT_NAME: "pull_request",
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_OUTPUT: outputPath,
      });

      assert.equal(res.error, undefined);
      assert.equal(res.stderr, "");
      assert.equal(res.status, 2);
      assert.ok(res.stdout.includes("GIT_SHALLOW_CHECKOUT"));
      assert.ok(res.stdout.includes("Set fetch-depth: 2 (or 0) on actions/checkout"));

      const parsedOut = parseGithubOutputHeredoc(readFileSync(outputPath, "utf8"));
      assert.deepEqual(parsedOut.keys, EXPECTED_ACTION_OUTPUTS);
      assert.deepEqual(parsedOut.entries, {
        status: "incomplete",
        decision: "error",
        "blocking-count": "0",
        "warning-count": "0",
        "diagnostic-count": "1",
      });
    });
  });
});
