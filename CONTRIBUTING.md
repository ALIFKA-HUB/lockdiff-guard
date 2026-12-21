# Contributing to `lockdiff-guard`

## Prerequisites

- **CLI runtime (`engines.node`):** Node.js `>= 20` (GitHub Action targets `node24`)
- **Development & `npm run verify:bundle`:** Node.js `>= 20.16.0` (on 20.x), `>= 22.3.0` (on 22.x), or `>= 24` (required for `process.getBuiltinModule` used by TypeScript 7's synchronous AST API)
- **Git:** `>= 2.45.0`

## Setup

Install dependencies without running lifecycle scripts:

```sh
npm ci --ignore-scripts
```

## Verification Commands

Run the full check suite before opening a pull request:

```sh
npm run typecheck
npm run verify:deps
npm run build:action
npm run verify:bundle
npm test
npm run bench
npm audit
```

- `npm run typecheck`: TypeScript type check (`tsc --noEmit`).
- `npm run verify:deps`: enforces the dependency allowlist (`yaml` as sole runtime dependency) and blocks HTTP client dependencies.
- `npm run build:action`: rebuilds the committed `dist/index.js` bundle consumed by `action.yml`.
- `npm run verify:bundle`: verifies `dist/index.js` contains only `src/` and `node_modules/yaml/` inputs and zero forbidden/network imports.
- `npm test`: compiles `build/` and runs the full Node test runner suite.
- `npm run bench`: runs the synthetic 5,000-entry `package-lock.json` v3 and 5,000-package / 10,000-entry `pnpm-lock.yaml` v9.0 benchmark.
- `npm audit`: checks for known advisories in locked dependencies.

## Engineering and Security Rules

- **Test-driven development (Red -> Green -> Refactor):** Write a failing test first for every bug fix, parser guard, or rule change, implement the minimal change to pass, then refactor cleanly.
- **Fixture coverage:** Add positive, negative, and adversarial test fixtures for parser, acquisition, sanitization, and rule changes. Never commit real secrets or executable exploit payloads in fixtures.
- **Rule catalog invariant (`1 ID = 1 Severity`):** Every rule ID maps to one fixed severity. Keep all 28 rules synchronized across `src/rules/*`, `tests/unit/rules-catalog.test.ts`, and `README.md`.
- **Zero network / zero HTTP client imports:** Do not add network calls or HTTP client imports or packages.
- **Sole runtime dependency:** Keep `yaml` as the only entry in `package.json` `dependencies`.
- **Minimal scoped changes:** Keep pull requests focused on the task without unrelated refactors or unrequested features.
- **Committed Action bundle:** Whenever files under `src/` change (or `yaml` changes), run `npm run build:action` and commit the updated `dist/index.js`. CI checks for bundle drift.
