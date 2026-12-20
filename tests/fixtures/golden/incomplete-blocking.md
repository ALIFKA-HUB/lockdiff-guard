## lockdiff-guard: INCOMPLETE

INCOMPLETE - 1 error diagnostic(s); 1 blocking finding(s) also detected.

- Status: incomplete, Decision: error, Fail-on: high, Exit code: 2
- Commits: 111111111111 -> 222222222222
- Blocking: 1, Warnings: 0, Info: 0, Diagnostic errors: 1, Files: 2

### Offline Scope

- npm v3: npm v3 lockfile metadata \(hasInstallScript, resolved, integrity, bin, inBundle\) is inspected offline; registry packument install scripts are not fetched.
- pnpm v9: pnpm v9.0 lockfile metadata \(resolution, prepare, hasBin, patched, overrides, patchedDependencies\) is inspected offline; registry install scripts and binNames are not observable offline.
- Provenance and CVE: npm provenance attestation checks and CVE vulnerability scanning are not performed offline.

### Suppressions

- Suppressed findings: 0
- Ignored files: 0
- Allow hosts: none
- Ignore rules: none
- Ignore paths: none

### Diagnostics

| Level | Code | File | Entry | Message |
| --- | --- | --- | --- | --- |
| error | PARSE\_YAML\_SYNTAX | pnpm-lock.yaml | n/a | Invalid YAML syntax |

### Findings

| Severity | Rule | File | Subject | Change | Message | Action |
| --- | --- | --- | --- | --- | --- | --- |
| high | LD001 | package-lock.json | esbuild@0.24.1 | absent -> true | Install script flag appeared on existing package | Review the package lifecycle script changes before approving. |

### Scanned Files

| Path | Role | Format | Change |
| --- | --- | --- | --- |
| package-lock.json | lockfile | npm-v3 | diff |
| pnpm-lock.yaml | lockfile | pnpm-v9 | diff |
