## Summary

<!-- Briefly describe the change and its motivation. -->

## Linked Issue

<!-- e.g., Closes #12 or Refs #12 -->

## Checklist

- [ ] Change is scoped to the task without unrelated refactors or out-of-scope claims
- [ ] Preserves the offline, zero-network invariant (no HTTP client imports; `yaml` remains the sole runtime dependency)
- [ ] Added or updated relevant unit, integration, or adversarial tests (no real secrets or executable exploit payloads)
- [ ] Verified locally (`npm run typecheck`, `npm run verify:deps`, `npm run verify:bundle`, `npm test`)
- [ ] If files under `src/` or `yaml` changed: ran `npm run build:action` and committed the updated `dist/index.js`
