# lockdiff-guard

`lockdiff-guard` is a read-only, offline security gatekeeper that diffs lockfiles and local package-manager policy files between two Git commits. It helps pull request reviewers see which structural or policy settings changed, why each change matters, and whether the check passed, blocked, or failed incomplete.

- **Version:** `0.1.1`
- **Supported lockfiles:** `package-lock.json` v3 (`npm-v3`), `pnpm-lock.yaml` v9.0 (`pnpm-v9`)
- **Supported policy files:** `pnpm-workspace.yaml`, `package.json`, `.npmrc`
- **Offline:** zero HTTP client imports and no network calls at runtime
- **Runtimes:** CLI requires Node.js `>= 20`; GitHub Action runs on `node24` (Git `>= 2.45.0` required on host)
- **Runtime dependency:** `yaml` (`2.9.1`) only

## Quick Start (GitHub Action)

Create `.github/workflows/lockdiff-guard.yml`:

```yaml
name: Lockfile Guard
on: pull_request
permissions: { contents: read }
jobs:
  lockdiff:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with: { fetch-depth: 2 }
      - uses: ALIFKA-HUB/lockdiff-guard@05795ac55e797b64b2bddf86f4508c48cd9c1c01 # v0.1.1
```

`05795ac55e797b64b2bddf86f4508c48cd9c1c01` is the full 40-character commit SHA of the `v0.1.1` release tag. Pinning third-party Actions to a full commit SHA prevents tag mutation from changing what executes in CI.

- Use `fetch-depth: 2` with the default `pull_request` merge commit checkout so the Action can verify the two parent commits.
- Use `fetch-depth: 0` if your workflow checks out `github.event.pull_request.head.sha` explicitly instead of the synthetic merge commit.
- Works on fork pull requests with `permissions: { contents: read }`.

## Action Inputs & Outputs

Inputs defined in [action.yml](action.yml):

| Input | Required | Default | Description |
| --- | --- | --- | --- |
| `fail-on` | No | `high` | Minimum severity that fails the check (`critical`, `high`, `medium`, `none`). |
| `allow-hosts` | No | `""` | HTTPS `host[:port]` allowlist entries, newline or comma separated. |
| `ignore-paths` | No | `""` | POSIX globs relative to repo root to ignore, newline or comma separated. |
| `ignore-rules` | No | `""` | Valid `LDxxx` rule IDs to suppress, newline or comma separated. |

Scalar outputs written to `$GITHUB_OUTPUT`:

| Output | Description |
| --- | --- |
| `status` | Scan completeness status (`complete` or `incomplete`). |
| `decision` | Gate decision (`pass`, `block`, or `error`). |
| `blocking-count` | Number of blocking findings after suppression and deduplication. |
| `warning-count` | Number of non-blocking, non-info findings. |
| `diagnostic-count` | Number of error-level diagnostics. |

The Action also writes:

- **Job Summary (`$GITHUB_STEP_SUMMARY`):** sanitized Markdown report capped under `512 KiB` UTF-8 (`Buffer.byteLength`). The decision headline, offline scope, and suppressions sit at the top so truncation never hides them or alters counts or exit decisions.
- **Workflow annotations:** `::error::` and `::warning::` lines capped at up to 10 annotations per level (when more than 10 items exist, 9 items plus 1 overflow summary line). Error-level diagnostics are emitted before blocking findings so scan errors are never pushed out by overflow.

## CLI (`npx lockdiff-guard`)

```sh
npx lockdiff-guard --base origin/main
npx lockdiff-guard --base origin/main --head HEAD --format json --fail-on medium
```

Exact flags from [src/cli.ts](src/cli.ts):

| Flag | Description |
| --- | --- |
| `--base <ref>` | Base git ref to compare against (required). |
| `--head <ref>` | Head git ref to scan (default: `HEAD`). |
| `--no-merge-base` | Diff `base..head` directly without computing merge-base. |
| `--format <text\|markdown\|json>` | Output format (default: `text`). |
| `--fail-on <level>` | `critical\|high\|medium\|none` (default: `high`). |
| `--allow-host <host[:port]>` | Allow HTTPS host change (repeatable). |
| `--ignore-path <glob>` | Ignore POSIX path glob (repeatable). |
| `--ignore-rule <LDxxx>` | Suppress specific rule ID (repeatable). |
| `--version` | Print tool version and exit. |
| `--help` | Print this usage guide and exit. |

Exit codes:

- `0` — `pass` (scan complete, no blocking findings).
- `1` — `block` (scan complete, one or more blocking findings at or above `--fail-on`).
- `2` — `error` (invalid arguments, git error, or incomplete scan; takes precedence over exit `1`).

When `--format json` appears exactly once with a valid value and argument parsing or validation fails, the CLI pre-scans `argv` and still emits a single JSON report (`status: "incomplete"`, `decision: "error"`) to `stdout` with exit code `2`.

Invalid values for `--fail-on`, `--allow-host`, `--ignore-path`, or `--ignore-rule` fail closed with exit code `2`.

## Detection Rules (28 Atomic Rules)

Every rule has one fixed severity (`1 ID = 1 Severity`). Distribution: **2 Critical, 19 High, 6 Medium, 1 Info**.

Evaluation pipeline order:

1. Evaluate all 28 rules to produce candidate findings.
2. Apply explicit suppressions (`--ignore-rule` and HTTPS-only `--allow-host`) before deduplication. Diagnostics are never suppressed.
3. Deduplicate monotonically per `(file, changeKey)` (highest severity wins; ties break against secondary rules `LD020`/`LD022`, then UTF-16 code-unit order; other rule IDs are recorded in `[merged: ...]`).
4. Apply `--fail-on` threshold to compute `blockingCount`, `warningCount`, and `bySeverity`.
5. Apply incomplete precedence: any error-level diagnostic forces `status: "incomplete"`, `decision: "error"`, and exit code `2`.
6. Sort findings, diagnostics, files, and suppressions in deterministic UTF-16 code-unit order across operating systems.

Newly added lockfiles (baseline scans) are evaluated by addition/absolute rules (`LD002`, `LD003`, `LD013`, `LD014`, `LD016`, `LD017`, `LD018`, `LD019`, `LD030`, `LD031`, `LD032`, `LD041`) and policy rules (`LD004`–`LD009`, `LD014`, `LD015`, `LD018`). Deleted lockfiles are recorded as `deleted` without failing the scan; deleted policy files are compared against an empty head policy so removals of protective settings still trigger `LD007`, `LD008`, or `LD009`.

`--allow-host` only accepts canonical exact `hostname[:port]` values without wildcards and only suppresses **HTTPS** targets on four rules:

- `LD010` (npm v3 resolved host change, HTTPS only)
- `LD011` (pnpm v9.0 registry-to-tarball change, HTTPS only; single HTTPS host for ambiguous groups)
- `LD015` (`.npmrc` registry addition or change, HTTPS only; removals are not host-suppressed)
- `LD016` (new non-registry tarball URL, HTTPS only and not git-hosted; git sources are never suppressed by `--allow-host`)

| Rule | Severity | Scope | Trigger |
| --- | --- | --- | --- |
| `LD001` | High | `npm-v3` | `hasInstallScript` changed from absent or `false` to `true` on an existing package (or count increased in an ambiguous group). |
| `LD002` | Medium | `npm-v3` | Newly added package declares `hasInstallScript: true`. |
| `LD003` | High | `pnpm-v9` | Added or modified git/tarball package declares `prepare: true` (or count increased in an ambiguous group). |
| `LD004` | High | `pnpm-workspace`, `package-json` | Boolean entry added as `true` or changed from `false` to `true` in `allowBuilds` (`pnpm-workspace.yaml`; entries added as `false` do not trigger), or entry added to `onlyBuiltDependencies` (`pnpm-workspace.yaml`) or `pnpm.onlyBuiltDependencies` (`package.json`). |
| `LD005` | High | `package-json` | Boolean entry added as `true` or changed from `false` to `true` in `allowScripts` (entries set to `false` do not trigger; entries not pinned to exact semver `pkg@x.y.z` — with optional leading `v`, prerelease, or build metadata — are flagged as `true (unpinned)`). |
| `LD006` | Critical | `pnpm-workspace` | `dangerouslyAllowAllBuilds` changed from absent or `false` to `true`. |
| `LD007` | High | `npmrc` | `ignore-scripts` changed from `true` to `false`, removed (including file deletion), or explicitly set to `false`. |
| `LD008` | High | `pnpm-workspace` | Entry added to `trustPolicyExclude`, or `trustPolicy` removed or changed from `no-downgrade`. |
| `LD009` | Medium | `pnpm-workspace` | Positive `minimumReleaseAge` removed (including file deletion) or lowered. |
| `LD010` | High | `npm-v3` | Resolved `host:port` changed on an existing package (or a new host appeared in an ambiguous group). HTTPS `--allow-host` eligible. |
| `LD011` | High | `pnpm-v9` | Source changed from `registry` to `tarball` (or tarball count increased in an ambiguous group). HTTPS `--allow-host` eligible. |
| `LD012` | High | `npm-v3`, `pnpm-v9` | Source changed from `registry` to `git` (or git source count increased in an ambiguous group). |
| `LD013` | Critical | `npm-v3`, `pnpm-v9` | Local package path escapes repository boundaries (`unsafe_escape`). |
| `LD014` | High | `npm-v3`, `pnpm-v9`, `npmrc` | Added or changed package resolved URL or `.npmrc` registry URL uses insecure `http://`. |
| `LD015` | High | `npmrc` | Default or scoped registry added (other than default `https://registry.npmjs.org/`), changed, or custom registry removed. HTTPS `--allow-host` eligible for additions/changes. |
| `LD016` | Medium | `npm-v3`, `pnpm-v9` | Newly added package resolves from a git source or non-registry tarball URL. HTTPS `--allow-host` eligible for non-git tarballs only. |
| `LD017` | Medium | `npm-v3`, `pnpm-v9` | `inBundle: true` or `patched: true` introduced or increased, including pnpm peer snapshot aggregations. |
| `LD018` | High | `pnpm-v9`, `pnpm-workspace`, `package-json` | Entry added or changed in `overrides`, `pnpm.overrides`, `patchedDependencies`, or `pnpm.patchedDependencies` (including patch `path` or `hash`). `npm-v3` lockfiles do not carry top-level `overrides` or `patchedDependencies`. |
| `LD019` | High | `npm-v3`, `pnpm-v9` | Same-host/same-version `pathQuery` change, registry tarball package-name mismatch, `npm-v3` standard registry tarball switched to non-registry tarball (or non-registry tarball count increased in an ambiguous group), or git repository target changed. |
| `LD020` | High | `npm-v3`, `pnpm-v9` | Existing package integrity hash set was removed or emptied. |
| `LD021` | High | `npm-v3`, `pnpm-v9` | Existing package integrity downgraded from a digest set containing `sha512` to `sha1` only. |
| `LD022` | High | `npm-v3`, `pnpm-v9` | Two non-empty integrity hash sets compare as `changed` while canonical package name, version, source kind, and canonical URL remain identical (including registry packages where both URLs are absent), excluding complete removal/emptying (`LD020`), `sha512`-to-`sha1`-only downgrade (`LD021`), and weak-append-only updates where a digest set containing `sha512` keeps all strong (`sha512`/`sha384`/`sha256`) and prior `sha1` digests identical and only appends `sha1` digest(s). |
| `LD023` | High | `npm-v3`, `pnpm-v9` | External source (`registry`, `tarball`, or `git`) changed to a within-repo local directory source (or directory count increased in an ambiguous group). |
| `LD030` | Medium | `npm-v3` | Package introduces `bin` command(s), changes target path(s), or increases `bin` command count in an ambiguous group. |
| `LD031` | Medium | `pnpm-v9` | Package introduces `hasBin: true` (or `hasBin` count increased in an ambiguous group). |
| `LD032` | High | `pnpm-v9` | Newly added package uses `binary` resolution source, existing package switches from absent or non-`binary` source to `binary` (unchanged existing `binary` resolutions do not trigger), or `binary` count increases in an ambiguous group. |
| `LD040` | High | `npm-v3` | Effective package name changed on the same exact install-path locator. |
| `LD041` | Info | `npm-v3` | Newly added package has an explicit name that differs from the name derived from its install path (alias). |

## Offline Scope & Resource Limits

`lockdiff-guard` reports these offline boundaries in every scan output:

- **npm v3:** npm v3 lockfile metadata (`hasInstallScript`, `resolved`, `integrity`, `bin`, `inBundle`) is inspected offline; registry packument install scripts are not fetched.
- **pnpm v9:** pnpm v9.0 lockfile metadata (`resolution`, `prepare`, `hasBin`, `patched`, `overrides`, `patchedDependencies`) is inspected offline; registry install scripts and `binNames` are not observable offline.
- **Provenance and CVE:** npm provenance attestation checks and CVE vulnerability scanning are not performed offline.

Numeric resource caps enforced in [src/core/limits.ts](src/core/limits.ts):

| Limit Constant | Value | Purpose |
| --- | --- | --- |
| `MAX_FILE_BYTES` | `26,214,400` (25 MiB) | Maximum size per blob read from Git object store or event payload. |
| `MAX_TOTAL_BYTES` | `67,108,864` (64 MiB) | Aggregate byte budget across all target blobs in a single scan. |
| `MAX_LOCKFILES` | `50` | Maximum lockfiles inspected per scan. |
| `MAX_POLICY_FILES` | `500` | Maximum policy files inspected per scan. |
| `MAX_GIT_TIMEOUT_MS` | `10,000` (10 s) | Timeout per Git subprocess invocation. |
| `MAX_DEPTH` | `64` | Maximum JSON/YAML nesting depth. |
| `MAX_ENTRIES` | `100,000` | Maximum collection entries parsed per document. |
| `MAX_SCALAR_BYTES` | `1,048,576` (1 MiB) | Maximum UTF-8 byte length per parsed scalar or input string. |

Exceeding any limit produces an error-level diagnostic (`status: "incomplete"`, `decision: "error"`, exit code `2`) rather than silently truncating analysis.

## Workflow Security (TCB)

The GitHub Action only accepts `GITHUB_EVENT_NAME === "pull_request"`. Running it on `pull_request_target` fails closed immediately with `ACTION_INVALID_EVENT` and exit code `2` so untrusted fork code is never combined with privileged tokens or secrets.

Because a pull request can propose changes to workflow files themselves, treat `.github/workflows/` as part of your trusted computing base (TCB):

- Protect `.github/workflows/` with `CODEOWNERS` and required code-owner reviews.
- Enforce branch protection rules on your default branch.
- Require maintainer approval before running workflows from first-time contributors.
- Pin `actions/checkout` and `ALIFKA-HUB/lockdiff-guard` to full 40-character commit SHAs.

## Example Output

Terminal (`--format text`, from [tests/fixtures/golden/block.txt](tests/fixtures/golden/block.txt)):

```text
lockdiff-guard: BLOCKED
2 blocking finding(s); 1 warning(s), 1 info.
Commits: 111111111111 -> 222222222222
Files: 3 (1 lockfile, 1 policy, 1 ignored)

Findings (4)
[CRITICAL] LD006 dangerouslyAllowAllBuilds
  File: pnpm-workspace.yaml
  Entry: dangerouslyAllowAllBuilds
  Change: false -> true
  Why: dangerouslyAllowAllBuilds enabled in pnpm-workspace.yaml
  Action: Remove dangerouslyAllowAllBuilds or explicitly allowlist only
          required build packages.
[HIGH] LD001 esbuild@0.24.1
  File: package-lock.json
  Entry: node_modules/esbuild
  Change: absent -> true
  Why: Install script flag appeared on existing package
  Action: Review the package lifecycle script changes before approving.
[MEDIUM] LD002 sharp@0.33.5
  File: package-lock.json
  Entry: node_modules/sharp
  Change: (none) -> true
  Why: Newly added package declares an install script flag
  Action: Verify whether this new package requires install scripts to execute.
[INFO] LD041 json-stable-stringify
  File: package-lock.json
  Entry: node_modules/fast-json
  Change: fast-json -> json-stable-stringify
  Why: Package alias detected: install path name "fast-json" resolves to
       explicit name "json-stable-stringify".
  Action: Informational: verify that the package alias is intentional.

Offline scope
- npm v3: npm v3 lockfile metadata (hasInstallScript, resolved, integrity, bin,
  inBundle) is inspected offline; registry packument install scripts are not
  fetched.
- pnpm v9: pnpm v9.0 lockfile metadata (resolution, prepare, hasBin, patched,
  overrides, patchedDependencies) is inspected offline; registry install
  scripts and binNames are not observable offline.
- Provenance/CVE: npm provenance attestation checks and CVE vulnerability
  scanning are not performed offline.

Suppressions
  Suppressed findings: 2
  Ignored files: 1
  Allow hosts: packages.internal.example:443
  Ignore rules: LD030
  Ignore paths: fixtures/**

Exit code: 1 (block, status: complete, fail-on: high)
```

Job Summary (`--format markdown`, from [tests/fixtures/golden/block.md](tests/fixtures/golden/block.md)):

```markdown
## lockdiff-guard: BLOCKED

2 blocking finding(s); 1 warning(s), 1 info.

- Status: complete, Decision: block, Fail-on: high, Exit code: 1
- Commits: 111111111111 -> 222222222222
- Blocking: 2, Warnings: 1, Info: 1, Diagnostic errors: 0, Files: 3

### Offline Scope

- npm v3: npm v3 lockfile metadata \(hasInstallScript, resolved, integrity, bin, inBundle\) is inspected offline; registry packument install scripts are not fetched.
- pnpm v9: pnpm v9.0 lockfile metadata \(resolution, prepare, hasBin, patched, overrides, patchedDependencies\) is inspected offline; registry install scripts and binNames are not observable offline.
- Provenance and CVE: npm provenance attestation checks and CVE vulnerability scanning are not performed offline.

### Suppressions

- Suppressed findings: 2
- Ignored files: 1
- Allow hosts: packages.internal.example:443
- Ignore rules: LD030
- Ignore paths: fixtures/\*\*

### Findings

| Severity | Rule | File | Subject | Change | Message | Action |
| --- | --- | --- | --- | --- | --- | --- |
| critical | LD006 | pnpm-workspace.yaml | dangerouslyAllowAllBuilds | false -> true | dangerouslyAllowAllBuilds enabled in pnpm-workspace.yaml | Remove dangerouslyAllowAllBuilds or explicitly allowlist only required build packages. |
| high | LD001 | package-lock.json | esbuild@0.24.1 | absent -> true | Install script flag appeared on existing package | Review the package lifecycle script changes before approving. |
| medium | LD002 | package-lock.json | sharp@0.33.5 | (none) -> true | Newly added package declares an install script flag | Verify whether this new package requires install scripts to execute. |
| info | LD041 | package-lock.json | json-stable-stringify | fast-json -> json-stable-stringify | Package alias detected: install path name "fast-json" resolves to explicit name "json-stable-stringify". | Informational: verify that the package alias is intentional. |

### Scanned Files

| Path | Role | Format | Change |
| --- | --- | --- | --- |
| fixtures/package-lock.json | lockfile | npm-v3 | ignored |
| package-lock.json | lockfile | npm-v3 | diff |
| pnpm-workspace.yaml | policy | pnpm-workspace | diff |
```

## Performance

Measured across 3 isolated runs with `npm run bench` (`node scripts/bench.mjs`) on Windows (`win32`/`x64`), Node.js `v26.3.0`. Each scenario runs in a cold isolated subprocess with no warmup; wall-clock time is measured strictly around `runScan(...)`, and `maxRSS` is `process.resourceUsage().maxRSS` (KiB ÷ 1024 → MiB), covering that worker process's peak RSS including fixture generation, parsing, and scanning.

| Scenario | Entries per File | Changed | Budget (Time / maxRSS) | Observed Time (3 runs) | Observed maxRSS (3 runs) | Status | Decision | DiagErr | Findings | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `package-lock.json` v3 | 5,000 | 200 | `< 1,000 ms` / `< 150 MiB` | `188.2–210.3 ms` | `83.0–85.9 MiB` | `complete` | `block` | `0` | `40` | **PASS** |
| `pnpm-lock.yaml` v9.0 | 5,000 `packages` + 5,000 `snapshots` (10,000 YAML entries) | 200 | `< 2,000 ms` / `< 256 MiB` | `1,566.8–1,798.7 ms` | `188.4–189.5 MiB` | `complete` | `block` | `0` | `40` | **PASS** |

The `pnpm-lock.yaml` v9.0 budget (`< 2,000 ms` / `< 256 MiB`) aligns with [docs/planning/02-design.md](docs/planning/02-design.md) §1 and reflects strict single-document CST/AST anti-DoS validation in `parseSafeYaml` across both base and head files. Run `npm run bench -- --assert` to enforce both the time/`maxRSS` budgets and scan correctness (`status === "complete"`, `diagnosticErrorCount === 0`, `decision === "block"`, `findings === 40`).

CI validates the test suite and bundle gates on Node.js `20`, `22`, and `24` across Ubuntu and Windows; the benchmark measurements above were captured locally on Node.js `v26.3.0` (Windows `win32`/`x64`).

## Bundled Action Artifact

- **File:** `dist/index.js`
- **Size:** `860,985` bytes
- **SHA-256:** `dc4f87e636e6a30ea5e7be2995e18fecf3f0888e8bdbd61d388084516059003c`
- **Inputs:** `94` files strictly under `src/` and `node_modules/yaml/`
- **Third-party notice:** The upstream `yaml@2.9.1` ISC copyright and permission notice is embedded verbatim in the `/*! ... */` header banner of `dist/index.js`. The repository itself remains MIT-licensed in [LICENSE](LICENSE).

## Links

- Security policy and vulnerability reporting: [SECURITY.md](SECURITY.md)
- Contributing and development workflow: [CONTRIBUTING.md](CONTRIBUTING.md)
- License (MIT): [LICENSE](LICENSE)
