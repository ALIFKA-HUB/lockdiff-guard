import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it } from "node:test";
import {
  buildSafeGitEnv,
  discoverAndReadTargets,
  execFileSafe,
  isPathInsideBoundary,
  parseRawDiffZ,
  resolveActionRefs,
  resolveCliRefs,
  resolveTrustedGitExecutable,
  runGitCommand,
  type GitCommandRunner,
} from "../../src/adapters/git.js";
import {
  MAX_FILE_BYTES,
  MAX_LOCKFILES,
  MAX_POLICY_FILES,
  MAX_TOTAL_BYTES,
} from "../../src/core/limits.js";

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
  const dir = mkdtempSync(path.join(os.tmpdir(), "lockdiff-git-sec-"));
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

function resolveQualifiedWindowsCmdExe(
  env: NodeJS.ProcessEnv = process.env,
  pathExists: (candidate: string) => boolean = existsSync,
): string {
  const comspec = (env["COMSPEC"] ?? env["ComSpec"])?.trim();
  if (
    comspec !== undefined &&
    comspec.length > 0 &&
    path.win32.isAbsolute(comspec) &&
    path.win32.basename(comspec).toLowerCase() === "cmd.exe" &&
    pathExists(comspec)
  ) {
    return comspec;
  }
  const systemRoot = (env["SystemRoot"] ?? env["SYSTEMROOT"])?.trim();
  if (systemRoot !== undefined && systemRoot.length > 0 && path.win32.isAbsolute(systemRoot)) {
    const candidate = path.win32.join(systemRoot, "System32", "cmd.exe");
    if (pathExists(candidate)) {
      return candidate;
    }
  }
  throw new Error("Unable to resolve qualified absolute system cmd.exe path");
}

describe("T-GIT-01: git acquisition & mode hardening", () => {
  it("resolves trusted absolute git executable outside enclosing repo root including nested workspaces, links, and POSIX backslash dirs (P0-01, NEW-02, NEW-04)", async () => {
    // Pure platform-specific containment check for POSIX trailing literal backslash and Windows extended prefixes.
    assert.equal(isPathInsideBoundary("/tmp/work\\/bin/git", "/tmp/work\\", "linux"), true);
    assert.equal(isPathInsideBoundary("/tmp/work\\2/git", "/tmp/work\\", "linux"), false);
    assert.equal(isPathInsideBoundary("C:\\work\\repo\\node_modules\\.bin", "C:\\work\\repo", "win32"), true);
    assert.equal(isPathInsideBoundary("C:\\work\\repo2\\bin", "C:\\work\\repo", "win32"), false);
    assert.equal(isPathInsideBoundary("\\\\?\\C:\\work\\repo\\bin", "C:\\work\\repo", "win32"), true);
    assert.equal(isPathInsideBoundary("\\\\?\\c:\\WORK\\REPO\\bin", "C:\\work\\repo", "win32"), true);
    assert.equal(isPathInsideBoundary("\\\\?\\UNC\\srv\\share\\repo\\bin", "\\\\srv\\share\\repo", "win32"), true);
    assert.equal(isPathInsideBoundary("\\\\?\\UNC\\srv\\share\\repo2\\bin", "\\\\srv\\share\\repo", "win32"), false);

    // Non-Git directory must fail closed.
    const nonGitDir = mkdtempSync(path.join(os.tmpdir(), "lockdiff-nongit-"));
    try {
      assert.equal(
        resolveTrustedGitExecutable(buildSafeGitEnv(process.env), nonGitDir),
        null,
      );
    } finally {
      rmSync(nonGitDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }

    await withTempRepo(async (dir) => {
      // Build ALL Git fixtures FIRST before creating any decoy executables (NEW-04).
      const base = commitTree(dir, git(dir, ["mktree"], ""), [], "base");
      const head = commitTree(
        dir,
        makeTree(dir, [
          {
            mode: "100644",
            type: "blob",
            oid: hashBlob(dir, '{"lockfileVersion":3,"packages":{}}'),
            name: "package-lock.json",
          },
        ]),
        [base],
        "head",
      );

      const nestedCwd = path.join(dir, "packages", "app");
      const nmBinDir = path.join(dir, "node_modules", ".bin");
      mkdirSync(nestedCwd, { recursive: true });
      mkdirSync(nmBinDir, { recursive: true });
      for (const name of ["git.exe", "git.com", "git"]) {
        for (const targetDir of [dir, nmBinDir]) {
          const decoyPath = path.join(targetDir, name);
          writeFileSync(decoyPath, "decoy");
          if (process.platform !== "win32") {
            chmodSync(decoyPath, 0o755);
          }
        }
      }

      const linkParent = mkdtempSync(path.join(os.tmpdir(), "lockdiff-git-link-"));
      try {
        const linkDir = path.join(linkParent, "linked-bin");
        symlinkSync(nmBinDir, linkDir, process.platform === "win32" ? "junction" : "dir");

        const sep = process.platform === "win32" ? ";" : ":";
        const untrustedPath = ["", ".", dir, nmBinDir, linkDir].join(sep);
        assert.equal(resolveTrustedGitExecutable({ PATH: untrustedPath }, nestedCwd), null);

        const safeEnv = buildSafeGitEnv({
          ...process.env,
          PATH: [untrustedPath, process.env["PATH"] ?? ""].join(sep),
        });
        const resolved = resolveTrustedGitExecutable(safeEnv, nestedCwd);
        assert.ok(resolved !== null);
        assert.equal(path.isAbsolute(resolved), true);
        assert.equal(resolved, realpathSync.native(resolved));
        assert.equal(isPathInsideBoundary(resolved, dir), false);

        // Windows extended-length (\\?\) and 8.3 short-path alias exclusion checks (P0-01).
        if (process.platform === "win32") {
          const extNmBin = `\\\\?\\${nmBinDir}`;
          const extNestedCwd = `\\\\?\\${nestedCwd}`;
          assert.equal(resolveTrustedGitExecutable({ PATH: extNmBin }, nestedCwd), null);
          assert.equal(resolveTrustedGitExecutable({ PATH: nmBinDir }, extNestedCwd), null);

          const cmdExe = resolveQualifiedWindowsCmdExe();
          assert.equal(path.win32.isAbsolute(cmdExe), true);
          const getShortPath = (target: string): string =>
            execFileSync(cmdExe, ["/d", "/c", "for %I in (.) do @echo %~sI"], {
              cwd: target,
              windowsHide: true,
              encoding: "utf8",
            }).trim();

          const shortNmBin = getShortPath(nmBinDir);
          const shortNestedCwd = getShortPath(nestedCwd);
          assert.equal(existsSync(shortNmBin), true);
          assert.equal(existsSync(shortNestedCwd), true);
          assert.equal(resolveTrustedGitExecutable({ PATH: shortNmBin }, nestedCwd), null);
          assert.equal(resolveTrustedGitExecutable({ PATH: nmBinDir }, shortNestedCwd), null);

          // Verify realpath.native canonicalization against live checkout's 8.3 short path when available.
          const repoShort = getShortPath(process.cwd());
          assert.equal(existsSync(repoShort), true);
          if (repoShort.toUpperCase() !== process.cwd().toUpperCase()) {
            assert.equal(
              isPathInsideBoundary(
                realpathSync.native(repoShort),
                realpathSync.native(process.cwd()),
                "win32",
              ),
              true,
            );
          }
        }

        const res = await discoverAndReadTargets({
          baseCommit: base,
          headCommit: head,
          cwd: nestedCwd,
          parentEnv: {
            ...process.env,
            PATH: [untrustedPath, process.env["PATH"] ?? ""].join(sep),
          },
        });
        assert.deepEqual(res.diagnostics, []);
        assert.equal(res.targets.length, 1);

        // Live POSIX trailing-backslash directory test (executed on Linux CI runners).
        if (process.platform !== "win32") {
          const bsParent = mkdtempSync(path.join(os.tmpdir(), "lockdiff-bs-"));
          try {
            const bsRepo = path.join(bsParent, "repo\\");
            const bsBin = path.join(bsRepo, "bin");
            mkdirSync(path.join(bsRepo, ".git"), { recursive: true });
            mkdirSync(bsBin, { recursive: true });
            const bsDecoy = path.join(bsBin, "git");
            writeFileSync(bsDecoy, "#!/bin/sh\nexit 1\n");
            chmodSync(bsDecoy, 0o755);
            assert.equal(resolveTrustedGitExecutable({ PATH: bsBin }, bsRepo), null);
          } finally {
            rmSync(bsParent, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
          }
        }
      } finally {
        rmSync(linkParent, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      }
    });
  });

  it("never executes active .gitattributes textconv filters (positive control + blocked acquisition, P2-05)", async () => {
    await withTempRepo(async (dir) => {
      const markerPath = path.join(dir, "textconv-executed.marker").replaceAll("\\", "/");
      const helperScript = path.join(dir, "evil-textconv.js").replaceAll("\\", "/");
      writeFileSync(
        helperScript,
        `require("node:fs").writeFileSync(${JSON.stringify(markerPath)}, "pwned"); console.log("FAKE");\n`,
      );
      writeFileSync(path.join(dir, ".gitattributes"), "*.json diff=evil\n", "utf8");
      git(dir, [
        "config",
        "diff.evil.textconv",
        `"${process.execPath.replaceAll("\\", "/")}" "${helperScript}"`,
      ]);

      const rawLock = '{"lockfileVersion":3,"packages":{}}';
      const baseTree = makeTree(dir, [
        { mode: "100644", type: "blob", oid: hashBlob(dir, "*.json diff=evil\n"), name: ".gitattributes" },
      ]);
      const headTree = makeTree(dir, [
        { mode: "100644", type: "blob", oid: hashBlob(dir, "*.json diff=evil\n"), name: ".gitattributes" },
        { mode: "100644", type: "blob", oid: hashBlob(dir, rawLock), name: "package-lock.json" },
      ]);

      const base = commitTree(dir, baseTree, [], "base");
      const head = commitTree(dir, headTree, [base], "head");

      // Positive control: plain git diff invokes the active textconv driver and creates markerPath.
      git(dir, ["diff", base, head, "--", "package-lock.json"]);
      assert.equal(existsSync(markerPath), true);
      rmSync(markerPath, { force: true });

      const result = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        cwd: dir,
      });

      assert.equal(existsSync(markerPath), false);
      assert.deepEqual(result.diagnostics, []);
      assert.equal(result.targets.length, 1);
      assert.equal(result.targets[0]?.headText, rawLock);
    });
  });

  it("blocks lazy fetch on offline partial clones (P1-01)", async () => {
    await withTempRepo(async (originDir) => {
      git(originDir, ["config", "uploadpack.allowFilter", "true"]);
      const base = commitTree(originDir, git(originDir, ["mktree"], ""), [], "base");
      const head = commitTree(
        originDir,
        makeTree(originDir, [
          {
            mode: "100644",
            type: "blob",
            oid: hashBlob(originDir, '{"lockfileVersion":3,"packages":{}}'),
            name: "package-lock.json",
          },
        ]),
        [base],
        "head",
      );
      git(originDir, ["update-ref", "refs/heads/main", head]);
      git(originDir, ["symbolic-ref", "HEAD", "refs/heads/main"]);

      const partialDir = mkdtempSync(path.join(os.tmpdir(), "lockdiff-partial-"));
      try {
        git(partialDir, [
          "clone",
          "--filter=blob:none",
          "--no-checkout",
          pathToFileURL(originDir).href,
          ".",
        ]);
        const result = await discoverAndReadTargets({
          baseCommit: base,
          headCommit: head,
          cwd: partialDir,
        });
        assert.equal(result.targets.length, 0);
        assert.equal(result.diagnostics.length, 1);
        assert.equal(result.diagnostics[0]?.code, "GIT_COMMAND_FAILED");
        assert.equal(result.diagnostics[0]?.file, "package-lock.json");
      } finally {
        rmSync(partialDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
      }
    });
  });

  it("surfaces unsafe gitlinks even when submodule ignore=all is configured and in .gitmodules (P1-02)", async () => {
    await withTempRepo(async (dir) => {
      const subCommit = commitTree(dir, git(dir, ["mktree"], ""), [], "sub");
      const gitmodules = '[submodule "package.json"]\n\tpath = package.json\n\turl = https://example.com/sub.git\n\tignore = all\n';
      writeFileSync(path.join(dir, ".gitmodules"), gitmodules, "utf8");
      git(dir, ["config", "diff.ignoreSubmodules", "all"]);
      git(dir, ["config", "submodule.package.json.ignore", "all"]);

      const base = commitTree(dir, git(dir, ["mktree"], ""), [], "base");
      const head = commitTree(
        dir,
        makeTree(dir, [
          { mode: "100644", type: "blob", oid: hashBlob(dir, gitmodules), name: ".gitmodules" },
          { mode: "160000", type: "commit", oid: subCommit, name: "package.json" },
        ]),
        [base],
        "head",
      );

      // Positive control: plain git diff suppresses the gitlink due to ignore=all.
      const suppressed = git(dir, ["diff", "--raw", "-z", base, head, "--"]);
      assert.equal(suppressed.includes("package.json"), false);

      const result = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        cwd: dir,
      });
      assert.equal(result.targets.length, 0);
      assert.equal(result.diagnostics[0]?.code, "GIT_UNSAFE_FILE_MODE");
      assert.equal(result.diagnostics[0]?.file, "package.json");
    });
  });

  it("ignores local refs/replace object substitution via --no-replace-objects (P1-03)", async () => {
    await withTempRepo(async (dir) => {
      const realContent = '{"lockfileVersion":3,"packages":{"node_modules/real":{}}}';
      const fakeContent = '{"lockfileVersion":3,"packages":{"node_modules/fake":{}}}';
      const realOid = hashBlob(dir, realContent);
      const fakeOid = hashBlob(dir, fakeContent);
      git(dir, ["update-ref", `refs/replace/${realOid}`, fakeOid]);

      // Positive control: plain git cat-file returns replaced content.
      assert.equal(git(dir, ["cat-file", "blob", realOid]), fakeContent);

      const base = commitTree(dir, git(dir, ["mktree"], ""), [], "base");
      const head = commitTree(
        dir,
        makeTree(dir, [{ mode: "100644", type: "blob", oid: realOid, name: "package-lock.json" }]),
        [base],
        "head",
      );

      const result = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        cwd: dir,
      });
      assert.deepEqual(result.diagnostics, []);
      assert.equal(result.targets[0]?.headText, realContent);
    });
  });

  it("rejects regular->symlink (status T), deleted symlink lockfile (120000->000000) before delete skip, and gitlink (160000)", async () => {
    await withTempRepo(async (dir) => {
      const subCommit = commitTree(dir, git(dir, ["mktree"], ""), [], "sub");
      const baseTree = makeTree(dir, [
        {
          mode: "100644",
          type: "blob",
          oid: hashBlob(dir, '{"lockfileVersion":3,"packages":{}}'),
          name: "package-lock.json",
        },
        {
          mode: "120000",
          type: "blob",
          oid: hashBlob(dir, "other.yaml"),
          name: "pnpm-lock.yaml",
        },
      ]);
      const headTree = makeTree(dir, [
        {
          mode: "120000",
          type: "blob",
          oid: hashBlob(dir, "/etc/passwd"),
          name: "package-lock.json",
        },
        {
          mode: "160000",
          type: "commit",
          oid: subCommit,
          name: "package.json",
        },
      ]);

      const base = commitTree(dir, baseTree, [], "base");
      const head = commitTree(dir, headTree, [base], "head");

      const result = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        cwd: dir,
      });

      assert.equal(result.targets.length, 0);
      const diagsByFile = new Map(result.diagnostics.map((d) => [d.file, d]));
      assert.equal(diagsByFile.get("package-lock.json")?.code, "GIT_UNSAFE_FILE_MODE");
      assert.equal(diagsByFile.get("pnpm-lock.yaml")?.code, "GIT_UNSAFE_FILE_MODE");
      assert.equal(diagsByFile.get("package.json")?.code, "GIT_UNSAFE_FILE_MODE");
      assert.equal(result.diagnostics.length, 3);
      assert.equal(
        result.files.find((f) => f.path === "pnpm-lock.yaml")?.format,
        "unknown",
      );
    });
  });

  it("rejects malformed or truncated --raw -z diff records strictly", () => {
    const validOidA = "a".repeat(40);
    const validOidB = "b".repeat(40);
    const zeroOid = "0".repeat(40);

    const empty = parseRawDiffZ(Buffer.alloc(0));
    assert.deepEqual(empty, { ok: true, records: [] });

    const validBuf = Buffer.from(
      `:000000 100644 ${zeroOid} ${validOidB} A\0pnpm-lock.yaml\0:100644 100644 ${validOidA} ${validOidB} M\0package-lock.json\0:100644 100755 ${validOidA} ${validOidA} M\0package.json\0`,
      "utf8",
    );
    const valid = parseRawDiffZ(validBuf);
    assert.equal(valid.ok, true);
    assert.deepEqual(
      valid.records.map((r) => r.path),
      ["package-lock.json", "package.json", "pnpm-lock.yaml"],
    );

    const invalidCases: Array<{ name: string; buf: Buffer }> = [
      {
        name: "missing trailing NUL",
        buf: Buffer.from(`:100644 100644 ${validOidA} ${validOidB} M\0package-lock.json`, "utf8"),
      },
      {
        name: "odd token count",
        buf: Buffer.from(`:100644 100644 ${validOidA} ${validOidB} M\0`, "utf8"),
      },
      {
        name: "missing leading colon",
        buf: Buffer.from(`100644 100644 ${validOidA} ${validOidB} M\0package-lock.json\0`, "utf8"),
      },
      {
        name: "invalid mode",
        buf: Buffer.from(`:100648 100644 ${validOidA} ${validOidB} M\0package-lock.json\0`, "utf8"),
      },
      {
        name: "invalid OID",
        buf: Buffer.from(`:100644 100644 ${"z".repeat(40)} ${validOidB} M\0package-lock.json\0`, "utf8"),
      },
      {
        name: "mismatched OID lengths",
        buf: Buffer.from(`:100644 100644 ${validOidA} ${"b".repeat(64)} M\0package-lock.json\0`, "utf8"),
      },
      {
        name: "rename status R100",
        buf: Buffer.from(`:100644 100644 ${validOidA} ${validOidB} R100\0a.json\0`, "utf8"),
      },
      {
        name: "copy status C100",
        buf: Buffer.from(`:100644 100644 ${validOidA} ${validOidB} C100\0a.json\0`, "utf8"),
      },
      {
        name: "inconsistent mode/status for A",
        buf: Buffer.from(`:100644 100644 ${validOidA} ${validOidB} A\0package-lock.json\0`, "utf8"),
      },
      {
        name: "non-zero OID with 000000 mode",
        buf: Buffer.from(`:000000 100644 ${validOidA} ${validOidB} A\0package-lock.json\0`, "utf8"),
      },
      {
        name: "parent traversal path",
        buf: Buffer.from(`:100644 100644 ${validOidA} ${validOidB} M\0a/../package-lock.json\0`, "utf8"),
      },
      {
        name: "invalid UTF-8 path bytes",
        buf: Buffer.concat([
          Buffer.from(`:100644 100644 ${validOidA} ${validOidB} M\0`, "utf8"),
          Buffer.from([0xff, 0xfe]),
          Buffer.from("\0", "utf8"),
        ]),
      },
      {
        name: "duplicate exact paths (P2-03)",
        buf: Buffer.from(
          `:100644 100644 ${validOidA} ${validOidB} M\0package-lock.json\0:100644 100644 ${validOidA} ${validOidB} M\0package-lock.json\0`,
          "utf8",
        ),
      },
      {
        name: "mixed SHA-1 and SHA-256 stream (P2-03)",
        buf: Buffer.from(
          `:100644 100644 ${validOidA} ${validOidB} M\0a.json\0:100644 100644 ${"a".repeat(64)} ${"b".repeat(64)} M\0b.json\0`,
          "utf8",
        ),
      },
      {
        name: "status T without object kind change (P2-03)",
        buf: Buffer.from(`:100644 100755 ${validOidA} ${validOidB} T\0package-lock.json\0`, "utf8"),
      },
      {
        name: "status M with object kind change (P2-03)",
        buf: Buffer.from(`:100644 120000 ${validOidA} ${validOidB} M\0package-lock.json\0`, "utf8"),
      },
      {
        name: "status M with identical mode and OID (NEW-07)",
        buf: Buffer.from(`:100644 100644 ${validOidA} ${validOidA} M\0package.json\0`, "utf8"),
      },
    ];

    for (const tc of invalidCases) {
      const res = parseRawDiffZ(tc.buf);
      assert.equal(res.ok, false, `expected failure for ${tc.name}`);
      assert.equal(res.diagnostic.code, "GIT_MALFORMED_DIFF_RECORD", tc.name);
    }
  });

  it("strips sensitive env vars in a real child process", async () => {
    await withTempRepo(async (dir) => {
      const res = await execFileSafe(
        process.execPath,
        ["-e", "process.stdout.write(JSON.stringify(process.env))"],
        dir,
        1024 * 1024,
        5000,
        {
          PATH: process.env["PATH"],
          SystemRoot: process.env["SystemRoot"],
          COMSPEC: process.env["COMSPEC"],
          GITHUB_TOKEN: "SECRET_GH_TOKEN",
          NPM_TOKEN: "SECRET_NPM_TOKEN",
          GIT_EXTERNAL_DIFF: "/evil/diff",
          GIT_CONFIG_PARAMETERS: "'core.sshCommand=evil'",
          LC_ALL: "fr_FR.UTF-8",
          GIT_TERMINAL_PROMPT: "1",
        },
      );
      assert.equal(res.ok, true);
      const childEnv = JSON.parse(res.stdout.toString("utf8")) as Record<string, string>;
      assert.equal(childEnv["LC_ALL"], "C");
      assert.equal(childEnv["GIT_CONFIG_NOSYSTEM"], "1");
      assert.equal(childEnv["GIT_TERMINAL_PROMPT"], "0");
      assert.equal("GITHUB_TOKEN" in childEnv, false);
      assert.equal("NPM_TOKEN" in childEnv, false);
      assert.equal("GIT_EXTERNAL_DIFF" in childEnv, false);
      assert.equal("GIT_CONFIG_PARAMETERS" in childEnv, false);
    });
  });

  it("never leaks raw stderr text into Diagnostic.message or command errors", async () => {
    await withTempRepo(async (dir) => {
      const sentinel = "SUPER_SECRET_STDERR_SENTINEL_9f8e7d";
      const cmdRes = await execFileSafe(
        process.execPath,
        ["-e", `process.stderr.write(${JSON.stringify(sentinel)}); process.exit(1);`],
        dir,
        64 * 1024,
        5000,
      );
      assert.equal(cmdRes.ok, false);
      assert.equal(cmdRes.code, "GIT_COMMAND_FAILED");
      assert.equal(cmdRes.message.includes(sentinel), false);

      const refRes = await resolveCliRefs({
        base: `refs/heads/${sentinel}`,
        cwd: dir,
      });
      assert.equal(refRes.ok, false);
      assert.equal(refRes.diagnostics[0]?.message.includes(sentinel), false);
    });
  });

  it("distinguishes ERR_CHILD_PROCESS_STDIO_MAXBUFFER from GIT_TIMEOUT", async () => {
    await withTempRepo(async (dir) => {
      const res = await execFileSafe(
        process.execPath,
        ["-e", "process.stdout.write(Buffer.alloc(4096, 0x61))"],
        dir,
        1024,
        5000,
      );
      assert.equal(res.ok, false);
      assert.equal(res.code, "GIT_OUTPUT_TOO_LARGE");
    });
  });

  it("qualifies system cmd.exe path strictly without falling back to unqualified executable (Issue #6 / R4-02)", () => {
    const winCmd = "C:\\Windows\\System32\\cmd.exe";
    const altCmd = "D:\\CustomWin\\System32\\cmd.exe";
    assert.equal(
      resolveQualifiedWindowsCmdExe({ COMSPEC: winCmd }, (p) => p === winCmd),
      winCmd,
    );
    assert.equal(
      resolveQualifiedWindowsCmdExe({ ComSpec: altCmd }, (p) => p === altCmd),
      altCmd,
    );
    for (const badComspec of ["cmd.exe", ".\\cmd.exe", "C:\\Tools\\pwsh.exe"]) {
      assert.equal(
        resolveQualifiedWindowsCmdExe(
          { COMSPEC: badComspec, SystemRoot: "C:\\Windows" },
          (p) => p === winCmd,
        ),
        winCmd,
      );
    }
    assert.equal(
      resolveQualifiedWindowsCmdExe(
        { COMSPEC: winCmd, SYSTEMROOT: "C:\\Windows" },
        (p) => p === winCmd,
      ),
      winCmd,
    );
    assert.throws(
      () =>
        resolveQualifiedWindowsCmdExe(
          { COMSPEC: "cmd.exe", SystemRoot: "Windows" },
          () => true,
        ),
      /qualified absolute system cmd\.exe/,
    );
    assert.throws(
      () =>
        resolveQualifiedWindowsCmdExe(
          { COMSPEC: winCmd, SystemRoot: "C:\\Windows" },
          () => false,
        ),
      /qualified absolute system cmd\.exe/,
    );
  });

  it("preserves GIT_OUTPUT_TOO_LARGE across revParseCommit, checkNotShallow, rev-list, and runMergeBase without leaking raw messages (Issue #6 / R4-01)", async () => {
    const sentinel = "SECRET_GIT_OUTPUT_SENTINEL_a1b2c3";
    const expectedMsg = "Git command output exceeded maximum buffer size";
    const sha40A = "a".repeat(40);
    const sha40B = "b".repeat(40);
    const sha40M = "c".repeat(40);

    const makeSequenceRunner = (
      responses: readonly string[],
      failAt: number,
      code: "GIT_OUTPUT_TOO_LARGE" | "GIT_COMMAND_FAILED",
    ): { readonly runner: GitCommandRunner; readonly getCalls: () => number } => {
      let idx = 0;
      return {
        runner: async () => {
          const cur = idx;
          idx += 1;
          if (cur === failAt) {
            return { ok: false, code, message: sentinel };
          }
          const resp = responses[cur];
          if (resp === undefined) {
            throw new Error(`unexpected extra command at index ${cur}`);
          }
          return { ok: true, stdout: Buffer.from(`${resp}\n`, "utf8") };
        },
        getCalls: () => idx,
      };
    };

    const assertTooLarge = (
      res: Awaited<ReturnType<typeof resolveCliRefs>>,
      expectedBase: string | null,
      expectedHead: string | null,
      label: string,
    ): void => {
      assert.equal(res.ok, false, label);
      assert.equal(res.baseCommit, expectedBase, label);
      assert.equal(res.headCommit, expectedHead, label);
      assert.equal(res.diagnostics.length, 1, label);
      assert.equal(res.diagnostics[0]?.code, "GIT_OUTPUT_TOO_LARGE", label);
      assert.equal(res.diagnostics[0]?.message, expectedMsg, label);
      assert.equal(res.diagnostics[0]?.message.includes(sentinel), false, label);
    };

    const cliSteps: ReadonlyArray<{
      readonly label: string;
      readonly failAt: number;
      readonly expectedBase: string | null;
      readonly expectedHead: string | null;
    }> = [
      { label: "cli base rev-parse", failAt: 0, expectedBase: null, expectedHead: null },
      { label: "cli head rev-parse", failAt: 1, expectedBase: sha40A, expectedHead: null },
      { label: "cli checkNotShallow", failAt: 2, expectedBase: sha40A, expectedHead: sha40B },
      { label: "cli merge-base", failAt: 3, expectedBase: sha40A, expectedHead: sha40B },
    ];
    for (const step of cliSteps) {
      const seq = makeSequenceRunner(
        [sha40A, sha40B, "false", sha40M],
        step.failAt,
        "GIT_OUTPUT_TOO_LARGE",
      );
      const res = await resolveCliRefs({
        base: "main",
        head: "feat",
        cwd: process.cwd(),
        commandRunner: seq.runner,
      });
      assert.equal(seq.getCalls(), step.failAt + 1, step.label);
      assertTooLarge(res, step.expectedBase, step.expectedHead, step.label);
    }

    const actionMergeSteps = [
      { label: "action rev-list", failAt: 0 },
      { label: "action merge parentCheck", failAt: 1 },
      { label: "action merge eventHeadCheck", failAt: 2 },
      { label: "action merge headCheck", failAt: 3 },
    ] as const;
    for (const step of actionMergeSteps) {
      const seq = makeSequenceRunner(
        [`${sha40M} ${sha40A} ${sha40B}`, sha40A, sha40B, sha40M],
        step.failAt,
        "GIT_OUTPUT_TOO_LARGE",
      );
      const res = await resolveActionRefs({
        eventBaseSha: sha40A,
        eventHeadSha: sha40B,
        cwd: process.cwd(),
        commandRunner: seq.runner,
      });
      assert.equal(seq.getCalls(), step.failAt + 1, step.label);
      assertTooLarge(res, null, null, step.label);
    }

    const actionFallbackSteps = [
      { label: "action fallback checkNotShallow", failAt: 1 },
      { label: "action fallback baseExists", failAt: 2 },
      { label: "action fallback headExists", failAt: 3 },
      { label: "action fallback runMergeBase", failAt: 4 },
    ] as const;
    for (const step of actionFallbackSteps) {
      const seq = makeSequenceRunner(
        [sha40B, "false", sha40A, sha40B, sha40M],
        step.failAt,
        "GIT_OUTPUT_TOO_LARGE",
      );
      const res = await resolveActionRefs({
        eventBaseSha: sha40A,
        eventHeadSha: sha40B,
        cwd: process.cwd(),
        commandRunner: seq.runner,
      });
      assert.equal(seq.getCalls(), step.failAt + 1, step.label);
      assertTooLarge(res, null, null, step.label);
    }

    // Positive controls: GIT_COMMAND_FAILED still maps to contextual fallback codes without leaking sentinel.
    const cliRefFailSeq = makeSequenceRunner([], 0, "GIT_COMMAND_FAILED");
    const cliRefFail = await resolveCliRefs({
      base: "main",
      head: "feat",
      cwd: process.cwd(),
      commandRunner: cliRefFailSeq.runner,
    });
    assert.equal(cliRefFail.ok, false);
    assert.equal(cliRefFail.diagnostics[0]?.code, "GIT_REF_NOT_FOUND");
    assert.equal(cliRefFail.diagnostics[0]?.message.includes(sentinel), false);

    const cliMergeFailSeq = makeSequenceRunner(
      [sha40A, sha40B, "false"],
      3,
      "GIT_COMMAND_FAILED",
    );
    const cliMergeFail = await resolveCliRefs({
      base: "main",
      head: "feat",
      cwd: process.cwd(),
      commandRunner: cliMergeFailSeq.runner,
    });
    assert.equal(cliMergeFail.ok, false);
    assert.equal(cliMergeFail.diagnostics[0]?.code, "GIT_MERGE_BASE_FAILED");
    assert.equal(cliMergeFail.diagnostics[0]?.message.includes(sentinel), false);

    const actionRefFailSeq = makeSequenceRunner(
      [sha40B, "false"],
      2,
      "GIT_COMMAND_FAILED",
    );
    const actionRefFail = await resolveActionRefs({
      eventBaseSha: sha40A,
      eventHeadSha: sha40B,
      cwd: process.cwd(),
      commandRunner: actionRefFailSeq.runner,
    });
    assert.equal(actionRefFail.ok, false);
    assert.equal(actionRefFail.diagnostics[0]?.code, "GIT_SHALLOW_CHECKOUT");
    assert.equal(actionRefFail.diagnostics[0]?.message.includes(sentinel), false);
  });
});

describe("T-GIT-02: casing ambiguity, node_modules, encoding, and NUL hardening", () => {
  it("flags non-canonical casing, same-commit file & parent-dir case collisions, and ignores NODE_MODULES case-insensitively", async () => {
    await withTempRepo(async (dir) => {
      const base = commitTree(dir, git(dir, ["mktree"], ""), [], "empty");

      const appUpperTree = makeTree(dir, [
        { mode: "100644", type: "blob", oid: hashBlob(dir, '{"name":"upper"}'), name: "package.json" },
      ]);
      const appLowerTree = makeTree(dir, [
        { mode: "100644", type: "blob", oid: hashBlob(dir, '{"name":"lower"}'), name: "package.json" },
      ]);
      const packagesTree = makeTree(dir, [
        { mode: "040000", type: "tree", oid: appUpperTree, name: "App" },
        { mode: "040000", type: "tree", oid: appLowerTree, name: "app" },
        {
          mode: "040000",
          type: "tree",
          oid: makeTree(dir, [
            {
              mode: "040000",
              type: "tree",
              oid: makeTree(dir, [
                {
                  mode: "100644",
                  type: "blob",
                  oid: hashBlob(dir, '{"lockfileVersion":3,"packages":{}}'),
                  name: "package-lock.json",
                },
              ]),
              name: "pkg",
            },
          ]),
          name: "Node_Modules",
        },
      ]);
      const nodeModulesRootTree = makeTree(dir, [
        { mode: "100644", type: "blob", oid: hashBlob(dir, '{"name":"nm"}'), name: "package.json" },
      ]);
      const headTree = makeTree(dir, [
        { mode: "100644", type: "blob", oid: hashBlob(dir, "{}"), name: "PACKAGE-LOCK.JSON" },
        { mode: "100644", type: "blob", oid: hashBlob(dir, "ignore-scripts=true\n"), name: ".NPMRC" },
        { mode: "100644", type: "blob", oid: hashBlob(dir, "{}"), name: "pnpm-workspace.yaml" },
        { mode: "100644", type: "blob", oid: hashBlob(dir, "{}"), name: "Pnpm-Workspace.yaml" },
        { mode: "040000", type: "tree", oid: packagesTree, name: "packages" },
        { mode: "040000", type: "tree", oid: nodeModulesRootTree, name: "NODE_MODULES" },
      ]);
      const head = commitTree(dir, headTree, [base], "collisions");

      const result = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        cwd: dir,
      });

      assert.equal(result.targets.length, 0);
      const flagged = result.diagnostics
        .filter((d) => d.code === "GIT_AMBIGUOUS_PATH_CASING")
        .map((d) => d.file)
        .sort();
      assert.deepEqual(flagged, [
        ".NPMRC",
        "PACKAGE-LOCK.JSON",
        "Pnpm-Workspace.yaml",
        "packages/App/package.json",
        "packages/app/package.json",
        "pnpm-workspace.yaml",
      ]);
      assert.equal(
        result.files.some((f) => f.path.toLowerCase().includes("node_modules")),
        false,
      );
    });
  });

  it("does not allow ignorePaths on one colliding sibling to suppress GIT_AMBIGUOUS_PATH_CASING", async () => {
    await withTempRepo(async (dir) => {
      const base = commitTree(dir, git(dir, ["mktree"], ""), [], "empty");
      const headTree = makeTree(dir, [
        { mode: "100644", type: "blob", oid: hashBlob(dir, '{"lockfileVersion":3,"packages":{}}'), name: "package-lock.json" },
        { mode: "100644", type: "blob", oid: hashBlob(dir, '{"lockfileVersion":3,"packages":{}}'), name: "Package-Lock.json" },
      ]);
      const head = commitTree(dir, headTree, [base], "partial ignore collision");

      const result = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        ignorePaths: ["Package-Lock.json"],
        cwd: dir,
      });

      assert.equal(result.ignoredFileCount, 0);
      assert.equal(result.targets.length, 0);
      assert.deepEqual(
        result.diagnostics.map((d) => [d.code, d.file]),
        [
          ["GIT_AMBIGUOUS_PATH_CASING", "Package-Lock.json"],
          ["GIT_AMBIGUOUS_PATH_CASING", "package-lock.json"],
        ],
      );
    });
  });

  it("rejects NUL bytes and invalid UTF-8 (0xFF and truncated multibyte) in blobs", async () => {
    await withTempRepo(async (dir) => {
      const base = commitTree(dir, git(dir, ["mktree"], ""), [], "empty");
      const headTree = makeTree(dir, [
        { mode: "100644", type: "blob", oid: hashBlob(dir, Buffer.from([0x7b, 0x00, 0x7d])), name: "package.json" },
        { mode: "100644", type: "blob", oid: hashBlob(dir, Buffer.from([0x61, 0xff, 0x62])), name: ".npmrc" },
        { mode: "100644", type: "blob", oid: hashBlob(dir, Buffer.from([0xe2, 0x82])), name: "pnpm-workspace.yaml" },
      ]);
      const head = commitTree(dir, headTree, [base], "bad blobs");

      const result = await discoverAndReadTargets({
        baseCommit: base,
        headCommit: head,
        cwd: dir,
      });

      assert.equal(result.targets.length, 0);
      const byFile = new Map(result.diagnostics.map((d) => [d.file, d.code]));
      assert.equal(byFile.get("package.json"), "BLOB_CONTAINS_NUL");
      assert.equal(byFile.get(".npmrc"), "BLOB_INVALID_UTF8");
      assert.equal(byFile.get("pnpm-workspace.yaml"), "BLOB_INVALID_UTF8");
    });
  });

  it("rejects literal backslash target paths before ignorePaths while preserving slash-delimited node_modules exclusion (P1-04, NEW-03)", async () => {
    const oid = "d".repeat(40);
    const runner: GitCommandRunner = async (args) => {
      if (args.includes("diff")) {
        return {
          ok: true,
          stdout: Buffer.from(
            [
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0ignored\\prod/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0node_modules\\vendor/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0NODE_MODULES/vendor\\pkg/package.json\0`,
            ].join(""),
            "utf8",
          ),
        };
      }
      throw new Error("blob read must not occur for unsafe backslash or excluded node_modules path");
    };

    const res = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      ignorePaths: ["ignored/**"],
      cwd: process.cwd(),
      commandRunner: runner,
    });
    assert.equal(res.ignoredFileCount, 0);
    assert.equal(res.targets.length, 0);
    assert.deepEqual(
      res.diagnostics.map((d) => [d.code, d.file]),
      [
        ["GIT_UNSAFE_PATH", "ignored\\prod/package.json"],
        ["GIT_UNSAFE_PATH", "node_modules\\vendor/package.json"],
      ],
    );
  });
  it("detects contextual Unicode case collisions and preserves non-ASCII node_modules lookalikes", async () => {
    const oid = "e".repeat(40);
    const runner: GitCommandRunner = async (args) => {
      if (args.includes("diff")) {
        return {
          ok: true,
          stdout: Buffer.from(
            [
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0A\u03A3/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0a\u03C3/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0\u00DF/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0SS/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0caf\u00E9/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0cafe\u0301/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid} A\0node_module\u017F/package.json\0`,
            ].join(""),
            "utf8",
          ),
        };
      }
      if (args.includes("-s")) {
        return { ok: true, stdout: Buffer.from("2\n", "utf8") };
      }
      if (args.includes("blob")) {
        return { ok: true, stdout: Buffer.from("{}", "utf8") };
      }
      throw new Error(`unexpected args: ${args.join(" ")}`);
    };

    const res = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      cwd: process.cwd(),
      commandRunner: runner,
    });

    assert.equal(res.targets.length, 1);
    assert.equal(res.targets[0]?.path, "node_module\u017F/package.json");
    assert.deepEqual(
      res.diagnostics.map((d) => [d.code, d.file]),
      [
        ["GIT_AMBIGUOUS_PATH_CASING", "A\u03A3/package.json"],
        ["GIT_AMBIGUOUS_PATH_CASING", "SS/package.json"],
        ["GIT_AMBIGUOUS_PATH_CASING", "a\u03C3/package.json"],
        ["GIT_AMBIGUOUS_PATH_CASING", "cafe\u0301/package.json"],
        ["GIT_AMBIGUOUS_PATH_CASING", "caf\u00E9/package.json"],
        ["GIT_AMBIGUOUS_PATH_CASING", "\u00DF/package.json"],
      ],
    );
  });
});

describe("T-DOS-01: 5 Git boundary tests (05-plan.md §5.1)", () => {
  it("MAX_FILE_BYTES: exact 26_214_400 B passes, 26_214_401 B fails with LIMIT_FILE_TOO_LARGE", async () => {
    await withTempRepo(async (dir) => {
      const base = commitTree(dir, git(dir, ["mktree"], ""), [], "empty");

      const okOid = hashBlob(dir, Buffer.alloc(MAX_FILE_BYTES, 0x61));
      const okHead = commitTree(
        dir,
        makeTree(dir, [{ mode: "100644", type: "blob", oid: okOid, name: "package-lock.json" }]),
        [base],
        "exact limit",
      );
      const okRes = await discoverAndReadTargets({ baseCommit: base, headCommit: okHead, cwd: dir });
      assert.deepEqual(okRes.diagnostics, []);
      assert.equal(okRes.targets[0]?.headText?.length, MAX_FILE_BYTES);

      const overOid = hashBlob(dir, Buffer.alloc(MAX_FILE_BYTES + 1, 0x61));
      const overHead = commitTree(
        dir,
        makeTree(dir, [{ mode: "100644", type: "blob", oid: overOid, name: "package-lock.json" }]),
        [base],
        "over limit",
      );
      const overRes = await discoverAndReadTargets({ baseCommit: base, headCommit: overHead, cwd: dir });
      assert.equal(overRes.targets.length, 0);
      assert.equal(overRes.diagnostics[0]?.code, "LIMIT_FILE_TOO_LARGE");
    });
  });

  it("MAX_TOTAL_BYTES: 24 MiB + 24 MiB + 16 MiB passes, +1 B stops deterministically with uninspectedFileCount (P2-02)", async () => {
    await withTempRepo(async (dir) => {
      const base = commitTree(dir, git(dir, ["mktree"], ""), [], "empty");
      const m24 = 24 * 1024 * 1024;
      const m16 = 16 * 1024 * 1024;
      assert.equal(m24 + m24 + m16, MAX_TOTAL_BYTES);

      const oid24 = hashBlob(dir, Buffer.alloc(m24, 0x61));
      const oid16 = hashBlob(dir, Buffer.alloc(m16, 0x62));
      const oid16Plus1 = hashBlob(dir, Buffer.alloc(m16 + 1, 0x62));

      const okHead = commitTree(
        dir,
        makeTree(dir, [
          { mode: "100644", type: "blob", oid: oid24, name: "package-lock.json" },
          { mode: "100644", type: "blob", oid: oid24, name: "pnpm-lock.yaml" },
          { mode: "100644", type: "blob", oid: oid16, name: "package.json" },
        ]),
        [base],
        "exact total",
      );
      const okRes = await discoverAndReadTargets({ baseCommit: base, headCommit: okHead, cwd: dir });
      assert.deepEqual(okRes.diagnostics, []);
      assert.equal(okRes.targets.length, 3);
      assert.equal(okRes.uninspectedFileCount, 0);

      const overHead = commitTree(
        dir,
        makeTree(dir, [
          { mode: "100644", type: "blob", oid: oid24, name: "package-lock.json" },
          { mode: "100644", type: "blob", oid: oid24, name: "pnpm-lock.yaml" },
          { mode: "100644", type: "blob", oid: oid16Plus1, name: "package.json" },
        ]),
        [base],
        "over total",
      );
      const overRes = await discoverAndReadTargets({ baseCommit: base, headCommit: overHead, cwd: dir });
      assert.equal(overRes.targets.length, 2);
      assert.equal(overRes.uninspectedFileCount, 1);
      assert.equal(overRes.diagnostics.length, 1);
      assert.equal(overRes.diagnostics[0]?.code, "LIMIT_AGGREGATE_EXCEEDED");
    });

    // Verify 4th tiny file (2 B) is NOT acquired after 3rd file breaches MAX_TOTAL_BYTES
    const m25 = 25 * 1024 * 1024;
    const m24 = 24 * 1024 * 1024;
    const m16 = 16 * 1024 * 1024;
    const oid1 = "1".repeat(40);
    const oid2 = "2".repeat(40);
    const oid3 = "3".repeat(40);
    const oid4 = "4".repeat(40);
    const calls: string[] = [];
    const runner: GitCommandRunner = async (args) => {
      calls.push(args.join(" "));
      if (args.includes("diff")) {
        return {
          ok: true,
          stdout: Buffer.from(
            [
              `:000000 100644 ${"0".repeat(40)} ${oid1} A\0a/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid2} A\0b/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid3} A\0c/package.json\0`,
              `:000000 100644 ${"0".repeat(40)} ${oid4} A\0d/package.json\0`,
            ].join(""),
            "utf8",
          ),
        };
      }
      if (args.includes("-s")) {
        const oid = args[args.length - 1]!;
        const size = oid === oid1 ? m25 : oid === oid2 ? m24 : oid === oid3 ? m16 : 2;
        return { ok: true, stdout: Buffer.from(`${size}\n`, "utf8") };
      }
      if (args.includes("blob")) {
        const oid = args[args.length - 1]!;
        const size = oid === oid1 ? m25 : oid === oid2 ? m24 : oid === oid3 ? m16 : 2;
        return { ok: true, stdout: Buffer.alloc(size, 0x61) };
      }
      throw new Error(`unexpected args: ${args.join(" ")}`);
    };
    const res4 = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      cwd: process.cwd(),
      commandRunner: runner,
    });
    assert.equal(res4.targets.length, 2);
    assert.equal(res4.uninspectedFileCount, 2);
    assert.equal(res4.diagnostics.length, 1);
    assert.equal(res4.diagnostics[0]?.code, "LIMIT_AGGREGATE_EXCEEDED");
    assert.match(res4.diagnostics[0]?.message ?? "", /2 remaining/);
    assert.equal(calls.some((c) => c.includes(`cat-file blob ${oid3}`)), false);
    assert.equal(calls.some((c) => c.includes(oid4)), false);
  });

  it("MAX_LOCKFILES: exact 50 pass, 51 reports 1 uninspected, 53 reports 3 uninspected (P2-02, P3-04, NEW-06)", async () => {
    const buildRunner = (count: number): GitCommandRunner => {
      const zero = "0".repeat(40);
      const diffText = Array.from({ length: count }, (_, i) => {
        const oid = (i + 1).toString(16).padStart(40, "0");
        return `:000000 100644 ${zero} ${oid} A\0pkg-${String(i).padStart(3, "0")}/package-lock.json\0`;
      }).join("");
      return async (args) => {
        if (args.includes("diff")) return { ok: true, stdout: Buffer.from(diffText, "utf8") };
        if (args.includes("-s")) return { ok: true, stdout: Buffer.from("2\n", "utf8") };
        if (args.includes("blob")) return { ok: true, stdout: Buffer.from("{}", "utf8") };
        throw new Error(`unexpected args: ${args.join(" ")}`);
      };
    };

    const okRes = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      cwd: process.cwd(),
      commandRunner: buildRunner(MAX_LOCKFILES),
    });
    assert.deepEqual(okRes.diagnostics, []);
    assert.equal(okRes.targets.length, MAX_LOCKFILES);
    assert.equal(okRes.uninspectedFileCount, 0);

    const overOne = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      cwd: process.cwd(),
      commandRunner: buildRunner(MAX_LOCKFILES + 1),
    });
    assert.equal(overOne.targets.length, MAX_LOCKFILES);
    assert.equal(overOne.files.length, MAX_LOCKFILES);
    assert.equal(overOne.uninspectedFileCount, 1);
    assert.equal(overOne.diagnostics.length, 1);
    assert.equal(overOne.diagnostics[0]?.code, "LIMIT_AGGREGATE_EXCEEDED");
    assert.match(overOne.diagnostics[0]?.message ?? "", /1 remaining/);

    const overRes = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      cwd: process.cwd(),
      commandRunner: buildRunner(MAX_LOCKFILES + 3),
    });
    assert.equal(overRes.targets.length, MAX_LOCKFILES);
    assert.equal(overRes.files.length, MAX_LOCKFILES);
    assert.equal(overRes.uninspectedFileCount, 3);
    assert.equal(overRes.diagnostics.length, 1);
    assert.equal(overRes.diagnostics[0]?.code, "LIMIT_AGGREGATE_EXCEEDED");
    assert.match(overRes.diagnostics[0]?.message ?? "", /3 remaining/);
  });

  it("MAX_POLICY_FILES: exact 500 pass, 501 reports 500 inspected + 1 uninspected (P2-02, P3-04)", async () => {
    const buildRunner = (count: number): GitCommandRunner => {
      const zero = "0".repeat(40);
      const diffText = Array.from({ length: count }, (_, i) => {
        const oid = (i + 1).toString(16).padStart(40, "0");
        return `:000000 100644 ${zero} ${oid} A\0pkg-${String(i).padStart(4, "0")}/package.json\0`;
      }).join("");
      return async (args) => {
        if (args.includes("diff")) return { ok: true, stdout: Buffer.from(diffText, "utf8") };
        if (args.includes("-s")) return { ok: true, stdout: Buffer.from("2\n", "utf8") };
        if (args.includes("blob")) return { ok: true, stdout: Buffer.from("{}", "utf8") };
        throw new Error(`unexpected args: ${args.join(" ")}`);
      };
    };

    const okRes = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      cwd: process.cwd(),
      commandRunner: buildRunner(MAX_POLICY_FILES),
    });
    assert.deepEqual(okRes.diagnostics, []);
    assert.equal(okRes.targets.length, MAX_POLICY_FILES);
    assert.equal(okRes.uninspectedFileCount, 0);

    const overRes = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      cwd: process.cwd(),
      commandRunner: buildRunner(MAX_POLICY_FILES + 1),
    });
    assert.equal(overRes.targets.length, MAX_POLICY_FILES);
    assert.equal(overRes.files.length, MAX_POLICY_FILES);
    assert.equal(overRes.uninspectedFileCount, 1);
    assert.equal(overRes.diagnostics.length, 1);
    assert.equal(overRes.diagnostics[0]?.code, "LIMIT_AGGREGATE_EXCEEDED");
    assert.match(overRes.diagnostics[0]?.message ?? "", /1 remaining/);
  });

  it("MAX_GIT_TIMEOUT_MS: fast subprocess passes, slow subprocess fails with GIT_TIMEOUT", async () => {
    await withTempRepo(async (dir) => {
      const fast = await execFileSafe(
        process.execPath,
        ["-e", "process.stdout.write('ok')"],
        dir,
        1024,
        2000,
      );
      assert.equal(fast.ok, true);
      assert.equal(fast.stdout.toString("utf8"), "ok");

      const slow = await execFileSafe(
        process.execPath,
        ["-e", "setTimeout(() => process.stdout.write('late'), 2000)"],
        dir,
        1024,
        150,
      );
      assert.equal(slow.ok, false);
      assert.equal(slow.code, "GIT_TIMEOUT");
    });
  });

  it("passes global hardening flags, skips cat-file blob on oversized -s, and detects GIT_BLOB_SIZE_MISMATCH cross-OS (P3-03)", async () => {
    const oid = "c".repeat(40);
    const seenCalls: string[][] = [];
    let reportedSize = String(MAX_FILE_BYTES + 1);
    const runner: GitCommandRunner = async (args) => {
      seenCalls.push([...args]);
      if (args.includes("diff")) {
        return {
          ok: true,
          stdout: Buffer.from(`:000000 100644 ${"0".repeat(40)} ${oid} A\0package-lock.json\0`, "utf8"),
        };
      }
      if (args.includes("-s")) {
        return { ok: true, stdout: Buffer.from(`${reportedSize}\n`, "utf8") };
      }
      if (args.includes("blob")) {
        return { ok: true, stdout: Buffer.from("short", "utf8") };
      }
      throw new Error(`unexpected args: ${args.join(" ")}`);
    };

    const overRes = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: oid,
      cwd: process.cwd(),
      commandRunner: runner,
    });
    assert.equal(overRes.diagnostics[0]?.code, "LIMIT_FILE_TOO_LARGE");
    assert.equal(seenCalls.some((c) => c.includes("blob")), false);
    for (const call of seenCalls) {
      assert.equal(call.includes("--no-lazy-fetch"), true);
      assert.equal(call.includes("--no-replace-objects"), true);
      assert.equal(call.includes("core.fsmonitor=false"), true);
    }
    assert.equal(seenCalls[0]?.includes("--ignore-submodules=none"), true);

    reportedSize = "100";
    const mismatchRes = await discoverAndReadTargets({
      baseCommit: "a".repeat(40),
      headCommit: oid,
      cwd: process.cwd(),
      commandRunner: runner,
    });
    assert.equal(mismatchRes.diagnostics[0]?.code, "GIT_BLOB_SIZE_MISMATCH");

    // Confirm runGitCommand always prepends hardening args even with commandRunner
    const directCalls: string[][] = [];
    await runGitCommand(["status"], process.cwd(), 1024, {
      commandRunner: async (args) => {
        directCalls.push([...args]);
        return { ok: true, stdout: Buffer.alloc(0) };
      },
    });
    assert.deepEqual(directCalls[0], [
      "--no-lazy-fetch",
      "--no-replace-objects",
      "-c",
      "core.fsmonitor=false",
      "status",
    ]);
  });
});
