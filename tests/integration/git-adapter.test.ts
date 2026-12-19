import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";
import {
  buildSafeGitEnv,
  discoverAndReadTargets,
  ensureSupportedGitVersion,
  isActionHexSha40,
  isHexCommitSha,
  isNonZeroHexCommitSha,
  isSupportedGitVersion,
  parseGitVersion,
  resolveActionRefs,
  resolveCliRefs,
  runGitCommand,
  validateGitRef,
  type GitCommandRunner,
} from "../../src/adapters/git.js";
import { MAX_GIT_TIMEOUT_MS } from "../../src/core/limits.js";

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

function git(cwd: string, args: readonly string[], input?: string | Buffer): string {
  return execFileSync("git", [...args], {
    cwd,
    env: GIT_ENV,
    input,
    windowsHide: true,
    encoding: "utf8",
  }).trim();
}

function withTempRepo(fn: (dir: string) => Promise<void> | void): Promise<void> {
  const dir = mkdtempSync(path.join(os.tmpdir(), "lockdiff-git-int-"));
  return Promise.resolve()
    .then(() => {
      git(dir, ["init", "--initial-branch=main"]);
      return fn(dir);
    })
    .finally(() => {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    });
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
  treeOid: string,
  parents: readonly string[],
  message: string,
): string {
  const args = ["commit-tree", treeOid];
  for (const parent of parents) {
    args.push("-p", parent);
  }
  args.push("-m", message);
  return git(dir, args);
}

function buildNestedTree(
  dir: string,
  files: ReadonlyArray<{
    readonly path: string;
    readonly content: string | Buffer;
    readonly mode?: "100644" | "100755";
  }>,
): string {
  type Node = {
    dirs: Map<string, Node>;
    blobs: TreeEntry[];
  };
  const root: Node = { dirs: new Map(), blobs: [] };

  for (const file of files) {
    const parts = file.path.split("/");
    let cur = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const seg = parts[i]!;
      let next = cur.dirs.get(seg);
      if (next === undefined) {
        next = { dirs: new Map(), blobs: [] };
        cur.dirs.set(seg, next);
      }
      cur = next;
    }
    cur.blobs.push({
      mode: file.mode ?? "100644",
      type: "blob",
      oid: hashBlob(dir, file.content),
      name: parts[parts.length - 1]!,
    });
  }

  function flush(node: Node): string {
    const entries: TreeEntry[] = [...node.blobs];
    for (const [name, child] of node.dirs.entries()) {
      entries.push({ mode: "040000", type: "tree", oid: flush(child), name });
    }
    if (entries.length === 0) {
      return git(dir, ["mktree"], "");
    }
    return makeTree(dir, entries);
  }

  return flush(root);
}

describe("buildSafeGitEnv", () => {
  it("keeps only allowlisted cross-OS variables and enforces hard git constants", () => {
    const env = buildSafeGitEnv({
      Path: "C:\\Windows\\System32;C:\\Git\\cmd",
      HOME: "/home/tester",
      USERPROFILE: "C:\\Users\\tester",
      SystemRoot: "C:\\Windows",
      ComSpec: "C:\\Windows\\System32\\cmd.exe",
      PATHEXT: ".COM;.EXE;.BAT",
      Temp: "C:\\Temp",
      TMP: undefined,
      LC_ALL: "en_US.UTF-8",
      GIT_CONFIG_NOSYSTEM: "0",
      GIT_TERMINAL_PROMPT: "1",
      GITHUB_TOKEN: "ghp_secret",
      NPM_TOKEN: "npm_secret",
      GIT_EXTERNAL_DIFF: "/tmp/evil",
      GIT_CONFIG_PARAMETERS: "'core.hooksPath=/tmp/evil'",
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_GLOBAL: "/tmp/evil-gitconfig",
      GIT_DIR: "/tmp/evil-gitdir",
      GIT_WORK_TREE: "/tmp/evil-worktree",
    });

    assert.equal(env["PATH"], "C:\\Windows\\System32;C:\\Git\\cmd");
    assert.equal(env["HOME"], "/home/tester");
    assert.equal(env["USERPROFILE"], "C:\\Users\\tester");
    assert.equal(env["SystemRoot"], "C:\\Windows");
    assert.equal(env["COMSPEC"], "C:\\Windows\\System32\\cmd.exe");
    assert.equal(env["PATHEXT"], ".COM;.EXE;.BAT");
    assert.equal(env["TEMP"], "C:\\Temp");
    assert.equal("TMP" in env, false);
    assert.equal("Path" in env, false);
    assert.equal("ComSpec" in env, false);
    assert.equal("Temp" in env, false);

    assert.equal(env["LC_ALL"], "C");
    assert.equal(env["GIT_CONFIG_NOSYSTEM"], "1");
    assert.equal(env["GIT_TERMINAL_PROMPT"], "0");

    for (const forbidden of [
      "GITHUB_TOKEN",
      "NPM_TOKEN",
      "GIT_EXTERNAL_DIFF",
      "GIT_CONFIG_PARAMETERS",
      "GIT_CONFIG_COUNT",
      "GIT_CONFIG_GLOBAL",
      "GIT_DIR",
      "GIT_WORK_TREE",
    ]) {
      assert.equal(forbidden in env, false, `${forbidden} must be stripped`);
    }
  });

  it("prefers exact canonical key casing over differently cased duplicates", () => {
    const env = buildSafeGitEnv({
      path: "/wrong",
      PATH: "/right",
      temp: "/wrong-tmp",
      TEMP: "/right-tmp",
    });
    assert.equal(env["PATH"], "/right");
    assert.equal(env["TEMP"], "/right-tmp");
  });
});

describe("ref validation helpers", () => {
  it("validates git refs and hex commit SHAs strictly", () => {
    assert.equal(validateGitRef("main"), true);
    assert.equal(validateGitRef("origin/main"), true);
    assert.equal(validateGitRef("HEAD"), true);
    assert.equal(validateGitRef("a".repeat(40)), true);
    // [P3-01] Pin current revspec operator policy
    assert.equal(validateGitRef("HEAD^"), true);
    assert.equal(validateGitRef("HEAD~2"), true);
    assert.equal(validateGitRef("HEAD@{1}"), true);

    assert.equal(validateGitRef(""), false);
    assert.equal(validateGitRef("-flag"), false);
    assert.equal(validateGitRef("--upload-pack=evil"), false);
    assert.equal(validateGitRef(" main"), false);
    assert.equal(validateGitRef("main "), false);
    assert.equal(validateGitRef("a..b"), false);
    assert.equal(validateGitRef("a:b"), false);
    assert.equal(validateGitRef("a\\b"), false);
    assert.equal(validateGitRef("a\nb"), false);
    assert.equal(validateGitRef("a\x00b"), false);
    assert.equal(validateGitRef("a b"), false);
    assert.equal(validateGitRef("a".repeat(4097)), false);

    assert.equal(isHexCommitSha("a".repeat(40)), true);
    assert.equal(isHexCommitSha("0123456789abcdef".repeat(4)), true);
    assert.equal(isHexCommitSha("A".repeat(40)), false);
    assert.equal(isHexCommitSha("a".repeat(39)), false);

    assert.equal(isNonZeroHexCommitSha("a".repeat(40)), true);
    assert.equal(isNonZeroHexCommitSha("0123456789abcdef".repeat(4)), true);
    assert.equal(isNonZeroHexCommitSha("0".repeat(40)), false);
    assert.equal(isNonZeroHexCommitSha("0".repeat(64)), false);
    assert.equal(isNonZeroHexCommitSha("A".repeat(40)), false);

    assert.equal(isActionHexSha40("a".repeat(40)), true);
    assert.equal(isActionHexSha40("0".repeat(40)), false);
    assert.equal(isActionHexSha40("a".repeat(64)), false);
    assert.equal(isActionHexSha40("A".repeat(40)), false);
  });

  it("parses and enforces minimum Git version 2.45.0 (NEW-05)", () => {
    assert.deepEqual(parseGitVersion("git version 2.47.0.windows.2"), {
      major: 2,
      minor: 47,
      patch: 0,
    });
    assert.equal(isSupportedGitVersion("git version 2.44.0"), false);
    assert.equal(isSupportedGitVersion("git version 2.44.0 (Apple Git-146)"), false);
    assert.equal(isSupportedGitVersion("git version 2.45.0"), true);
    assert.equal(isSupportedGitVersion("git version 2.47.0.windows.2"), true);
    assert.equal(isSupportedGitVersion("git version 3.0.0"), true);
    assert.equal(isSupportedGitVersion("not git"), false);
  });

  it("preserves execution and buffer failure codes in ensureSupportedGitVersion without poisoning cache", async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "lockdiff-ver-probe-"));
    try {
      const fakeExe = path.join(dir, "git-fake");
      writeFileSync(fakeExe, "stub", "utf8");

      for (const errCode of [
        "GIT_COMMAND_FAILED",
        "GIT_OUTPUT_TOO_LARGE",
        "GIT_TIMEOUT",
      ] as const) {
        const res = await ensureSupportedGitVersion(fakeExe, dir, 1000, undefined, async () => ({
          ok: false,
          code: errCode,
          message: `simulated ${errCode}`,
        }));
        assert.ok(res !== null && !res.ok);
        assert.equal(res.code, errCode);
      }

      // Transient failures must not have poisoned cache: valid 2.45.0 probe now succeeds.
      const okRes = await ensureSupportedGitVersion(fakeExe, dir, 1000, undefined, async () => ({
        ok: true,
        stdout: Buffer.from("git version 2.45.0\n", "utf8"),
      }));
      assert.equal(okRes, null);

      // A separate file returning 2.44.0 yields GIT_UNSUPPORTED_VERSION and caches the negative result.
      const oldExe = path.join(dir, "git-old");
      writeFileSync(oldExe, "stub-old", "utf8");
      let calls = 0;
      const oldProbe = async () => {
        calls += 1;
        return { ok: true as const, stdout: Buffer.from("git version 2.44.0\n", "utf8") };
      };
      const oldRes1 = await ensureSupportedGitVersion(oldExe, dir, 1000, undefined, oldProbe);
      assert.ok(oldRes1 !== null && !oldRes1.ok);
      assert.equal(oldRes1.code, "GIT_UNSUPPORTED_VERSION");
      const oldRes2 = await ensureSupportedGitVersion(oldExe, dir, 1000, undefined, oldProbe);
      assert.ok(oldRes2 !== null && !oldRes2.ok);
      assert.equal(oldRes2.code, "GIT_UNSUPPORTED_VERSION");
      assert.equal(calls, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
  });
});

describe("resolveCliRefs", () => {
  it("resolves merge-base by default and exact base with --no-merge-base", async () => {
    await withTempRepo(async (dir) => {
      const c0 = commitTree(dir, makeTree(dir, []), [], "root");
      const baseTip = commitTree(dir, makeTree(dir, []), [c0], "base tip");
      const headTip = commitTree(dir, makeTree(dir, []), [c0], "head tip");
      git(dir, ["update-ref", "refs/heads/main", baseTip]);
      git(dir, ["update-ref", "refs/heads/feat", headTip]);
      git(dir, ["symbolic-ref", "HEAD", "refs/heads/feat"]);

      const withMergeBase = await resolveCliRefs({
        base: "main",
        cwd: dir,
      });
      assert.equal(withMergeBase.ok, true);
      assert.equal(withMergeBase.baseCommit, c0);
      assert.equal(withMergeBase.headCommit, headTip);
      assert.deepEqual(withMergeBase.diagnostics, []);

      const withoutMergeBase = await resolveCliRefs({
        base: "main",
        head: "feat",
        noMergeBase: true,
        cwd: dir,
      });
      assert.equal(withoutMergeBase.ok, true);
      assert.equal(withoutMergeBase.baseCommit, baseTip);
      assert.equal(withoutMergeBase.headCommit, headTip);
    });
  });

  it("fails closed on empty/invalid/missing refs and unrelated histories", async () => {
    await withTempRepo(async (dir) => {
      const c1 = commitTree(dir, makeTree(dir, []), [], "orphan 1");
      const c2 = commitTree(dir, makeTree(dir, []), [], "orphan 2");
      git(dir, ["update-ref", "refs/heads/main", c1]);
      git(dir, ["update-ref", "refs/heads/other", c2]);

      const missingBase = await resolveCliRefs({ cwd: dir });
      assert.equal(missingBase.ok, false);
      assert.equal(missingBase.diagnostics[0]?.code, "GIT_INVALID_REF");

      const dashBase = await resolveCliRefs({ base: "--upload-pack=evil", cwd: dir });
      assert.equal(dashBase.ok, false);
      assert.equal(dashBase.diagnostics[0]?.code, "GIT_INVALID_REF");

      const badHead = await resolveCliRefs({ base: "main", head: "-x", cwd: dir });
      assert.equal(badHead.ok, false);
      assert.equal(badHead.diagnostics[0]?.code, "GIT_INVALID_REF");

      const notFound = await resolveCliRefs({ base: "refs/heads/does-not-exist", cwd: dir });
      assert.equal(notFound.ok, false);
      assert.equal(notFound.diagnostics[0]?.code, "GIT_REF_NOT_FOUND");

      const unrelated = await resolveCliRefs({ base: "main", head: "other", cwd: dir });
      assert.equal(unrelated.ok, false);
      assert.equal(unrelated.diagnostics[0]?.code, "GIT_MERGE_BASE_FAILED");
    });
  });

  it("rejects zero and incompatible-width OIDs in CLI ref resolution and diff acquisition", async () => {
    const sha40A = "a".repeat(40);
    const sha40B = "b".repeat(40);
    const sha40C = "c".repeat(40);
    const sha64A = "a".repeat(64);
    const sha64B = "b".repeat(64);
    const zero40 = "0".repeat(40);

    const makeRunner = (
      responses: ReadonlyArray<{ readonly ok: true; readonly text: string }>,
    ): GitCommandRunner => {
      let idx = 0;
      return async () => {
        const resp = responses[idx];
        idx += 1;
        if (resp === undefined) throw new Error(`unexpected extra command at index ${idx - 1}`);
        return { ok: true, stdout: Buffer.from(`${resp.text}\n`, "utf8") };
      };
    };

    // (a) all-zero base OID
    const zeroBase = await resolveCliRefs({
      base: "main",
      cwd: process.cwd(),
      commandRunner: makeRunner([{ ok: true, text: zero40 }]),
    });
    assert.equal(zeroBase.ok, false);
    assert.equal(zeroBase.diagnostics[0]?.code, "GIT_REF_NOT_FOUND");

    // (b) mixed 40/64-char base/head (default and noMergeBase)
    for (const noMergeBase of [false, true]) {
      const mixedRefs = await resolveCliRefs({
        base: "main",
        head: "feat",
        noMergeBase,
        cwd: process.cwd(),
        commandRunner: makeRunner([
          { ok: true, text: sha40A },
          { ok: true, text: sha64B },
        ]),
      });
      assert.equal(mixedRefs.ok, false);
      assert.equal(mixedRefs.diagnostics[0]?.code, "GIT_COMMAND_FAILED");
    }

    // (c) all-zero merge-base OID
    const zeroMergeBase = await resolveCliRefs({
      base: "main",
      head: "feat",
      cwd: process.cwd(),
      commandRunner: makeRunner([
        { ok: true, text: sha40A },
        { ok: true, text: sha40B },
        { ok: true, text: "false" },
        { ok: true, text: zero40 },
      ]),
    });
    assert.equal(zeroMergeBase.ok, false);
    assert.equal(zeroMergeBase.diagnostics[0]?.code, "GIT_MERGE_BASE_FAILED");

    // (d) incompatible-width merge-base OID
    const mixedMergeBase = await resolveCliRefs({
      base: "main",
      head: "feat",
      cwd: process.cwd(),
      commandRunner: makeRunner([
        { ok: true, text: sha40A },
        { ok: true, text: sha40B },
        { ok: true, text: "false" },
        { ok: true, text: sha64A },
      ]),
    });
    assert.equal(mixedMergeBase.ok, false);
    assert.equal(mixedMergeBase.diagnostics[0]?.code, "GIT_MERGE_BASE_FAILED");

    // discoverAndReadTargets rejects zero and mixed-width input commits
    for (const [baseCommit, headCommit] of [
      [zero40, sha40B],
      [sha40A, zero40],
      [sha40A, sha64B],
    ] as const) {
      const badInput = await discoverAndReadTargets({
        baseCommit,
        headCommit,
        cwd: process.cwd(),
        commandRunner: async () => {
          throw new Error("diff must not execute for invalid commit OIDs");
        },
      });
      assert.equal(badInput.diagnostics[0]?.code, "GIT_INVALID_REF");
    }

    // discoverAndReadTargets rejects diff records whose OID width mismatches commit OID width
    const mismatchedDiff = await discoverAndReadTargets({
      baseCommit: sha40A,
      headCommit: sha40B,
      cwd: process.cwd(),
      commandRunner: async () => ({
        ok: true,
        stdout: Buffer.from(`:100644 100644 ${sha64A} ${sha64B} M\0package.json\0`, "utf8"),
      }),
    });
    assert.equal(mismatchedDiff.diagnostics[0]?.code, "GIT_MALFORMED_DIFF_RECORD");

    // Valid 40-hex pair passes through
    const validCli = await resolveCliRefs({
      base: "main",
      head: "feat",
      cwd: process.cwd(),
      commandRunner: makeRunner([
        { ok: true, text: sha40A },
        { ok: true, text: sha40B },
        { ok: true, text: "false" },
        { ok: true, text: sha40C },
      ]),
    });
    assert.equal(validCli.ok, true);
    assert.equal(validCli.baseCommit, sha40C);
  });
});

describe("resolveActionRefs", () => {
  it("resolves 2-parent synthetic PR merge commit (fetch-depth: 2 path)", async () => {
    await withTempRepo(async (dir) => {
      const base = commitTree(dir, makeTree(dir, []), [], "base");
      const head = commitTree(dir, makeTree(dir, []), [base], "pr head");
      const merge = commitTree(dir, makeTree(dir, []), [base, head], "pr merge");
      git(dir, ["update-ref", "HEAD", merge]);

      const res = await resolveActionRefs({
        eventBaseSha: base,
        eventHeadSha: head,
        cwd: dir,
      });
      assert.equal(res.ok, true);
      assert.equal(res.baseCommit, base);
      assert.equal(res.headCommit, merge);
      assert.deepEqual(res.diagnostics, []);
    });
  });

  it("falls back to merge-base on explicit head checkout (fetch-depth: 0 path)", async () => {
    await withTempRepo(async (dir) => {
      const ancestor = commitTree(dir, makeTree(dir, []), [], "ancestor");
      const base = commitTree(dir, makeTree(dir, []), [ancestor], "base tip");
      const head = commitTree(dir, makeTree(dir, []), [ancestor], "pr head");
      git(dir, ["update-ref", "HEAD", head]);

      const res = await resolveActionRefs({
        eventBaseSha: base,
        eventHeadSha: head,
        cwd: dir,
      });
      assert.equal(res.ok, true);
      assert.equal(res.baseCommit, ancestor);
      assert.equal(res.headCommit, head);
    });
  });

  it("falls back to merge-base on 3-parent octopus merge when history is available", async () => {
    await withTempRepo(async (dir) => {
      const ancestor = commitTree(dir, makeTree(dir, []), [], "ancestor");
      const base = commitTree(dir, makeTree(dir, []), [ancestor], "base");
      const head = commitTree(dir, makeTree(dir, []), [ancestor], "head");
      const extra = commitTree(dir, makeTree(dir, []), [ancestor], "extra");
      const octopus = commitTree(dir, makeTree(dir, []), [base, head, extra], "octopus");
      git(dir, ["update-ref", "HEAD", octopus]);

      const res = await resolveActionRefs({
        eventBaseSha: base,
        eventHeadSha: head,
        cwd: dir,
      });
      assert.equal(res.ok, true);
      assert.equal(res.baseCommit, ancestor);
      assert.equal(res.headCommit, head);
    });
  });

  it("fails closed with exact fetch-depth guidance when base/head objects are missing locally", async () => {
    await withTempRepo(async (dir) => {
      const head = commitTree(dir, makeTree(dir, []), [], "shallow head");
      git(dir, ["update-ref", "HEAD", head]);
      const missingBase = "1".repeat(40);

      const res = await resolveActionRefs({
        eventBaseSha: missingBase,
        eventHeadSha: head,
        cwd: dir,
      });
      assert.equal(res.ok, false);
      assert.equal(res.diagnostics[0]?.code, "GIT_SHALLOW_CHECKOUT");
      assert.equal(
        res.diagnostics[0]?.message,
        "Set fetch-depth: 2 (or 0) on actions/checkout",
      );
    });
  });

  it("rejects non-40-hex SHAs with GIT_INVALID_REF", async () => {
    await withTempRepo(async (dir) => {
      const c = commitTree(dir, makeTree(dir, []), [], "c");
      git(dir, ["update-ref", "HEAD", c]);

      const res = await resolveActionRefs({
        eventBaseSha: "main",
        eventHeadSha: c,
        cwd: dir,
      });
      assert.equal(res.ok, false);
      assert.equal(res.diagnostics[0]?.code, "GIT_INVALID_REF");

      const sha64 = await resolveActionRefs({
        eventBaseSha: "a".repeat(64),
        eventHeadSha: c,
        cwd: dir,
      });
      assert.equal(sha64.ok, false);
      assert.equal(sha64.diagnostics[0]?.code, "GIT_INVALID_REF");
    });
  });

  it("handles genuine local shallow clones at depth 1 (fail-closed) and depth 2 (pass), plus mismatched 2-parent merge (P2-06)", async () => {
    await withTempRepo(async (originDir) => {
      const ancestor = commitTree(originDir, makeTree(originDir, []), [], "ancestor");
      const base = commitTree(originDir, makeTree(originDir, []), [ancestor], "base");
      const prHead = commitTree(originDir, makeTree(originDir, []), [ancestor], "pr head");
      const merge = commitTree(originDir, makeTree(originDir, []), [base, prHead], "pr merge");
      git(originDir, ["update-ref", "refs/heads/main", merge]);
      git(originDir, ["symbolic-ref", "HEAD", "refs/heads/main"]);

      const originUrl = pathToFileURL(originDir).href;
      const shallow1 = mkdtempSync(path.join(os.tmpdir(), "lockdiff-shallow1-"));
      const shallow2 = mkdtempSync(path.join(os.tmpdir(), "lockdiff-shallow2-"));
      const fullDir = mkdtempSync(path.join(os.tmpdir(), "lockdiff-full-"));
      try {
        git(shallow1, ["clone", "--depth", "1", "--branch", "main", originUrl, "."]);
        assert.equal(existsSync(path.join(shallow1, ".git", "shallow")), true);
        const res1 = await resolveActionRefs({
          eventBaseSha: base,
          eventHeadSha: prHead,
          cwd: shallow1,
        });
        assert.equal(res1.ok, false);
        assert.equal(res1.diagnostics[0]?.code, "GIT_SHALLOW_CHECKOUT");
        assert.equal(
          res1.diagnostics[0]?.message,
          "Set fetch-depth: 2 (or 0) on actions/checkout",
        );

        git(shallow2, ["clone", "--depth", "2", "--branch", "main", originUrl, "."]);
        assert.equal(existsSync(path.join(shallow2, ".git", "shallow")), true);
        const res2 = await resolveActionRefs({
          eventBaseSha: base,
          eventHeadSha: prHead,
          cwd: shallow2,
        });
        assert.equal(res2.ok, true);
        assert.equal(res2.baseCommit, base);
        assert.equal(res2.headCommit, merge);

        // Mismatched 2-parent merge (swapped parents) must NOT take the shortcut
        const resSwappedShallow = await resolveActionRefs({
          eventBaseSha: prHead,
          eventHeadSha: base,
          cwd: shallow2,
        });
        assert.equal(resSwappedShallow.ok, false);
        assert.equal(resSwappedShallow.diagnostics[0]?.code, "GIT_SHALLOW_CHECKOUT");

        git(fullDir, ["clone", "--branch", "main", originUrl, "."]);
        const resSwappedFull = await resolveActionRefs({
          eventBaseSha: prHead,
          eventHeadSha: base,
          cwd: fullDir,
        });
        assert.equal(resSwappedFull.ok, true);
        assert.equal(resSwappedFull.baseCommit, ancestor);
        assert.equal(resSwappedFull.headCommit, base);
      } finally {
        rmSync(shallow1, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
        rmSync(shallow2, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
        rmSync(fullDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      }
    });
  });

  it("handles literal HEAD file and fails closed on failed/malformed rev-list (P2-01) and invalid timeouts (P3-02)", async () => {
    await withTempRepo(async (dir) => {
      const base = commitTree(dir, makeTree(dir, []), [], "base");
      const head = commitTree(dir, makeTree(dir, []), [base], "head");
      const merge = commitTree(dir, makeTree(dir, []), [base, head], "merge");
      git(dir, ["update-ref", "HEAD", merge]);
      writeFileSync(path.join(dir, "HEAD"), "not a git ref\n", "utf8");

      const okWithHeadFile = await resolveActionRefs({
        eventBaseSha: base,
        eventHeadSha: head,
        cwd: dir,
      });
      assert.equal(okWithHeadFile.ok, true);
      assert.equal(okWithHeadFile.baseCommit, base);
      assert.equal(okWithHeadFile.headCommit, merge);

      const failRevList: GitCommandRunner = async (args) => {
        if (args.includes("rev-list")) {
          return { ok: false, code: "GIT_COMMAND_FAILED", message: "Git command failed" };
        }
        return { ok: true, stdout: Buffer.from(`${base}\n`, "utf8") };
      };
      const failRes = await resolveActionRefs({
        eventBaseSha: base,
        eventHeadSha: head,
        cwd: dir,
        commandRunner: failRevList,
      });
      assert.equal(failRes.ok, false);
      assert.equal(failRes.diagnostics[0]?.code, "GIT_COMMAND_FAILED");

      const badRevList: GitCommandRunner = async (args) => {
        if (args.includes("rev-list")) {
          return { ok: true, stdout: Buffer.from("not-a-sha\n", "utf8") };
        }
        return { ok: true, stdout: Buffer.from(`${base}\n`, "utf8") };
      };
      const badRes = await resolveActionRefs({
        eventBaseSha: base,
        eventHeadSha: head,
        cwd: dir,
        commandRunner: badRevList,
      });
      assert.equal(badRes.ok, false);
      assert.equal(badRes.diagnostics[0]?.code, "GIT_COMMAND_FAILED");

      for (const badTimeout of [0, -1, MAX_GIT_TIMEOUT_MS + 1]) {
        const timeoutRes = await runGitCommand(["status"], dir, 1024, { timeoutMs: badTimeout });
        assert.equal(timeoutRes.ok, false);
        assert.equal(timeoutRes.code, "GIT_COMMAND_FAILED");
      }

      // [P2-01] Mixed-width (64-hex HEAD + 40-hex parents) and zero-OID rev-list metadata fail closed with 0 fallback commands
      for (const badMeta of [
        `${"a".repeat(64)} ${base} ${head}\n`,
        `${"0".repeat(40)} ${base} ${head}\n`,
      ]) {
        const calls: string[][] = [];
        const mixedRunner: GitCommandRunner = async (args) => {
          calls.push([...args]);
          if (args.includes("rev-list")) {
            return { ok: true, stdout: Buffer.from(badMeta, "utf8") };
          }
          throw new Error(`fallback command must not run: ${args.join(" ")}`);
        };
        const res = await resolveActionRefs({
          eventBaseSha: base,
          eventHeadSha: head,
          cwd: dir,
          commandRunner: mixedRunner,
        });
        assert.equal(res.ok, false);
        assert.equal(res.diagnostics[0]?.code, "GIT_COMMAND_FAILED");
        assert.equal(calls.length, 1);
      }

      // [NEW-05] Propagate GIT_UNSUPPORTED_VERSION distinctly across all entry points
      const unsupportedRunner: GitCommandRunner = async () => ({
        ok: false,
        code: "GIT_UNSUPPORTED_VERSION",
        message: "Git 2.45.0 or newer is required for offline acquisition hardening",
      });
      const cliUnsupported = await resolveCliRefs({
        base: "main",
        cwd: dir,
        commandRunner: unsupportedRunner,
      });
      assert.equal(cliUnsupported.diagnostics[0]?.code, "GIT_UNSUPPORTED_VERSION");
      const actionUnsupported = await resolveActionRefs({
        eventBaseSha: base,
        eventHeadSha: head,
        cwd: dir,
        commandRunner: unsupportedRunner,
      });
      assert.equal(actionUnsupported.diagnostics[0]?.code, "GIT_UNSUPPORTED_VERSION");
      const diffUnsupported = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        cwd: dir,
        commandRunner: unsupportedRunner,
      });
      assert.equal(diffUnsupported.diagnostics[0]?.code, "GIT_UNSUPPORTED_VERSION");
    });
  });

  it("rejects shallow fallback when shallow boundary yields a wrong merge-base (NEW-01)", async () => {
    await withTempRepo(async (dir) => {
      const a = commitTree(dir, makeTree(dir, []), [], "A");
      const b = commitTree(dir, makeTree(dir, []), [a], "B");
      const x = commitTree(dir, makeTree(dir, []), [b], "X");
      const h = commitTree(dir, makeTree(dir, []), [x, a], "H");
      git(dir, ["update-ref", "HEAD", h]);

      // Full history selects B as the true merge-base of B and H for both Action and CLI resolvers.
      const fullRes = await resolveActionRefs({
        eventBaseSha: b,
        eventHeadSha: h,
        cwd: dir,
      });
      assert.equal(fullRes.ok, true);
      assert.equal(fullRes.baseCommit, b);
      assert.equal(fullRes.headCommit, h);

      const fullCliRes = await resolveCliRefs({
        base: b,
        head: h,
        cwd: dir,
      });
      assert.equal(fullCliRes.ok, true);
      assert.equal(fullCliRes.baseCommit, b);
      assert.equal(fullCliRes.headCommit, h);

      // Cut traversal at X via a genuine shallow boundary; raw git merge-base now returns A (wrong!).
      writeFileSync(path.join(dir, ".git", "shallow"), `${x}\n`, "utf8");
      assert.equal(git(dir, ["merge-base", b, h]), a);

      const shallowRes = await resolveActionRefs({
        eventBaseSha: b,
        eventHeadSha: h,
        cwd: dir,
      });
      assert.equal(shallowRes.ok, false);
      assert.equal(shallowRes.diagnostics[0]?.code, "GIT_SHALLOW_CHECKOUT");
      assert.equal(
        shallowRes.diagnostics[0]?.message,
        "Set fetch-depth: 2 (or 0) on actions/checkout",
      );

      // CLI merge-base must also fail closed on shallow history.
      const shallowCliRes = await resolveCliRefs({
        base: b,
        head: h,
        cwd: dir,
      });
      assert.equal(shallowCliRes.ok, false);
      assert.equal(shallowCliRes.diagnostics[0]?.code, "GIT_SHALLOW_CHECKOUT");

      // Explicit --no-merge-base remains allowed in shallow history.
      const shallowCliNoMergeBase = await resolveCliRefs({
        base: b,
        head: h,
        noMergeBase: true,
        cwd: dir,
      });
      assert.equal(shallowCliNoMergeBase.ok, true);
      assert.equal(shallowCliNoMergeBase.baseCommit, b);
      assert.equal(shallowCliNoMergeBase.headCommit, h);
    });
  });
});

describe("discoverAndReadTargets", () => {
  it("handles diff, baseline, deleted lockfile skip (invalid UTF-8 base), deleted policy read, ignorePaths, 100755, and cross-file error continuity", async () => {
    await withTempRepo(async (dir) => {
      const baseTree = buildNestedTree(dir, [
        { path: "package-lock.json", content: '{"lockfileVersion":3,"packages":{}}' },
        { path: "apps/old/package-lock.json", content: Buffer.from([0xff, 0xfe, 0x00, 0x01]) },
        { path: ".npmrc", content: "ignore-scripts=true\n" },
        { path: "packages/exec/package.json", content: '{"name":"exec"}', mode: "100755" },
        { path: "ignored/package.json", content: '{"name":"ignored-v1"}' },
        { path: "bad/package.json", content: Buffer.from([0xff, 0x80]) },
        { path: "README.md", content: "hello\n" },
      ]);
      const headTree = buildNestedTree(dir, [
        {
          path: "package-lock.json",
          content: '{"lockfileVersion":3,"packages":{"node_modules/a":{}}}',
        },
        { path: "pnpm-lock.yaml", content: "lockfileVersion: '9.0'\n" },
        {
          path: "packages/exec/package.json",
          content: '{"name":"exec","version":"1.0.0"}',
          mode: "100755",
        },
        { path: "ignored/package.json", content: '{"name":"ignored-v2"}' },
        { path: "bad/package.json", content: '{"name":"bad-fixed"}' },
        { path: "README.md", content: "world\n" },
      ]);

      const base = commitTree(dir, baseTree, [], "base");
      const head = commitTree(dir, headTree, [base], "head");

      const result = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        ignorePaths: ["ignored/**"],
        cwd: dir,
      });

      assert.equal(result.ignoredFileCount, 1);

      const filesByPath = new Map(result.files.map((f) => [f.path, f]));
      assert.deepEqual(filesByPath.get("apps/old/package-lock.json"), {
        path: "apps/old/package-lock.json",
        role: "lockfile",
        format: "npm-v3",
        changeKind: "deleted",
      });
      assert.deepEqual(filesByPath.get("ignored/package.json"), {
        path: "ignored/package.json",
        role: "policy",
        format: "package-json",
        changeKind: "ignored",
      });
      assert.deepEqual(filesByPath.get(".npmrc"), {
        path: ".npmrc",
        role: "policy",
        format: "npmrc",
        changeKind: "deleted",
      });
      assert.equal(filesByPath.has("README.md"), false);

      // Cross-file error continuity: bad/package.json fails invalid UTF-8, others still collected.
      assert.equal(result.diagnostics.length, 1);
      assert.equal(result.diagnostics[0]?.code, "BLOB_INVALID_UTF8");
      assert.equal(result.diagnostics[0]?.file, "bad/package.json");

      const targetsByPath = new Map(result.targets.map((t) => [t.path, t]));
      assert.equal(targetsByPath.get("apps/old/package-lock.json"), undefined);
      assert.equal(targetsByPath.get("ignored/package.json"), undefined);
      assert.equal(targetsByPath.get("bad/package.json"), undefined);

      assert.deepEqual(targetsByPath.get(".npmrc"), {
        path: ".npmrc",
        role: "policy",
        format: "npmrc",
        changeKind: "deleted",
        baseText: "ignore-scripts=true\n",
        headText: null,
      });
      assert.deepEqual(targetsByPath.get("pnpm-lock.yaml"), {
        path: "pnpm-lock.yaml",
        role: "lockfile",
        format: "pnpm-v9",
        changeKind: "baseline",
        baseText: null,
        headText: "lockfileVersion: '9.0'\n",
      });
      assert.equal(targetsByPath.get("package-lock.json")?.changeKind, "diff");
      assert.equal(targetsByPath.get("packages/exec/package.json")?.changeKind, "diff");
      assert.equal(
        targetsByPath.get("packages/exec/package.json")?.headText,
        '{"name":"exec","version":"1.0.0"}',
      );
    });
  });

  it("rejects invalid commit SHAs without invoking git diff", async () => {
    await withTempRepo(async (dir) => {
      const res = await discoverAndReadTargets({
        baseCommit: "main",
        headCommit: "a".repeat(40),
        cwd: dir,
      });
      assert.equal(res.targets.length, 0);
      assert.equal(res.files.length, 0);
      assert.equal(res.diagnostics[0]?.code, "GIT_INVALID_REF");
    });
  });
});
