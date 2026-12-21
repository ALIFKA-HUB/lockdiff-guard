# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `0.1.x` | Yes |

## Reporting a Vulnerability

Please report security vulnerabilities privately through GitHub Security Advisories:

https://github.com/ALIFKA-HUB/lockdiff-guard/security/advisories/new

Do not open public issues for suspected security vulnerabilities. Include reproduction steps, affected version, and minimal synthetic lockfile or policy fixtures where possible.

## Core Security Invariants (`v0.1.0`)

`lockdiff-guard` is designed to evaluate untrusted pull request inputs without executing repository code or making network calls:

- **Zero network and zero HTTP client imports:** Enforced automatically by `npm run verify:deps` and `npm run verify:bundle`. Neither CLI nor `dist/index.js` imports HTTP/network modules.
  Specifically, `scripts/verify-bundle.mjs` enforces:
  - **Built-in module allowlist (`ALLOWED_BUNDLE_MODULES`):** Only the 10 non-network Node built-ins: `"buffer"`, `"node:buffer"`, `"node:child_process"`, `"node:crypto"`, `"node:fs"`, `"node:module"`, `"node:path"`, `"node:process"`, `"node:url"`, and `"process"`.
  - **Metafile output check:** Exactly 1 `metafile.outputs` entry, with every entry in `metafile.outputs[*].imports` present in `ALLOWED_BUNDLE_MODULES`.
  - **Segment-based `metafile.inputs` check:** Every input path must be non-empty and rooted under `src/` or `node_modules/yaml/`. Rejects NUL bytes, backslashes, leading `/`, Windows drive prefixes, empty/`.`/`..` segments, nested `node_modules` segments below approved roots, and `tests`, `test`, or `scripts` directory segments (while allowing filenames such as `src/rules/scripts.ts`).
  - **Syntax and iterative AST check:** Parses with `esbuild.transformSync` (`esm`, `node24`) and walks the AST iteratively via `typescript/sync` (no deep recursion). Requires static allowlisted specifiers for static import/export declarations, `require()`, `__require()`, and `getBuiltinModule()`, and rejects all dynamic `import()` expressions (including static allowlisted specifiers). Scopes the single `import { createRequire as __lockdiffCreateRequire } from "node:module"; const require = __lockdiffCreateRequire(import.meta.url);` banner shim and esbuild's exact canonical `__require` helper (including its single `require.apply(this, arguments)` call). Rejects other `createRequire`/`__lockdiffCreateRequire` references, dynamic loaders, loader `.call()`/`.apply()` invocations, and static-key bracket accesses to `getBuiltinModule`, `createRequire`, `__require`, `__lockdiffCreateRequire`, `fetch`, `require`, `XMLHttpRequest`, `WebSocket`, or `process`/`module`/`Buffer` on `globalThis`/`global`/`window`/`self`.
  - **Forbidden HTTP scan:** Runs `scanSourceForForbiddenHttp` (shared with `scripts/verify-deps.mjs`) on both rebuilt and on-disk bundle text.
  - **Upstream notice retention:** Verifies all 3 required `yaml@2.9.1` ISC copyright/permission notice strings are present verbatim in the bundle.
  - **Machine-path leak check:** Rejects leaked Windows/macOS/Linux path comments, workspace root paths, and user home directory paths.
  - **Deterministic rebuild match:** Rebuilds in memory (`write: false`, supports `--bundle <path>`) and verifies the on-disk bundle matches (strict byte-for-byte on non-Windows; fatal UTF-8 with `\r\n`→`\n` normalization and bare `\r` rejection on Windows).
- **Minimal runtime dependency:** The sole production CLI dependency is `yaml` (pinned at `2.9.1`).
- **Hardened Git acquisition:** Subprocesses run via `execFile` (no shell) with a stripped cross-OS environment (`LC_ALL=C`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_TERMINAL_PROMPT=0`), `--no-lazy-fetch`, `--no-replace-objects`, `-c core.fsmonitor=false`, `--no-ext-diff`, `--no-textconv`, and `--no-renames`. File modes are checked against an allowlist (`000000`, `100644`, `100755`) before delete skips, rejecting symlinks (`120000`) and gitlinks (`160000`). Output decoding uses fatal UTF-8, rejects NUL bytes, checks for case-collision duplicates, and requires Git `>= 2.45.0`. Target blobs are read from the Git object store (`git cat-file`), never from the working tree.
- **Strict bounded parsing:** Enforces file, aggregate byte, file count, timeout, nesting depth, entry count, and scalar byte caps (`src/core/limits.ts`). JSON parsing runs an unescaped duplicate-key pre-scanner before parsing; YAML parsing uses strict single-document CST/AST pre-walking (`schema: 'core'`, `merge: false`, `customTags: []`, `maxAliasCount: 0`, `mapAsMap: true`, with `uniqueKeys: false` on `Composer` to avoid `O(n^2)` checks while enforcing duplicate-key rejection in linear time via `Set` in AST validation). `.npmrc` ingestion uses a strict allowlist from the initial line scan, fails closed on `${ENV_VAR}` interpolation, ambiguous values, or duplicate security keys, and never echoes raw `.npmrc` lines into snapshots or diagnostics.
- **Centralized output sanitization:** Strips ANSI escape sequences, C1 control codes, and Unicode bidirectional control characters; redacts URL userinfo and query parameter values; escapes Markdown literals and workflow annotation characters (`%`, `\r`, `\n`, `:`, `,`); enforces `< 512 KiB` UTF-8 summary cap and up to 10 workflow annotations per level (when more than 10 items exist, 9 items plus 1 overflow summary line; error diagnostics before blocking findings); uses CSPRNG heredoc delimiters for `$GITHUB_OUTPUT`.
- **Fail-closed Action execution:** Requires `GITHUB_EVENT_NAME === "pull_request"`, reads `GITHUB_EVENT_PATH` through a non-symlink bounded reader and `parseSafeJson`, validates non-zero 40-character lowercase hex `base.sha` and `head.sha`, and writes `$GITHUB_STEP_SUMMARY` and `$GITHUB_OUTPUT` using hardened non-symlink `appendFileHardened` with `closeSync` error checking.

## Residual Risks and Offline Limits

- **Host tooling integrity:** `lockdiff-guard` relies on the integrity of the host Node.js runtime and `git` binary.
- **Workflow modification in pull requests:** If a repository does not protect `.github/workflows/` with `CODEOWNERS`, branch protection, and approval gates for fork/first-time contributor workflows, a pull request can modify or bypass the workflow itself.
- **Offline scope:** `lockdiff-guard` inspects lockfile and local policy metadata only. It does not fetch registry packuments, verify npm provenance attestations, or perform CVE vulnerability scanning.

## Release and Artifact Verification

Before releasing or updating consumers, verify dependencies, bundle contents, and artifact integrity:

- Run `npm run verify:deps` and `npm run verify:bundle`.
- Verify the bundled GitHub Action artifact:
  - File: `dist/index.js`
  - Size: `860,985` bytes
  - SHA-256: `dc4f87e636e6a30ea5e7be2995e18fecf3f0888e8bdbd61d388084516059003c`
  - Bundled inputs: `94` files strictly under `src/` and `node_modules/yaml/`
  - Third-party notice: The upstream `yaml@2.9.1` ISC copyright and permission notice is embedded verbatim in the `/*! ... */` header banner of `dist/index.js` (the repository itself remains MIT-licensed in [LICENSE](LICENSE)).
- Pin the GitHub Action by full commit SHA:
  ```yaml
  uses: ALIFKA-HUB/lockdiff-guard@05795ac55e797b64b2bddf86f4508c48cd9c1c01 # v0.1.1
  ```
- Pin companion Actions used in workflows by full commit SHA, for example:
  - `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`
  - `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0`
- For npm package releases, publish via Trusted Publishing with provenance (`npm publish --provenance`) and verify consumers with `npm audit signatures`.
