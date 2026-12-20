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
