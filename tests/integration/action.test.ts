import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import {
  formatGithubOutputBlock,
  parseActionListInput,
  runAction,
  type ActionOutputName,
} from "../../src/action.js";
import type { GitCommandRunner } from "../../src/adapters/git.js";
import { isSafeObject, parseSafeYaml } from "../../src/adapters/parse.js";
import { MAX_FILE_BYTES, MAX_SCALAR_BYTES } from "../../src/core/limits.js";
import { MAX_MARKDOWN_BYTES } from "../../src/reporters/markdown.js";

const execFileAsync = promisify(execFile);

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

const VALID_SHA_BASE = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const VALID_SHA_HEAD = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const ZERO_SHA = "0000000000000000000000000000000000000000";

const EXPECTED_ACTION_INPUTS = [
  "allow-hosts",
  "fail-on",
  "ignore-paths",
  "ignore-rules",
] as const;

const EXPECTED_ACTION_OUTPUTS: readonly ActionOutputName[] = [
  "status",
  "decision",
  "blocking-count",
  "warning-count",
  "diagnostic-count",
] as const;

function git(cwd: string, args: readonly string[], input?: string | Buffer): string {
  return execFileSync("git", [...args], {
    cwd,
    env: GIT_ENV,
    input,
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

function writeEventFile(dir: string, payload: string | Buffer, name = "event.json"): string {
  const eventPath = path.join(dir, name);
  writeFileSync(eventPath, payload);
  return eventPath;
}

function makeValidEventJson(baseSha: string, headSha: string): string {
  return JSON.stringify({
    pull_request: {
      base: { sha: baseSha },
      head: { sha: headSha },
    },
  });
}

function makeCleanLock(overrides?: {
  readonly extraPackages?: Readonly<Record<string, Record<string, unknown>>>;
}): string {
  return JSON.stringify(
    {
      name: "fixture-app",
      version: "1.0.0",
      lockfileVersion: 3,
      requires: true,
      packages: {
        "": { name: "fixture-app", version: "1.0.0" },
        "node_modules/safe-pkg": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/safe-pkg/-/safe-pkg-1.0.0.tgz",
          integrity:
            "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        },
        ...(overrides?.extraPackages ?? {}),
      },
    },
    null,
    2,
  );
}

function makeBlockedLock(pkgName = "safe-pkg", extra?: Record<string, unknown>): string {
  return makeCleanLock({
    extraPackages: {
      [`node_modules/${pkgName}`]: {
        version: "1.0.0",
        resolved: `https://evil.example.com/${pkgName}/-/${pkgName}-1.0.0.tgz`,
        integrity:
          "sha512-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB==",
        hasInstallScript: true,
        ...(extra ?? {}),
      },
    },
  });
}

function parseGithubOutputHeredoc(raw: string): {
  readonly entries: Readonly<Record<string, string>>;
  readonly keys: readonly string[];
  readonly delimiters: readonly string[];
} {
  assert.ok(raw.endsWith("\n"), "GITHUB_OUTPUT must end with newline");
  const lines = raw.slice(0, -1).split("\n");
  const entries: Record<string, string> = Object.create(null) as Record<string, string>;
  const keys: string[] = [];
  const delimiters: string[] = [];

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
    delimiters.push(delimiter);
  }

  return { entries: { ...entries }, keys, delimiters };
}

function createRepoWithPrMerge(
  repoDir: string,
  opts: {
    readonly baseFiles: Readonly<Record<string, string>>;
    readonly headFiles: Readonly<Record<string, string>>;
  },
): { readonly baseSha: string; readonly headSha: string; readonly mergeSha: string } {
  mkdirSync(repoDir, { recursive: true });
  git(repoDir, ["init", "--initial-branch=main"]);
  for (const [relPath, content] of Object.entries(opts.baseFiles)) {
    const full = path.join(repoDir, relPath);
    writeFileSync(full, content);
  }
  git(repoDir, ["add", "-A"]);
  git(repoDir, ["commit", "-m", "base commit"]);
  const baseSha = git(repoDir, ["rev-parse", "HEAD"]);

  git(repoDir, ["checkout", "-b", "pr-branch"]);
  for (const [relPath, content] of Object.entries(opts.headFiles)) {
    const full = path.join(repoDir, relPath);
    writeFileSync(full, content);
  }
  git(repoDir, ["add", "-A"]);
  git(repoDir, ["commit", "--allow-empty", "-m", "pr head commit"]);
  const headSha = git(repoDir, ["rev-parse", "HEAD"]);

  git(repoDir, ["checkout", "main"]);
  git(repoDir, ["merge", "--no-ff", "pr-branch", "-m", "Merge PR"]);
  const mergeSha = git(repoDir, ["rev-parse", "HEAD"]);

  return { baseSha, headSha, mergeSha };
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

function makeEnv(
  base: Readonly<Record<string, string | undefined>>,
): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GITHUB_OUTPUT: undefined,
    GITHUB_STEP_SUMMARY: undefined,
    "INPUT_FAIL-ON": undefined,
    "INPUT_ALLOW-HOSTS": undefined,
    "INPUT_IGNORE-PATHS": undefined,
    "INPUT_IGNORE-RULES": undefined,
    ...base,
  };
}

function tryCreateSymlink(target: string, linkPath: string): boolean {
  try {
    symlinkSync(target, linkPath, "file");
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | null)?.code;
    if (code === "EPERM" || code === "EACCES" || code === "ENOSYS") {
      return false;
    }
    throw err;
  }
}

describe("action.yml contract", () => {
  it("declares exact v0.1.0 node24 metadata, 4 inputs, and 5 outputs", () => {
    const actionYmlPath = path.resolve(process.cwd(), "action.yml");
    assert.ok(existsSync(actionYmlPath), "action.yml must exist at repository root");
    const raw = readFileSync(actionYmlPath, "utf8");
    const parsed = parseSafeYaml(raw, "action.yml");
    assert.equal(parsed.ok, true);
    assert.ok(isSafeObject(parsed.value));

    assert.equal(parsed.value["name"], "lockdiff-guard");
    assert.equal(typeof parsed.value["description"], "string");
    assert.ok((parsed.value["description"] as string).length > 0);

    const runs = parsed.value["runs"];
    assert.ok(isSafeObject(runs));
    assert.equal(runs["using"], "node24");
    assert.equal(runs["main"], "dist/index.js");

    const inputs = parsed.value["inputs"];
    assert.ok(isSafeObject(inputs));
    const inputsObj = inputs;
    assert.deepEqual(Object.keys(inputsObj).sort(), [...EXPECTED_ACTION_INPUTS]);
    const failOnInput = inputsObj["fail-on"];
    assert.ok(isSafeObject(failOnInput));
    assert.equal(failOnInput["default"], "high");
    assert.equal(failOnInput["required"], false);
    for (const key of ["allow-hosts", "ignore-paths", "ignore-rules"] as const) {
      const inp = inputsObj[key];
      assert.ok(isSafeObject(inp));
      assert.equal(inp["default"], "");
      assert.equal(inp["required"], false);
    }

    // Zero v0.1.1 / v0.2.0 inputs
    for (const forbidden of ["comment", "token", "github-token", "config", "enrich"]) {
      assert.equal(Object.hasOwn(inputs, forbidden), false, `Forbidden input: ${forbidden}`);
    }

    const outputs = parsed.value["outputs"];
    assert.ok(isSafeObject(outputs));
    assert.deepEqual(
      Object.keys(outputs).sort(),
      [...EXPECTED_ACTION_OUTPUTS].sort(),
    );
  });
});

describe("action helpers", () => {
  it("parseActionListInput splits newlines and commas, trims ASCII spaces/tabs, and drops empties", () => {
    assert.deepEqual(parseActionListInput(undefined), { ok: true, values: [] });
    assert.deepEqual(parseActionListInput(""), { ok: true, values: [] });
    assert.deepEqual(parseActionListInput("  \t ,\r\n\t "), { ok: true, values: [] });
    assert.deepEqual(parseActionListInput("a.example.com, b.example.com\r\n\tc.example.com  \n"), {
      ok: true,
      values: ["a.example.com", "b.example.com", "c.example.com"],
    });
  });

  it("parseActionListInput rejects control characters and oversized scalars", () => {
    assert.deepEqual(parseActionListInput("ok\x00bad"), { ok: false });
    assert.deepEqual(parseActionListInput("ok\x1bbad"), { ok: false });
    assert.deepEqual(parseActionListInput("ok\x7fbad"), { ok: false });
    assert.deepEqual(parseActionListInput("a".repeat(MAX_SCALAR_BYTES + 1)), { ok: false });
  });

  it("formatGithubOutputBlock emits exact 5 heredoc outputs and validates values/delimiter", () => {
    const valid = {
      status: "complete",
      decision: "pass",
      "blocking-count": "0",
      "warning-count": "1",
      "diagnostic-count": "0",
    } as const;

    const block = formatGithubOutputBlock(valid);
    const parsed = parseGithubOutputHeredoc(block);
    assert.deepEqual(parsed.keys, EXPECTED_ACTION_OUTPUTS);
    assert.deepEqual(parsed.entries, { ...valid });

    const fixed = formatGithubOutputBlock(valid, "CUSTOM_DELIM_123");
    assert.ok(fixed.includes("status<<CUSTOM_DELIM_123\ncomplete\nCUSTOM_DELIM_123\n"));
    assert.ok(fixed.endsWith("\n"));

    assert.throws(
      () => formatGithubOutputBlock({ ...valid, status: "bad" }),
      RangeError,
    );
    assert.throws(
      () => formatGithubOutputBlock({ ...valid, decision: "warn" }),
      RangeError,
    );
    assert.throws(
      () => formatGithubOutputBlock({ ...valid, "blocking-count": "-1" }),
      RangeError,
    );
    assert.throws(
      () => formatGithubOutputBlock({ ...valid, "warning-count": "01" }),
      RangeError,
    );
    assert.throws(
      () => formatGithubOutputBlock({ ...valid, "diagnostic-count": "1\n::error::x" }),
      RangeError,
    );
    assert.throws(() => formatGithubOutputBlock(valid, "bad\ndelim"), RangeError);
    assert.throws(() => formatGithubOutputBlock(valid, "complete"), RangeError);
    assert.throws(() => formatGithubOutputBlock(valid, ""), RangeError);
  });
});

describe("T-ACTION-01: event validation, inputs, and git ref acquisition", () => {
  it("fails closed with ACTION_INVALID_EVENT and zero git calls for wrong/unset GITHUB_EVENT_NAME", async () => {
    await withTempDir("lockdiff-act-evname-", async (dir) => {
      const eventPath = writeEventFile(dir, makeValidEventJson(VALID_SHA_BASE, VALID_SHA_HEAD));
      for (const eventName of [undefined, "push", "pull_request_target", "workflow_dispatch"]) {
        let gitCalls = 0;
        const spyRunner: GitCommandRunner = async () => {
          gitCalls += 1;
          return { ok: false, code: "GIT_COMMAND_FAILED", message: "must not run" };
        };
        const stdoutChunks: string[] = [];
        const outputPath = path.join(dir, `out-${String(eventName)}.txt`);
        const summaryPath = path.join(dir, `sum-${String(eventName)}.md`);

        const code = await runAction({
          cwd: dir,
          env: makeEnv({
            GITHUB_EVENT_NAME: eventName,
            GITHUB_EVENT_PATH: eventPath,
            GITHUB_OUTPUT: outputPath,
            GITHUB_STEP_SUMMARY: summaryPath,
          }),
          stdout: (c) => stdoutChunks.push(c),
          commandRunner: spyRunner,
        });

        assert.equal(code, 2);
        assert.equal(gitCalls, 0);
        const stdout = stdoutChunks.join("");
        assert.ok(stdout.includes("ACTION_INVALID_EVENT"));
        assert.ok(!stdout.includes(eventPath));

        const parsedOut = parseGithubOutputHeredoc(readFileSync(outputPath, "utf8"));
        assert.deepEqual(parsedOut.entries, {
          status: "incomplete",
          decision: "error",
          "blocking-count": "0",
          "warning-count": "0",
          "diagnostic-count": "1",
        });
        assert.ok(readFileSync(summaryPath, "utf8").includes("ACTION\\_INVALID\\_EVENT"));
      }
    });
  });

  it("rejects malformed/unsafe GITHUB_EVENT_PATH payloads without leaking path or contents", async () => {
    await withTempDir("lockdiff-act-evpath-", async (dir) => {
      const sentinel = "EVENT_PAYLOAD_SENTINEL_9f8e7d";
      const missingPath = path.join(dir, "missing-event.json");
      const symlinkTarget = writeEventFile(
        dir,
        makeValidEventJson(VALID_SHA_BASE, VALID_SHA_HEAD),
        "real-target.json",
      );
      const symlinkPath = path.join(dir, "symlink-event.json");
      const hasSymlink = tryCreateSymlink(symlinkTarget, symlinkPath);

      const cases: ReadonlyArray<{ readonly name: string; readonly eventPath: string | undefined }> = [
        { name: "unset", eventPath: undefined },
        { name: "empty", eventPath: "" },
        { name: "nul-in-path", eventPath: `${missingPath}\x00.json` },
        { name: "missing", eventPath: missingPath },
        { name: "directory", eventPath: dir },
        {
          name: "malformed-json",
          eventPath: writeEventFile(dir, `{invalid:${sentinel}`, "bad.json"),
        },
        {
          name: "duplicate-escaped-key",
          eventPath: writeEventFile(
            dir,
            `{"pull_request":{"base":{"sha":"${VALID_SHA_BASE}","\\u0073ha":"${VALID_SHA_BASE}"},"head":{"sha":"${VALID_SHA_HEAD}"}}}`,
            "dup.json",
          ),
        },
        {
          name: "zero-sha",
          eventPath: writeEventFile(dir, makeValidEventJson(ZERO_SHA, VALID_SHA_HEAD), "zero.json"),
        },
        {
          name: "uppercase-sha",
          eventPath: writeEventFile(
            dir,
            makeValidEventJson(VALID_SHA_BASE.toUpperCase(), VALID_SHA_HEAD),
            "upper.json",
          ),
        },
        {
          name: "short-sha",
          eventPath: writeEventFile(
            dir,
            makeValidEventJson(VALID_SHA_BASE.slice(0, 39), VALID_SHA_HEAD),
            "short.json",
          ),
        },
        {
          name: "non-object-pr",
          eventPath: writeEventFile(dir, `{"pull_request":"${sentinel}"}`, "nonobj.json"),
        },
        {
          name: "nul-byte-in-file",
          eventPath: writeEventFile(
            dir,
            Buffer.concat([
              Buffer.from(makeValidEventJson(VALID_SHA_BASE, VALID_SHA_HEAD), "utf8"),
              Buffer.from([0x00]),
            ]),
            "nul.json",
          ),
        },
        {
          name: "oversized-file",
          eventPath: writeEventFile(dir, Buffer.alloc(MAX_FILE_BYTES + 1, 0x20), "big.json"),
        },
        ...(hasSymlink ? [{ name: "symlink", eventPath: symlinkPath }] : []),
      ];

      for (const tc of cases) {
        let gitCalls = 0;
        const stdoutChunks: string[] = [];
        const stderrChunks: string[] = [];
        const summaryPath = path.join(dir, `summary-${tc.name}.md`);

        const code = await runAction({
          cwd: dir,
          env: makeEnv({
            GITHUB_EVENT_NAME: "pull_request",
            GITHUB_EVENT_PATH: tc.eventPath,
            GITHUB_STEP_SUMMARY: summaryPath,
          }),
          stdout: (c) => stdoutChunks.push(c),
          stderr: (c) => stderrChunks.push(c),
          commandRunner: async () => {
            gitCalls += 1;
            return { ok: false, code: "GIT_COMMAND_FAILED", message: "must not run" };
          },
        });

        assert.equal(code, 2, `Case ${tc.name} must exit 2`);
        assert.equal(gitCalls, 0, `Case ${tc.name} must not invoke git`);
        const combined =
          stdoutChunks.join("") + stderrChunks.join("") + readFileSync(summaryPath, "utf8");
        assert.ok(combined.includes("ACTION_INVALID_EVENT"), `Case ${tc.name} diagnostic`);
        assert.ok(!combined.includes(sentinel), `Case ${tc.name} leaked payload sentinel`);
        if (tc.eventPath !== undefined && tc.eventPath.length > 0 && !tc.eventPath.includes("\0")) {
          assert.ok(!combined.includes(tc.eventPath), `Case ${tc.name} leaked event path`);
        }
      }
    });
  });

  it("fails closed with GIT_SHALLOW_CHECKOUT and actionable message on fetch-depth: 1", async () => {
    await withTempDir("lockdiff-act-shallow1-", async (root) => {
      const origin = path.join(root, "origin");
      const clone = path.join(root, "clone");
      const { baseSha, headSha } = createRepoWithPrMerge(origin, {
        baseFiles: { "package-lock.json": makeCleanLock() },
        headFiles: { "package-lock.json": makeBlockedLock() },
      });
      // Wait: clone with depth=1 only fetches the single merge commit without base ancestor
      cloneShallowDepth(origin, clone, 1);
      // Checkout detached single commit? Actually on depth=1 clone, merge commit has 2 parent SHAs
      // listed in commit object, but baseSha object is missing in shallow repo.
      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const stdoutChunks: string[] = [];
      const outputPath = path.join(root, "out.txt");

      const code = await runAction({
        cwd: clone,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_OUTPUT: outputPath,
        }),
        stdout: (c) => stdoutChunks.push(c),
      });

      assert.equal(code, 2);
      const stdout = stdoutChunks.join("");
      assert.ok(stdout.includes("GIT_SHALLOW_CHECKOUT"));
      assert.ok(stdout.includes("Set fetch-depth: 2 (or 0) on actions/checkout"));
      const parsedOut = parseGithubOutputHeredoc(readFileSync(outputPath, "utf8"));
      assert.equal(parsedOut.entries["status"], "incomplete");
      assert.equal(parsedOut.entries["decision"], "error");
      assert.equal(parsedOut.entries["diagnostic-count"], "1");
    });
  });

  it("passes clean PR and blocks risky PR on synthetic 2-parent merge commit (fetch-depth: 2)", async () => {
    await withTempDir("lockdiff-act-depth2-pass-", async (root) => {
      const origin = path.join(root, "origin");
      const clone = path.join(root, "clone");
      const { baseSha, headSha } = createRepoWithPrMerge(origin, {
        baseFiles: { "package-lock.json": makeCleanLock() },
        headFiles: {
          "package-lock.json": makeCleanLock({
            extraPackages: {
              "node_modules/nice-pkg": {
                version: "1.0.0",
                resolved: "https://registry.npmjs.org/nice-pkg/-/nice-pkg-1.0.0.tgz",
                integrity:
                  "sha512-CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC==",
              },
            },
          }),
        },
      });
      cloneShallowDepth(origin, clone, 2);
      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const outputPath = path.join(root, "out.txt");
      const stdoutChunks: string[] = [];

      const code = await runAction({
        cwd: clone,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_OUTPUT: outputPath,
        }),
        stdout: (c) => stdoutChunks.push(c),
      });

      assert.equal(code, 0);
      assert.deepEqual(parseGithubOutputHeredoc(readFileSync(outputPath, "utf8")).entries, {
        status: "complete",
        decision: "pass",
        "blocking-count": "0",
        "warning-count": "0",
        "diagnostic-count": "0",
      });
      assert.ok(stdoutChunks.join("").startsWith("lockdiff-guard: pass "));
    });

    await withTempDir("lockdiff-act-depth2-block-", async (root) => {
      const origin = path.join(root, "origin");
      const clone = path.join(root, "clone");
      const { baseSha, headSha } = createRepoWithPrMerge(origin, {
        baseFiles: { "package-lock.json": makeCleanLock() },
        headFiles: { "package-lock.json": makeBlockedLock() },
      });
      cloneShallowDepth(origin, clone, 2);
      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const outputPath = path.join(root, "out.txt");

      const code = await runAction({
        cwd: clone,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_OUTPUT: outputPath,
        }),
        stdout: () => {},
      });

      assert.equal(code, 1);
      const parsedOut = parseGithubOutputHeredoc(readFileSync(outputPath, "utf8"));
      assert.equal(parsedOut.entries["status"], "complete");
      assert.equal(parsedOut.entries["decision"], "block");
      assert.ok(Number(parsedOut.entries["blocking-count"]) >= 1);
    });
  });

  it("supports explicit head.sha checkout with full history (fetch-depth: 0 fallback via merge-base)", async () => {
    await withTempDir("lockdiff-act-full-", async (root) => {
      const repo = path.join(root, "repo");
      const { baseSha, headSha } = createRepoWithPrMerge(repo, {
        baseFiles: { "package-lock.json": makeCleanLock() },
        headFiles: { "package-lock.json": makeBlockedLock() },
      });
      git(repo, ["checkout", headSha]);
      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const outputPath = path.join(root, "out.txt");

      const code = await runAction({
        cwd: repo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_OUTPUT: outputPath,
        }),
        stdout: () => {},
      });

      assert.equal(code, 1);
      const parsedOut = parseGithubOutputHeredoc(readFileSync(outputPath, "utf8"));
      assert.equal(parsedOut.entries["status"], "complete");
      assert.equal(parsedOut.entries["decision"], "block");
    });
  });

  it("fails closed on shallow octopus merge (3-parent HEAD at fetch-depth: 2)", async () => {
    await withTempDir("lockdiff-act-octopus-", async (root) => {
      const origin = path.join(root, "origin");
      const clone = path.join(root, "clone");
      mkdirSync(origin, { recursive: true });
      git(origin, ["init", "--initial-branch=main"]);
      writeFileSync(path.join(origin, "package-lock.json"), makeCleanLock());
      git(origin, ["add", "-A"]);
      git(origin, ["commit", "-m", "base"]);
      const baseSha = git(origin, ["rev-parse", "HEAD"]);

      git(origin, ["checkout", "-b", "b1"]);
      writeFileSync(path.join(origin, "package-lock.json"), makeBlockedLock("pkg-a"));
      git(origin, ["add", "-A"]);
      git(origin, ["commit", "-m", "head1"]);
      const headSha = git(origin, ["rev-parse", "HEAD"]);

      git(origin, ["checkout", "main"]);
      git(origin, ["checkout", "-b", "b2"]);
      writeFileSync(path.join(origin, "extra.txt"), "extra");
      git(origin, ["add", "-A"]);
      git(origin, ["commit", "-m", "head2"]);

      git(origin, ["checkout", "main"]);
      git(origin, ["merge", "--no-ff", "b1", "b2", "-m", "octopus"]);

      cloneShallowDepth(origin, clone, 2);
      const revListParents = git(clone, ["rev-list", "--parents", "-n", "1", "HEAD"]).split(" ");
      assert.equal(revListParents.length, 4, "Octopus HEAD must show merge commit + 3 parents");
      for (const sha of revListParents) {
        assert.match(sha, /^[0-9a-f]{40}$/);
      }

      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const stdoutChunks: string[] = [];

      const code = await runAction({
        cwd: clone,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
        }),
        stdout: (c) => stdoutChunks.push(c),
      });

      assert.equal(code, 2);
      const stdout = stdoutChunks.join("");
      assert.ok(stdout.includes("GIT_SHALLOW_CHECKOUT"));
      assert.ok(stdout.includes("Set fetch-depth: 2 (or 0) on actions/checkout"));
    });
  });

  it("applies valid INPUT_* suppressions (newline and comma separated) and rejects invalid inputs without echo", async () => {
    await withTempDir("lockdiff-act-inputs-", async (root) => {
      const repo = path.join(root, "repo");
      const { baseSha, headSha } = createRepoWithPrMerge(repo, {
        baseFiles: { "package-lock.json": makeCleanLock() },
        headFiles: {
          "package-lock.json": makeCleanLock({
            extraPackages: {
              "node_modules/corp-pkg": {
                version: "1.0.0",
                resolved: "https://corp.example.com/corp-pkg/-/corp-pkg-1.0.0.tgz",
                integrity:
                  "sha512-DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD==",
              },
            },
          }),
        },
      });
      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const outputPath = path.join(root, "out-ok.txt");

      const okCode = await runAction({
        cwd: repo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_OUTPUT: outputPath,
          "INPUT_FAIL-ON": "  high \t",
          "INPUT_ALLOW-HOSTS": "  corp.example.com , \n\t \n",
          "INPUT_IGNORE-PATHS": "docs/**\n, fixtures/**",
          "INPUT_IGNORE-RULES": "LD041, \n",
        }),
        stdout: () => {},
      });
      assert.equal(okCode, 0);
      assert.equal(parseGithubOutputHeredoc(readFileSync(outputPath, "utf8")).entries["decision"], "pass");

      // Invalid inputs fail closed without echoing sentinel or calling git
      const sentinel = "SECRET_INPUT_SENTINEL_XYZ";
      const invalidCases: ReadonlyArray<Readonly<Record<string, string>>> = [
        { "INPUT_FAIL-ON": sentinel },
        { "INPUT_ALLOW-HOSTS": `https://${sentinel}/bad` },
        { "INPUT_IGNORE-PATHS": `../${sentinel}/package-lock.json` },
        { "INPUT_IGNORE-PATHS": `\\${sentinel}` },
        { "INPUT_IGNORE-PATHS": `C:/${sentinel}` },
        { "INPUT_IGNORE-PATHS": `/${sentinel}` },
        { "INPUT_IGNORE-PATHS": `./.` },
        { "INPUT_IGNORE-RULES": `LD999_${sentinel}` },
        { "INPUT_ALLOW-HOSTS": `ok\x00${sentinel}` },
      ];

      for (let i = 0; i < invalidCases.length; i += 1) {
        let gitCalls = 0;
        const stdoutChunks: string[] = [];
        const stderrChunks: string[] = [];
        const sumPath = path.join(root, `sum-bad-${i}.md`);

        const badCode = await runAction({
          cwd: root,
          env: makeEnv({
            GITHUB_EVENT_NAME: "pull_request",
            GITHUB_EVENT_PATH: eventPath,
            GITHUB_STEP_SUMMARY: sumPath,
            ...invalidCases[i]!,
          }),
          stdout: (c) => stdoutChunks.push(c),
          stderr: (c) => stderrChunks.push(c),
          commandRunner: async () => {
            gitCalls += 1;
            return { ok: false, code: "GIT_COMMAND_FAILED", message: "must not run" };
          },
        });
        assert.equal(badCode, 2, `invalid case ${i}`);
        assert.equal(gitCalls, 0, `invalid case ${i} must not invoke git`);
        const allText =
          stdoutChunks.join("") + stderrChunks.join("") + readFileSync(sumPath, "utf8");
        assert.ok(!allText.includes(sentinel), `invalid case ${i} echoed sentinel`);
      }
    });
  });
});

describe("E2E all-sink T-NPMRC-01 and T-OUTPUT-01", () => {
  it("sanitizes secrets, escapes markdown/annotations, caps annotations at 9+1 (diagnostics-first), and emits only 5 whitelisted scalar outputs", async () => {
    await withTempDir("lockdiff-act-sinks-", async (root) => {
      const repo = path.join(root, "repo");
      const tokenSentinel = "NPMRC_TOKEN_SENTINEL_7a8b9c";
      const userinfoSentinel = "USERINFO_SENTINEL_4d5e6f";
      const querySentinel = "QUERY_SENTINEL_1a2b3c";

      const basePackages: Record<string, Record<string, unknown>> = {};
      const headPackages: Record<string, Record<string, unknown>> = {};
      for (let i = 0; i < 22; i += 1) {
        const name = `risky-pkg-${String(i).padStart(2, "0")}`;
        basePackages[`node_modules/${name}`] = {
          version: "1.0.0",
          resolved: `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,
          integrity:
            "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        };
        headPackages[`node_modules/${name}`] = {
          version: "1.0.0",
          resolved:
            i === 0
              ? `https://user:${userinfoSentinel}@evil.example.com/${name}/-/${name}-1.0.0.tgz?token=${querySentinel}`
              : `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,
          integrity:
            "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
          hasInstallScript: true,
        };
      }
      // Malicious locator with injected workflow command, Markdown link, raw HTML, ANSI escapes, and multibyte UTF-8
      const injectedName =
        "pkg-inject-中文-𝄞\r\n::error::INJECTED_CMD [click](javascript:alert(1)) <script>x</script>\x1b[31m";
      headPackages[`node_modules/${injectedName}`] = {
        version: "1.0.0",
        resolved: `https://user:${userinfoSentinel}@evil.example.com/p/-/p-1.0.0.tgz?token=${querySentinel}`,
        integrity:
          "sha512-EEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEE==",
        hasInstallScript: true,
      };

      const { baseSha, headSha } = createRepoWithPrMerge(repo, {
        baseFiles: {
          "package-lock.json": makeCleanLock({ extraPackages: basePackages }),
          ".npmrc": "ignore-scripts=true\n",
        },
        headFiles: {
          "package-lock.json": makeCleanLock({ extraPackages: headPackages }),
          ".npmrc": `ignore-scripts=false\n//registry.npmjs.org/:_authToken=${tokenSentinel}\n`,
        },
      });

      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const outputPath = path.join(root, "github-output.txt");
      const summaryPath = path.join(root, "github-summary.md");
      const stdoutChunks: string[] = [];
      const stderrChunks: string[] = [];

      const code = await runAction({
        cwd: repo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_OUTPUT: outputPath,
          GITHUB_STEP_SUMMARY: summaryPath,
        }),
        stdout: (c) => stdoutChunks.push(c),
        stderr: (c) => stderrChunks.push(c),
      });

      assert.equal(code, 2);

      const rawOutput = readFileSync(outputPath, "utf8");
      const summaryBytes = readFileSync(summaryPath);
      const strictUtf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
      const summary = strictUtf8.decode(summaryBytes);
      const stdout = stdoutChunks.join("");
      const stderr = stderrChunks.join("");

      // 1. $GITHUB_OUTPUT strict heredoc & exact 5 whitelisted keys
      const parsedOutput = parseGithubOutputHeredoc(rawOutput);
      assert.deepEqual(parsedOutput.keys, EXPECTED_ACTION_OUTPUTS);
      assert.equal(parsedOutput.entries["status"], "incomplete");
      assert.equal(parsedOutput.entries["decision"], "error");
      assert.ok(Number(parsedOutput.entries["blocking-count"]) > 20);
      assert.equal(parsedOutput.entries["diagnostic-count"], "1");

      // 2. $GITHUB_STEP_SUMMARY budget, valid UTF-8, escaping, no PR comment marker
      assert.ok(summaryBytes.byteLength < MAX_MARKDOWN_BYTES);
      assert.ok(!summary.includes("<!-- lockdiff-guard:report:v1 -->"));
      assert.ok(!summary.includes("<script>"));
      assert.ok(!summary.includes("[click](javascript:"));
      assert.ok(!summary.includes("\x1b["));

      // 3. stdout annotations diagnostics-first 9+1 cap and no command injection
      const stdoutLines = stdout.trimEnd().split("\n");
      const errorLines = stdoutLines.filter((l) => l.startsWith("::error "));
      const warningLines = stdoutLines.filter((l) => l.startsWith("::warning "));
      assert.equal(errorLines.length, 10, "Error annotations must be capped at 9+1");
      assert.ok(warningLines.length <= 10, "Warning annotations must be capped at 10");
      assert.ok(
        errorLines[0]!.includes("NPM_INVALID_LOCATOR"),
        "Error diagnostics must be emitted before blocking findings",
      );
      assert.ok(errorLines[9]!.includes("...and "));
      assert.ok(!stdout.includes("\r\n::"));
      assert.equal(
        stdoutLines.filter((l) => l.startsWith("::error::INJECTED_CMD")).length,
        0,
      );
      assert.ok(!stdout.includes("\x1b["));
      assert.match(
        stdoutLines[stdoutLines.length - 1]!,
        /^lockdiff-guard: error \(status=incomplete, blocking=\d+, warnings=\d+, diagnostics=1\)$/,
      );

      // 4. Zero secret sentinels across ALL sinks
      for (const [sinkName, sinkText] of [
        ["GITHUB_OUTPUT", rawOutput],
        ["GITHUB_STEP_SUMMARY", summary],
        ["stdout", stdout],
        ["stderr", stderr],
      ] as const) {
        assert.ok(!sinkText.includes(tokenSentinel), `Token leaked in ${sinkName}`);
        assert.ok(!sinkText.includes(userinfoSentinel), `Userinfo leaked in ${sinkName}`);
        assert.ok(!sinkText.includes(querySentinel), `Query sentinel leaked in ${sinkName}`);
      }
      assert.equal(stderr, "");
    });
  });

  it("handles unset GITHUB_OUTPUT and GITHUB_STEP_SUMMARY safely", async () => {
    await withTempDir("lockdiff-act-nosinks-", async (root) => {
      const repo = path.join(root, "repo");
      const { baseSha, headSha } = createRepoWithPrMerge(repo, {
        baseFiles: { "package-lock.json": makeCleanLock() },
        headFiles: { "package-lock.json": makeCleanLock() },
      });
      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const stdoutChunks: string[] = [];

      const code = await runAction({
        cwd: repo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
        }),
        stdout: (c) => stdoutChunks.push(c),
      });

      assert.equal(code, 0);
      assert.equal(
        stdoutChunks.join(""),
        "lockdiff-guard: pass (status=complete, blocking=0, warnings=0, diagnostics=0)\n",
      );
    });
  });

  it("fails closed without crashing when GITHUB_STEP_SUMMARY or GITHUB_OUTPUT write fails", async () => {
    await withTempDir("lockdiff-act-sinkfail-", async (root) => {
      const repo = path.join(root, "repo");
      const { baseSha, headSha } = createRepoWithPrMerge(repo, {
        baseFiles: { "package-lock.json": makeCleanLock() },
        headFiles: { "package-lock.json": makeCleanLock() },
      });
      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));

      // Directory as GITHUB_STEP_SUMMARY
      const stdoutSummaryFail: string[] = [];
      const outOk = path.join(root, "out-summary-fail.txt");
      const code1 = await runAction({
        cwd: repo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_STEP_SUMMARY: root,
          GITHUB_OUTPUT: outOk,
        }),
        stdout: (c) => stdoutSummaryFail.push(c),
      });
      assert.equal(code1, 2);
      assert.ok(stdoutSummaryFail.join("").includes("ACTION_SUMMARY_WRITE_FAILED"));
      assert.deepEqual(parseGithubOutputHeredoc(readFileSync(outOk, "utf8")).entries, {
        status: "incomplete",
        decision: "error",
        "blocking-count": "0",
        "warning-count": "0",
        "diagnostic-count": "1",
      });

      // Directory as GITHUB_OUTPUT on a clean pass run (P2-1a) + valid GITHUB_STEP_SUMMARY (Issue #4)
      const stdoutOutFail: string[] = [];
      const sumOutFail = path.join(root, "summary-out-fail.md");
      const code2 = await runAction({
        cwd: repo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_STEP_SUMMARY: sumOutFail,
          GITHUB_OUTPUT: root,
        }),
        stdout: (c) => stdoutOutFail.push(c),
      });
      assert.equal(code2, 2);
      const outFailLines = stdoutOutFail.join("").trimEnd().split("\n");
      assert.equal(outFailLines.filter((l) => l.startsWith("::error ")).length, 1);
      assert.ok(outFailLines[0]!.includes("ACTION_OUTPUT_WRITE_FAILED"));
      assert.equal(
        outFailLines[outFailLines.length - 1],
        "lockdiff-guard: error (status=incomplete, blocking=0, warnings=0, diagnostics=1)",
      );
      const sumOutFailText = readFileSync(sumOutFail, "utf8");
      assert.ok(Buffer.byteLength(sumOutFailText, "utf8") < MAX_MARKDOWN_BYTES);
      assert.ok(sumOutFailText.includes("## lockdiff-guard: INCOMPLETE"));
      assert.ok(sumOutFailText.includes("ACTION\\_OUTPUT\\_WRITE\\_FAILED"));
      assert.equal(sumOutFailText.includes("## lockdiff-guard: PASSED"), false);

      // Directory as GITHUB_OUTPUT on a 12-blocking-findings run (P2-1b) + valid GITHUB_STEP_SUMMARY (Issue #4)
      const blockingRepo = path.join(root, "blocking-repo");
      const basePkgs: Record<string, Record<string, unknown>> = {};
      const headPkgs: Record<string, Record<string, unknown>> = {};
      for (let i = 0; i < 12; i += 1) {
        const name = `blk-pkg-${String(i).padStart(2, "0")}`;
        basePkgs[`node_modules/${name}`] = {
          version: "1.0.0",
          resolved: `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,
          integrity:
            "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        };
        headPkgs[`node_modules/${name}`] = {
          version: "1.0.0",
          resolved: `https://registry.npmjs.org/${name}/-/${name}-1.0.0.tgz`,
          integrity:
            "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
          hasInstallScript: true,
        };
      }
      const blockingRefs = createRepoWithPrMerge(blockingRepo, {
        baseFiles: { "package-lock.json": makeCleanLock({ extraPackages: basePkgs }) },
        headFiles: { "package-lock.json": makeCleanLock({ extraPackages: headPkgs }) },
      });
      const blockingEventPath = writeEventFile(
        root,
        makeValidEventJson(blockingRefs.baseSha, blockingRefs.headSha),
        "blocking-event.json",
      );

      const stdoutBlockOutFail: string[] = [];
      const sumBlockOutFail = path.join(root, "summary-block-out-fail.md");
      const codeBlockOutFail = await runAction({
        cwd: blockingRepo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: blockingEventPath,
          GITHUB_STEP_SUMMARY: sumBlockOutFail,
          GITHUB_OUTPUT: root,
        }),
        stdout: (c) => stdoutBlockOutFail.push(c),
      });
      assert.equal(codeBlockOutFail, 2);
      const blockOutFailLines = stdoutBlockOutFail.join("").trimEnd().split("\n");
      const blockOutFailErrors = blockOutFailLines.filter((l) => l.startsWith("::error "));
      assert.equal(blockOutFailErrors.length, 10, "Must cap total ::error lines at 10 (never 11)");
      assert.ok(
        blockOutFailErrors[0]!.includes("ACTION_OUTPUT_WRITE_FAILED"),
        "ACTION_OUTPUT_WRITE_FAILED must be emitted FIRST",
      );
      assert.equal(
        blockOutFailLines[blockOutFailLines.length - 1],
        "lockdiff-guard: error (status=incomplete, blocking=12, warnings=0, diagnostics=1)",
      );
      const sumBlockOutFailText = readFileSync(sumBlockOutFail, "utf8");
      assert.ok(Buffer.byteLength(sumBlockOutFailText, "utf8") < MAX_MARKDOWN_BYTES);
      assert.ok(sumBlockOutFailText.includes("## lockdiff-guard: INCOMPLETE"));
      assert.ok(sumBlockOutFailText.includes("ACTION\\_OUTPUT\\_WRITE\\_FAILED"));
      assert.equal(sumBlockOutFailText.includes("## lockdiff-guard: BLOCKED"), false);
      assert.ok(sumBlockOutFailText.includes("blk-pkg-00"));

      // Directory as GITHUB_STEP_SUMMARY on a blocking report (P3-4)
      const stdoutBlockSumFail: string[] = [];
      const outBlockSumFail = path.join(root, "out-block-sum-fail.txt");
      const codeBlockSumFail = await runAction({
        cwd: blockingRepo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: blockingEventPath,
          GITHUB_STEP_SUMMARY: root,
          GITHUB_OUTPUT: outBlockSumFail,
        }),
        stdout: (c) => stdoutBlockSumFail.push(c),
      });
      assert.equal(codeBlockSumFail, 2);
      const blockSumFailLines = stdoutBlockSumFail.join("").trimEnd().split("\n");
      const blockSumFailErrors = blockSumFailLines.filter((l) => l.startsWith("::error "));
      assert.ok(blockSumFailErrors.length <= 10);
      assert.ok(blockSumFailErrors[0]!.includes("ACTION_SUMMARY_WRITE_FAILED"));
      assert.deepEqual(
        parseGithubOutputHeredoc(readFileSync(outBlockSumFail, "utf8")).entries,
        {
          status: "incomplete",
          decision: "error",
          "blocking-count": "12",
          "warning-count": "0",
          "diagnostic-count": "1",
        },
      );

      // Directory as GITHUB_STEP_SUMMARY on an already-incomplete report (P3-4)
      const stdoutIncSumFail: string[] = [];
      const outIncSumFail = path.join(root, "out-inc-sum-fail.txt");
      const codeIncSumFail = await runAction({
        cwd: repo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          "INPUT_FAIL-ON": "not-a-valid-level",
          GITHUB_STEP_SUMMARY: root,
          GITHUB_OUTPUT: outIncSumFail,
        }),
        stdout: (c) => stdoutIncSumFail.push(c),
      });
      assert.equal(codeIncSumFail, 2);
      const incSumFailStdout = stdoutIncSumFail.join("");
      assert.ok(incSumFailStdout.includes("ACTION_SUMMARY_WRITE_FAILED"));
      assert.ok(incSumFailStdout.includes("CONFIG_INVALID_FAIL_ON"));
      assert.deepEqual(
        parseGithubOutputHeredoc(readFileSync(outIncSumFail, "utf8")).entries,
        {
          status: "incomplete",
          decision: "error",
          "blocking-count": "0",
          "warning-count": "0",
          "diagnostic-count": "2",
        },
      );

      // NUL byte path in both sinks
      const stdoutNul: string[] = [];
      const code3 = await runAction({
        cwd: repo,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_STEP_SUMMARY: `${root}\x00summary.md`,
          GITHUB_OUTPUT: `${root}\x00output.txt`,
        }),
        stdout: (c) => stdoutNul.push(c),
      });
      assert.equal(code3, 2);
      assert.ok(stdoutNul.join("").includes("ACTION_SUMMARY_WRITE_FAILED"));
      assert.ok(stdoutNul.join("").includes("ACTION_OUTPUT_WRITE_FAILED"));

      // Symlink sink if OS permits
      const realTarget = path.join(root, "sink-target.txt");
      writeFileSync(realTarget, "");
      const linkSink = path.join(root, "sink-link.txt");
      if (tryCreateSymlink(realTarget, linkSink)) {
        const stdoutSym: string[] = [];
        const code4 = await runAction({
          cwd: repo,
          env: makeEnv({
            GITHUB_EVENT_NAME: "pull_request",
            GITHUB_EVENT_PATH: eventPath,
            GITHUB_STEP_SUMMARY: linkSink,
            GITHUB_OUTPUT: linkSink,
          }),
          stdout: (c) => stdoutSym.push(c),
        });
        assert.equal(code4, 2);
        assert.ok(stdoutSym.join("").includes("ACTION_SUMMARY_WRITE_FAILED"));
        assert.ok(stdoutSym.join("").includes("ACTION_OUTPUT_WRITE_FAILED"));
        assert.equal(readFileSync(realTarget, "utf8"), "");

        // Valid GITHUB_STEP_SUMMARY with symlink GITHUB_OUTPUT (Issue #4)
        const sumSymOut = path.join(root, "summary-sym-out.md");
        const stdoutSymOutOnly: string[] = [];
        const code5 = await runAction({
          cwd: repo,
          env: makeEnv({
            GITHUB_EVENT_NAME: "pull_request",
            GITHUB_EVENT_PATH: eventPath,
            GITHUB_STEP_SUMMARY: sumSymOut,
            GITHUB_OUTPUT: linkSink,
          }),
          stdout: (c) => stdoutSymOutOnly.push(c),
        });
        assert.equal(code5, 2);
        assert.equal(readFileSync(realTarget, "utf8"), "");
        const sumSymOutText = readFileSync(sumSymOut, "utf8");
        assert.ok(sumSymOutText.includes("## lockdiff-guard: INCOMPLETE"));
        assert.ok(sumSymOutText.includes("ACTION\\_OUTPUT\\_WRITE\\_FAILED"));
        assert.equal(sumSymOutText.includes("## lockdiff-guard: PASSED"), false);
      }
    });
  });

  it("routes unexpected internal exceptions through emitSinks without leaking details (P2-3)", async () => {
    await withTempDir("lockdiff-act-crash-", async (root) => {
      const eventPath = writeEventFile(root, makeValidEventJson(VALID_SHA_BASE, VALID_SHA_HEAD));
      const summaryPath = path.join(root, "summary.md");
      const outputPath = path.join(root, "output.txt");
      const stdoutChunks: string[] = [];
      const stderrChunks: string[] = [];
      const sentinel = "SENTINEL_INTERNAL_CRASH";

      const code = await runAction({
        cwd: root,
        env: makeEnv({
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_STEP_SUMMARY: summaryPath,
          GITHUB_OUTPUT: outputPath,
        }),
        stdout: (c) => stdoutChunks.push(c),
        stderr: (c) => stderrChunks.push(c),
        commandRunner: async () => {
          throw new Error(sentinel);
        },
      });

      assert.equal(code, 2);
      const stdout = stdoutChunks.join("");
      const stderr = stderrChunks.join("");
      const summary = readFileSync(summaryPath, "utf8");
      const rawOutput = readFileSync(outputPath, "utf8");

      assert.ok(summary.includes("ACTION\\_INTERNAL\\_ERROR"));
      const parsedOut = parseGithubOutputHeredoc(rawOutput);
      assert.deepEqual(parsedOut.keys, EXPECTED_ACTION_OUTPUTS);
      assert.deepEqual(parsedOut.entries, {
        status: "incomplete",
        decision: "error",
        "blocking-count": "0",
        "warning-count": "0",
        "diagnostic-count": "1",
      });
      assert.ok(stdout.includes("ACTION_INTERNAL_ERROR"));
      assert.ok(
        stdout.endsWith(
          "lockdiff-guard: error (status=incomplete, blocking=0, warnings=0, diagnostics=1)\n",
        ),
      );

      for (const [sinkName, sinkText] of [
        ["stdout", stdout],
        ["stderr", stderr],
        ["GITHUB_STEP_SUMMARY", summary],
        ["GITHUB_OUTPUT", rawOutput],
      ] as const) {
        assert.ok(!sinkText.includes(sentinel), `Internal crash leaked into ${sinkName}`);
      }
      assert.equal(stderr, "");
    });
  });

  it("runs build/src/action.js as a real subprocess with expected exitCode and outputs", async () => {
    await withTempDir("lockdiff-act-subproc-", async (root) => {
      const repo = path.join(root, "repo");
      const { baseSha, headSha } = createRepoWithPrMerge(repo, {
        baseFiles: { "package-lock.json": makeCleanLock() },
        headFiles: { "package-lock.json": makeCleanLock() },
      });
      const eventPath = writeEventFile(root, makeValidEventJson(baseSha, headSha));
      const outputPath = path.join(root, "out.txt");
      const summaryPath = path.join(root, "summary.md");
      const actionEntry = path.resolve(process.cwd(), "build", "src", "action.js");

      const { stdout, stderr } = await execFileAsync(process.execPath, [actionEntry], {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_EVENT_PATH: eventPath,
          GITHUB_OUTPUT: outputPath,
          GITHUB_STEP_SUMMARY: summaryPath,
        },
        windowsHide: true,
        encoding: "utf8",
      });

      assert.equal(stderr, "");
      assert.equal(
        stdout,
        "lockdiff-guard: pass (status=complete, blocking=0, warnings=0, diagnostics=0)\n",
      );
      assert.deepEqual(parseGithubOutputHeredoc(readFileSync(outputPath, "utf8")).entries, {
        status: "complete",
        decision: "pass",
        "blocking-count": "0",
        "warning-count": "0",
        "diagnostic-count": "0",
      });
      assert.ok(readFileSync(summaryPath, "utf8").includes("## lockdiff-guard: PASSED"));
    });
  });
});
