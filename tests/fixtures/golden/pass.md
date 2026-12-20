## lockdiff-guard: PASSED

No risky structural or policy changes found.

- Status: complete, Decision: pass, Fail-on: high, Exit code: 0
- Commits: 111111111111 -> 222222222222
- Blocking: 0, Warnings: 0, Info: 0, Diagnostic errors: 0, Files: 1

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

### Scanned Files

| Path | Role | Format | Change |
| --- | --- | --- | --- |
| package-lock.json | lockfile | npm-v3 | diff |
