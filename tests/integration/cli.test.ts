import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { promisify } from "node:util";
import {
  formatCliUsage,
  prescanJsonFormat,
  runCli,
} from "../../src/cli.js";
import type { GitCommandRunner } from "../../src/adapters/git.js";
import type { ScanReportJsonV1 } from "../../src/core/model.js";
import { DEFAULT_TOOL_VERSION } from "../../src/core/scan.js";

const execFileAsync = promisify(execFile);

const CLI_BIN_PATH = path.resolve(fileURLToPath(new URL("../../src/cli.js", import.meta.url)));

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

type TreeEntry = {
  readonly mode: "100644" | "100755" | "120000" | "160000" | "040000";
  readonly type: "blob" | "tree" | "commit";
  readonly oid: string;
  readonly name: string;
};

type CliExecResult = {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
};

function git(cwd: string, args: readonly string[], input?: string | Buffer): string {
  return execFileSync("git", [...args], {
    cwd,
    env: GIT_ENV,
    input,
    windowsHide: true,
    encoding: "utf8",
  }).trim();
}

function hashBlob(dir: string, content: string | Buffer): string {
  return git(dir, ["hash-object", "-w", "--stdin"], content);
}

function makeTree(dir: string, entries: readonly TreeEntry[]): string {
  const lines =
    entries.length === 0
      ? ""
      : entries.map((e) => `${e.mode} ${e.type} ${e.oid}\t${e.name}`).join("\n") + "\n";
  return git(dir, ["mktree"], lines);
}

function commitTree(
  dir: string,
  tree: string,
  parents: readonly string[],
  message: string,
): string {
  const args = ["commit-tree", tree, ...parents.flatMap((p) => ["-p", p]), "-m", message];
  return git(dir, args);
}

function withTempRepo(fn: (dir: string) => Promise<void> | void): Promise<void> {
  const dir = mkdtempSync(path.join(os.tmpdir(), "lockdiff-cli-int-"));
  return Promise.resolve()
    .then(() => {
      git(dir, ["init", "--initial-branch=main"]);
      return fn(dir);
    })
    .finally(() => {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    });
}

async function execCli(args: readonly string[], cwd: string): Promise<CliExecResult> {
  try {
    const res = await execFileAsync(process.execPath, [CLI_BIN_PATH, ...args], {
      cwd,
      env: process.env,
      windowsHide: true,
      encoding: "utf8",
    });
    return { exitCode: 0, stdout: res.stdout, stderr: res.stderr };
  } catch (err) {
    const e = err as { code?: unknown; stdout?: unknown; stderr?: unknown };
    return {
      exitCode: typeof e.code === "number" ? e.code : -1,
      stdout: typeof e.stdout === "string" ? e.stdout : "",
      stderr: typeof e.stderr === "string" ? e.stderr : "",
    };
  }
}

async function runCliCapture(
  argv: readonly string[],
  options?: {
    readonly cwd?: string;
    readonly env?: NodeJS.ProcessEnv;
    readonly commandRunner?: GitCommandRunner;
    readonly timeoutMs?: number;
  },
): Promise<{ readonly exitCode: 0 | 1 | 2; readonly stdout: string; readonly stderr: string }> {
  let stdout = "";
  let stderr = "";
  const exitCode = await runCli(argv, {
    cwd: options?.cwd,
    env: options?.env,
    commandRunner: options?.commandRunner,
    timeoutMs: options?.timeoutMs,
    stdout: (chunk) => {
      stdout += chunk;
    },
    stderr: (chunk) => {
      stderr += chunk;
    },
  });
  return { exitCode, stdout, stderr };
}

function makeNpmLock(packages: Record<string, unknown>): string {
  return JSON.stringify(
    {
      name: "fixture-app",
      version: "1.0.0",
      lockfileVersion: 3,
      requires: true,
      packages: {
        "": { name: "fixture-app", version: "1.0.0" },
        ...packages,
      },
    },
    null,
    2,
  ) + "\n";
}

function commitFiles(
  dir: string,
  files: Record<string, string | Buffer>,
  message: string,
  parents: readonly string[] = [],
): string {
  const entries: TreeEntry[] = Object.entries(files).map(([name, content]) => ({
    mode: "100644",
    type: "blob",
    oid: hashBlob(dir, content),
    name,
  }));
  const tree = makeTree(dir, entries);
  return commitTree(dir, tree, parents, message);
}

function parseJsonV1(text: string): ScanReportJsonV1 {
  const parsed = JSON.parse(text) as ScanReportJsonV1;
  assert.equal(parsed.schemaVersion, "1.0");
  assert.equal(parsed.mode, "offline");
  assert.equal(parsed.toolVersion, DEFAULT_TOOL_VERSION);
  return parsed;
}

describe("cli usage and metadata flags", () => {
  it("prints clean LF-only usage under 80 columns without emoji or middle-dot", async () => {
    const usage = formatCliUsage();
    assert.ok(usage.endsWith("\n"));
    assert.ok(!usage.includes("\r"));
    assert.ok(!usage.includes("\u00b7"));
    assert.ok(!/\p{Extended_Pictographic}/u.test(usage));
    const lines = usage.split("\n");
    for (const line of lines) {
      assert.ok(line.length <= 79, `Usage line exceeds 79 chars (${line.length}): ${line}`);
    }

    const res = await runCliCapture(["--help"]);
    assert.equal(res.exitCode, 0);
    assert.equal(res.stdout, usage);
    assert.equal(res.stderr, "");
  });

  it("prints tool version on --version", async () => {
    const res = await runCliCapture(["--version"]);
    assert.equal(res.exitCode, 0);
    assert.equal(res.stdout, `${DEFAULT_TOOL_VERSION}\n`);
    assert.equal(res.stderr, "");
  });

  it("supports --help and --version via subprocess execution", async () => {
    const helpRes = await execCli(["--help"], process.cwd());
    assert.equal(helpRes.exitCode, 0);
    assert.ok(helpRes.stdout.includes("lockdiff-guard"));
    assert.equal(helpRes.stderr, "");

    const verRes = await execCli(["--version"], process.cwd());
    assert.equal(verRes.exitCode, 0);
    assert.equal(verRes.stdout, `${DEFAULT_TOOL_VERSION}\n`);
    assert.equal(verRes.stderr, "");
  });
});

describe("prescanJsonFormat", () => {
  it("returns true only for a single valid json format flag before --", () => {
    assert.equal(prescanJsonFormat(["--format", "json"]), true);
    assert.equal(prescanJsonFormat(["--format=json"]), true);
    assert.equal(prescanJsonFormat(["--unknown-flag", "--format=json"]), true);
    assert.equal(prescanJsonFormat(["--base", "main", "--format", "json"]), true);

    assert.equal(prescanJsonFormat([]), false);
    assert.equal(prescanJsonFormat(["--format", "text"]), false);
    assert.equal(prescanJsonFormat(["--format", "markdown"]), false);
    assert.equal(prescanJsonFormat(["--format", "xml"]), false);
    assert.equal(prescanJsonFormat(["--format"]), false);
    assert.equal(prescanJsonFormat(["--format=json", "--format=json"]), false);
    assert.equal(prescanJsonFormat(["--format=json", "--format=text"]), false);
    assert.equal(prescanJsonFormat(["--format=json", "--format=xml"]), false);
    assert.equal(prescanJsonFormat(["--ignore-path", "--format=json"]), false);
    assert.equal(prescanJsonFormat(["--base", "--format=json"]), false);
    assert.equal(prescanJsonFormat(["--base", "--", "--format=json"]), false);
    assert.equal(prescanJsonFormat(["--head", "--", "--format", "json"]), false);
    assert.equal(prescanJsonFormat(["--", "--format=json"]), false);
  });
});

describe("cli fail-closed validation and secret safety", () => {
  it("emits JSON v1 CLI_INVALID_ARGS on unknown flag with --format json without leaking sentinel", async () => {
    const sentinel = "SENTINEL_FLAG_VALUE_98123";
    const cases: readonly (readonly string[])[] = [
      ["--format", "json", "--unknown-flag", sentinel],
      [`--unknown-flag=${sentinel}`, "--format=json"],
      ["--format", "json", "--help"],
      ["--format=json", "--version"],
    ];

    for (const argv of cases) {
      const res = await runCliCapture(argv);
      assert.equal(res.exitCode, 2, `argv=${argv.join(" ")}`);
      assert.equal(res.stderr, "", `argv=${argv.join(" ")}`);
      assert.ok(!res.stdout.includes(sentinel), `stdout leaked sentinel for ${argv.join(" ")}`);
      const report = parseJsonV1(res.stdout);
      assert.equal(report.status, "incomplete");
      assert.equal(report.decision, "error");
      assert.equal(report.baseCommit, null);
      assert.equal(report.headCommit, null);
      assert.equal(report.failOn, "high");
      assert.equal(report.summary.diagnosticErrorCount, 1);
      assert.equal(report.diagnostics[0]?.code, "CLI_INVALID_ARGS");
    }
  });

  it("writes static stderr error on invalid --format or spoofed --ignore-path --format=json", async () => {
    const invalidFmt = await runCliCapture(["--format", "xml", "--base", "main"]);
    assert.equal(invalidFmt.exitCode, 2);
    assert.equal(invalidFmt.stdout, "");
    assert.equal(
      invalidFmt.stderr,
      "Error: Invalid --format value. Expected text, markdown, or json.\n",
    );

    const spoofed = await runCliCapture(["--ignore-path", "--format=json", "--unknown-flag"]);
    assert.equal(spoofed.exitCode, 2);
    assert.equal(spoofed.stdout, "");
    assert.equal(spoofed.stderr, "Error: Invalid CLI arguments. Run with --help for usage.\n");

    const baseSepSpoof = await runCliCapture(["--base", "--", "--format=json"]);
    assert.equal(baseSepSpoof.exitCode, 2);
    assert.equal(baseSepSpoof.stdout, "");
    assert.equal(baseSepSpoof.stderr, "Error: Invalid CLI arguments. Run with --help for usage.\n");

    const headSepSpoof = await runCliCapture(["--head", "--", "--format", "json"]);
    assert.equal(headSepSpoof.exitCode, 2);
    assert.equal(headSepSpoof.stdout, "");
    assert.equal(headSepSpoof.stderr, "Error: Invalid CLI arguments. Run with --help for usage.\n");
  });

  it("rejects duplicate single-value flags and combined help/version flags", async () => {
    const badArgvs: readonly (readonly string[])[] = [
      ["--base", "main", "--base", "dev"],
      ["--base", "main", "--head", "HEAD", "--head", "main"],
      ["--base", "main", "--format", "json", "--format", "json"],
      ["--base", "main", "--format", "json", "--format", "text"],
      ["--base", "main", "--fail-on", "high", "--fail-on", "medium"],
      ["--base", "main", "--no-merge-base", "--no-merge-base"],
      ["--help", "--base", "main"],
      ["--help", "--version"],
      ["--help", "--help"],
      ["--version", "--base", "main"],
      ["--version", "--version"],
      [],
      ["--base", "main", "stray-positional"],
    ];

    for (const argv of badArgvs) {
      const res = await runCliCapture(argv);
      assert.equal(res.exitCode, 2, `Expected exit 2 for ${argv.join(" ")}`);
      assert.equal(res.stdout, "", `Expected empty stdout for ${argv.join(" ")}`);
      assert.ok(res.stderr.startsWith("Error: "), `Expected stderr error for ${argv.join(" ")}`);
    }
  });

  it("rejects invalid semantic values without echoing sentinels in json or text mode", async () => {
    const cases: readonly { readonly argv: readonly string[]; readonly expectedCode: string; readonly sentinel: string }[] = [
      {
        argv: ["--base", "main", "--allow-host", "*.evil-SENTINEL.com"],
        expectedCode: "CONFIG_INVALID_ALLOW_HOST",
        sentinel: "evil-SENTINEL",
      },
      {
        argv: ["--base", "main", "--allow-host", "https://user:SENTINEL_CRED@evil.example"],
        expectedCode: "CONFIG_INVALID_ALLOW_HOST",
        sentinel: "SENTINEL_CRED",
      },
      {
        argv: ["--base", "main", "--ignore-rule", "SENTINEL_RULE"],
        expectedCode: "CONFIG_INVALID_IGNORE_RULE",
        sentinel: "SENTINEL_RULE",
      },
      {
        argv: ["--base", "main", "--ignore-path", "../SENTINEL_PATH"],
        expectedCode: "CONFIG_INVALID_IGNORE_PATH",
        sentinel: "SENTINEL_PATH",
      },
      {
        argv: ["--base", "main", "--ignore-path", "dir\\SENTINEL_WIN"],
        expectedCode: "CONFIG_INVALID_IGNORE_PATH",
        sentinel: "SENTINEL_WIN",
      },
      {
        argv: ["--base", "main", "--ignore-path", "/abs/SENTINEL_ABS"],
        expectedCode: "CONFIG_INVALID_IGNORE_PATH",
        sentinel: "SENTINEL_ABS",
      },
      {
        argv: ["--base", "main", "--ignore-path", "C:/SENTINEL_DRIVE"],
        expectedCode: "CONFIG_INVALID_IGNORE_PATH",
        sentinel: "SENTINEL_DRIVE",
      },
      {
        argv: ["--base", "main", "--fail-on", "SENTINEL_LEVEL"],
        expectedCode: "CONFIG_INVALID_FAIL_ON",
        sentinel: "SENTINEL_LEVEL",
      },
      {
        argv: ["--base=-SENTINEL_REF"],
        expectedCode: "GIT_INVALID_REF",
        sentinel: "SENTINEL_REF",
      },
      {
        argv: ["--base", "main", "--head=-SENTINEL_HEAD"],
        expectedCode: "GIT_INVALID_REF",
        sentinel: "SENTINEL_HEAD",
      },
    ];

    for (const c of cases) {
      const jsonRes = await runCliCapture([...c.argv, "--format", "json"]);
      assert.equal(jsonRes.exitCode, 2, c.expectedCode);
      assert.equal(jsonRes.stderr, "", c.expectedCode);
      assert.ok(!jsonRes.stdout.includes(c.sentinel), `json leaked ${c.sentinel}`);
      const report = parseJsonV1(jsonRes.stdout);
      assert.equal(report.status, "incomplete");
      assert.equal(report.decision, "error");
      assert.ok(
        report.diagnostics.some((d) => d.code === c.expectedCode),
        `Expected ${c.expectedCode}, got ${JSON.stringify(report.diagnostics)}`,
      );

      const textRes = await runCliCapture([...c.argv, "--format", "text"]);
      assert.equal(textRes.exitCode, 2, c.expectedCode);
      assert.equal(textRes.stdout, "", c.expectedCode);
      assert.ok(!textRes.stderr.includes(c.sentinel), `text leaked ${c.sentinel}`);
      assert.ok(textRes.stderr.startsWith("Error: "));
    }
  });

  it("handles unexpected thrown errors fail-closed without leaking message or stack", async () => {
    const sentinel = "SENTINEL_INTERNAL_BOOM_777";
    const throwingRunner: GitCommandRunner = async () => {
      throw new Error(`boom ${sentinel}`);
    };

    const jsonRes = await runCliCapture(["--base", "main", "--format", "json"], {
      cwd: process.cwd(),
      commandRunner: throwingRunner,
    });
    assert.equal(jsonRes.exitCode, 2);
    assert.equal(jsonRes.stderr, "");
    assert.ok(!jsonRes.stdout.includes(sentinel));
    assert.ok(!jsonRes.stdout.includes("at "));
    const report = parseJsonV1(jsonRes.stdout);
    assert.equal(report.status, "incomplete");
    assert.equal(report.decision, "error");
    assert.equal(report.diagnostics[0]?.code, "CLI_INTERNAL_ERROR");

    const textRes = await runCliCapture(["--base", "main", "--format", "text"], {
      cwd: process.cwd(),
      commandRunner: throwingRunner,
    });
    assert.equal(textRes.exitCode, 2);
    assert.equal(textRes.stdout, "");
    assert.ok(!textRes.stderr.includes(sentinel));
    assert.ok(!textRes.stderr.includes("at "));
    assert.equal(
      textRes.stderr,
      "Error: Unexpected internal error during CLI execution.\n",
    );
  });

  it("defers process.cwd() resolution until after parsing and guards failures", async () => {
    const sentinel = "SENTINEL_CWD_ERR";
    const originalCwd = process.cwd;
    process.cwd = () => {
      throw new Error(sentinel);
    };
    try {
      const invalidRes = await runCliCapture(["--format=json", "--unknown-flag"]);
      assert.equal(invalidRes.exitCode, 2);
      assert.equal(invalidRes.stderr, "");
      assert.ok(!invalidRes.stdout.includes(sentinel));
      const invalidReport = parseJsonV1(invalidRes.stdout);
      assert.equal(invalidReport.status, "incomplete");
      assert.equal(invalidReport.decision, "error");
      assert.equal(invalidReport.diagnostics[0]?.code, "CLI_INVALID_ARGS");

      const verRes = await runCliCapture(["--version"]);
      assert.equal(verRes.exitCode, 0);
      assert.equal(verRes.stdout, "0.1.1\n");
      assert.equal(verRes.stderr, "");

      const internalRes = await runCliCapture(["--base", "main", "--format", "json"]);
      assert.equal(internalRes.exitCode, 2);
      assert.equal(internalRes.stderr, "");
      assert.ok(!internalRes.stdout.includes(sentinel));
      const internalReport = parseJsonV1(internalRes.stdout);
      assert.equal(internalReport.status, "incomplete");
      assert.equal(internalReport.decision, "error");
      assert.equal(internalReport.diagnostics[0]?.code, "CLI_INTERNAL_ERROR");
    } finally {
      process.cwd = originalCwd;
    }
  });
});

describe("cli subprocess integration against real git repositories", () => {
  it("exits 0 on clean diff in text, markdown, and json formats", async () => {
    await withTempRepo(async (dir) => {
      const baseLock = makeNpmLock({
        "node_modules/pkg-a": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/pkg-a/-/pkg-a-1.0.0.tgz",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        },
      });
      const headLock = makeNpmLock({
        "node_modules/pkg-a": {
          version: "1.0.1",
          resolved: "https://registry.npmjs.org/pkg-a/-/pkg-a-1.0.1.tgz",
          integrity: "sha512-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB==",
        },
      });

      const baseSha = commitFiles(dir, { "package-lock.json": baseLock }, "base");
      const headSha = commitFiles(dir, { "package-lock.json": headLock }, "head", [baseSha]);
      git(dir, ["update-ref", "refs/heads/main", baseSha]);
      git(dir, ["update-ref", "refs/heads/feature", headSha]);
      git(dir, ["checkout", "--quiet", "feature"]);

      const textRes = await execCli(["--base", "main", "--format", "text"], dir);
      assert.equal(textRes.exitCode, 0);
      assert.equal(textRes.stderr, "");
      assert.ok(textRes.stdout.includes("lockdiff-guard: PASSED"));

      const mdRes = await execCli(["--base", "main", "--format", "markdown"], dir);
      assert.equal(mdRes.exitCode, 0);
      assert.equal(mdRes.stderr, "");
      assert.ok(mdRes.stdout.includes("## lockdiff-guard: PASSED"));

      const jsonRes = await execCli(["--base", "main", "--format", "json"], dir);
      assert.equal(jsonRes.exitCode, 0);
      assert.equal(jsonRes.stderr, "");
      const report = parseJsonV1(jsonRes.stdout);
      assert.equal(report.status, "complete");
      assert.equal(report.decision, "pass");
      assert.equal(report.baseCommit, baseSha);
      assert.equal(report.headCommit, headSha);
      assert.equal(report.summary.blockingCount, 0);
    });
  });

  it("exits 1 on blocking LD001/LD010 and respects --fail-on, suppressions, --head, and --no-merge-base", async () => {
    await withTempRepo(async (dir) => {
      const baseLock = makeNpmLock({
        "node_modules/pkg-a": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/pkg-a/-/pkg-a-1.0.0.tgz",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        },
        "node_modules/pkg-host": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/pkg-host/-/pkg-host-1.0.0.tgz",
          integrity: "sha512-CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC==",
        },
      });
      const headLock = makeNpmLock({
        "node_modules/pkg-a": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/pkg-a/-/pkg-a-1.0.0.tgz",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
          hasInstallScript: true,
        },
        "node_modules/pkg-host": {
          version: "1.0.0",
          resolved: "https://packages.internal.example/pkg-host/-/pkg-host-1.0.0.tgz",
          integrity: "sha512-CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC==",
        },
      });

      const baseSha = commitFiles(dir, { "package-lock.json": baseLock }, "base");
      const headSha = commitFiles(dir, { "package-lock.json": headLock }, "head", [baseSha]);
      git(dir, ["update-ref", "refs/heads/main", baseSha]);
      git(dir, ["update-ref", "refs/heads/feature", headSha]);

      const textBlock = await execCli(
        ["--base", "main", "--head", "feature", "--format", "text"],
        dir,
      );
      assert.equal(textBlock.exitCode, 1);
      assert.ok(textBlock.stdout.includes("lockdiff-guard: BLOCKED"));
      assert.ok(textBlock.stdout.includes("LD001"));
      assert.ok(textBlock.stdout.includes("LD010"));

      const mdBlock = await execCli(
        ["--base", "main", "--head", "feature", "--format", "markdown"],
        dir,
      );
      assert.equal(mdBlock.exitCode, 1);
      assert.ok(mdBlock.stdout.includes("## lockdiff-guard: BLOCKED"));

      const jsonBlock = await execCli(
        ["--base", "main", "--head", "feature", "--format", "json"],
        dir,
      );
      assert.equal(jsonBlock.exitCode, 1);
      const report = parseJsonV1(jsonBlock.stdout);
      assert.equal(report.decision, "block");
      assert.equal(report.summary.blockingCount, 2);

      // Threshold transitions: LD001 and LD010 are high
      const critPass = await execCli(
        ["--base", "main", "--head", "feature", "--fail-on", "critical", "--format", "json"],
        dir,
      );
      assert.equal(critPass.exitCode, 0);
      assert.equal(parseJsonV1(critPass.stdout).summary.warningCount, 2);

      const medBlock = await execCli(
        ["--base", "main", "--head", "feature", "--fail-on", "medium", "--format", "json"],
        dir,
      );
      assert.equal(medBlock.exitCode, 1);

      const nonePass = await execCli(
        ["--base", "main", "--head", "feature", "--fail-on", "none", "--format", "json"],
        dir,
      );
      assert.equal(nonePass.exitCode, 0);
      assert.equal(parseJsonV1(nonePass.stdout).summary.blockingCount, 0);

      // Suppressions: allow-host for LD010 + ignore-rule for LD001
      const suppressed = await execCli(
        [
          "--base",
          "main",
          "--head",
          "feature",
          "--allow-host",
          "packages.internal.example",
          "--ignore-rule",
          "LD001",
          "--no-merge-base",
          "--format",
          "json",
        ],
        dir,
      );
      assert.equal(suppressed.exitCode, 0);
      const supReport = parseJsonV1(suppressed.stdout);
      assert.equal(supReport.decision, "pass");
      assert.equal(supReport.suppressions.suppressedFindingCount, 2);
      assert.deepEqual(supReport.suppressions.allowHosts, ["packages.internal.example:443"]);
      assert.deepEqual(supReport.suppressions.ignoreRules, ["LD001"]);

      // Ignore path suppresses target file cleanly
      const ignoredPath = await execCli(
        [
          "--base",
          "main",
          "--head",
          "feature",
          "--ignore-path",
          "package-lock.json",
          "--format",
          "json",
        ],
        dir,
      );
      assert.equal(ignoredPath.exitCode, 0);
      const igReport = parseJsonV1(ignoredPath.stdout);
      assert.equal(igReport.decision, "pass");
      assert.equal(igReport.suppressions.ignoredFileCount, 1);
    });
  });

  it("exits 2 on malformed lockfile, ambiguous path casing (T-GIT-02), and incomplete+blocking", async () => {
    await withTempRepo(async (dir) => {
      const baseLock = makeNpmLock({
        "node_modules/pkg-a": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/pkg-a/-/pkg-a-1.0.0.tgz",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        },
      });
      const blockingHeadLock = makeNpmLock({
        "node_modules/pkg-a": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/pkg-a/-/pkg-a-1.0.0.tgz",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
          hasInstallScript: true,
        },
      });

      const baseSha = commitFiles(dir, { "package-lock.json": baseLock }, "base");
      const malformedSha = commitFiles(
        dir,
        { "package-lock.json": "{not valid json" },
        "malformed",
        [baseSha],
      );
      const badCaseSha = commitFiles(
        dir,
        {
          "package-lock.json": baseLock,
          "PACKAGE-LOCK.JSON": baseLock,
        },
        "bad-case",
        [baseSha],
      );
      const subDirTree = makeTree(dir, [
        {
          mode: "100644",
          type: "blob",
          oid: hashBlob(dir, "{bad"),
          name: "package-lock.json",
        },
      ]);
      const comboTree = makeTree(dir, [
        {
          mode: "100644",
          type: "blob",
          oid: hashBlob(dir, blockingHeadLock),
          name: "package-lock.json",
        },
        {
          mode: "040000",
          type: "tree",
          oid: subDirTree,
          name: "sub",
        },
      ]);
      const comboSha = commitTree(dir, comboTree, [baseSha], "incomplete-and-blocking");

      const malRes = await execCli(
        ["--base", baseSha, "--head", malformedSha, "--format", "json"],
        dir,
      );
      assert.equal(malRes.exitCode, 2);
      const malReport = parseJsonV1(malRes.stdout);
      assert.equal(malReport.status, "incomplete");
      assert.equal(malReport.decision, "error");
      assert.ok(malReport.summary.diagnosticErrorCount >= 1);

      const caseRes = await execCli(
        ["--base", baseSha, "--head", badCaseSha, "--format", "json"],
        dir,
      );
      assert.equal(caseRes.exitCode, 2);
      const caseReport = parseJsonV1(caseRes.stdout);
      assert.ok(
        caseReport.diagnostics.some((d) => d.code === "GIT_AMBIGUOUS_PATH_CASING"),
        `Expected GIT_AMBIGUOUS_PATH_CASING, got ${JSON.stringify(caseReport.diagnostics)}`,
      );

      const comboRes = await execCli(
        ["--base", baseSha, "--head", comboSha, "--format", "json"],
        dir,
      );
      assert.equal(comboRes.exitCode, 2);
      const comboReport = parseJsonV1(comboRes.stdout);
      assert.equal(comboReport.status, "incomplete");
      assert.equal(comboReport.decision, "error");
      assert.ok(comboReport.summary.diagnosticErrorCount >= 1);
      assert.ok(comboReport.summary.blockingCount >= 1);
    });
  });

  it("exits 2 on invalid UTF-8 and NUL-bearing lockfile blobs (T-GIT-02)", async () => {
    await withTempRepo(async (dir) => {
      const baseLock = makeNpmLock({
        "node_modules/pkg-a": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/pkg-a/-/pkg-a-1.0.0.tgz",
          integrity: "sha512-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==",
        },
      });
      const baseSha = commitFiles(dir, { "package-lock.json": baseLock }, "base");
      const invalidUtf8Sha = commitFiles(
        dir,
        { "package-lock.json": Buffer.from([0x7b, 0xff, 0xfe, 0x7d]) },
        "invalid-utf8",
        [baseSha],
      );
      const nulBlobSha = commitFiles(
        dir,
        { "package-lock.json": Buffer.from('{"lockfileVersion":3,\x00"packages":{}}') },
        "nul-blob",
        [baseSha],
      );

      const utf8Res = await execCli(
        ["--base", baseSha, "--head", invalidUtf8Sha, "--format", "json"],
        dir,
      );
      assert.equal(utf8Res.exitCode, 2);
      assert.equal(utf8Res.stderr, "");
      const utf8Report = parseJsonV1(utf8Res.stdout);
      assert.equal(utf8Report.status, "incomplete");
      assert.equal(utf8Report.decision, "error");
      assert.ok(
        utf8Report.diagnostics.some((d) => d.code === "BLOB_INVALID_UTF8"),
        `Expected BLOB_INVALID_UTF8, got ${JSON.stringify(utf8Report.diagnostics)}`,
      );

      const nulRes = await execCli(
        ["--base", baseSha, "--head", nulBlobSha, "--format", "json"],
        dir,
      );
      assert.equal(nulRes.exitCode, 2);
      assert.equal(nulRes.stderr, "");
      const nulReport = parseJsonV1(nulRes.stdout);
      assert.equal(nulReport.status, "incomplete");
      assert.equal(nulReport.decision, "error");
      assert.ok(
        nulReport.diagnostics.some((d) => d.code === "BLOB_CONTAINS_NUL"),
        `Expected BLOB_CONTAINS_NUL, got ${JSON.stringify(nulReport.diagnostics)}`,
      );
    });
  });

  it("never leaks .npmrc secrets across text, markdown, and json (E2E T-NPMRC-01)", async () => {
    await withTempRepo(async (dir) => {
      const sentinels = [
        "NPM_AUTH_TOKEN_SENTINEL_111",
        "USERINFO_USER_SENTINEL_222",
        "USERINFO_PASS_SENTINEL_333",
        "QUERY_TOKEN_SENTINEL_444",
        "OPAQUE_QUERY_SENTINEL_555",
        "MALFORMED_LINE_SENTINEL_666",
      ];

      const baseNpmrc = "ignore-scripts=true\n";
      const headNpmrc = [
        "ignore-scripts=false",
        `//registry.npmjs.org/:_authToken=${sentinels[0]}`,
        `registry=https://${sentinels[1]}:${sentinels[2]}@private.example/npm/?token=${sentinels[3]}`,
        `@acme:registry=https://acme.example/npm/?${sentinels[4]}`,
        `malformed ${sentinels[5]} line without equals`,
      ].join("\n") + "\n";

      const baseSha = commitFiles(dir, { ".npmrc": baseNpmrc }, "base");
      const headSha = commitFiles(dir, { ".npmrc": headNpmrc }, "head", [baseSha]);
      // Also write working tree copy to ensure nothing reads/echoes it
      writeFileSync(path.join(dir, ".npmrc"), headNpmrc, "utf8");

      for (const fmt of ["text", "markdown", "json"] as const) {
        const res = await execCli(
          ["--base", baseSha, "--head", headSha, "--format", fmt],
          dir,
        );
        assert.equal(res.exitCode, 2, `format=${fmt} should be incomplete due to malformed .npmrc`);
        for (const s of sentinels) {
          assert.ok(!res.stdout.includes(s), `${fmt} stdout leaked ${s}`);
          assert.ok(!res.stderr.includes(s), `${fmt} stderr leaked ${s}`);
        }
      }
    });
  });
});
