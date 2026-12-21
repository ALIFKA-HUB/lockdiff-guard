# `docs/planning/05-plan.md` — Implementation Blueprint & Execution Plan (`lockdiff-guard` `v0.1.0`)

> **Status:** Approved — Single Source of Truth untuk fase implementasi (`v0.1.0`).
> **Skills Aktif Tahap 5:** Driver `superpowers/writing-plans` *(override path ke `docs/planning/05-plan.md`; dilarang menjalankan `git commit` otomatis maupun memulai eksekusi implementasi tanpa approval eksplisit)* + lensa `karpathy-guidelines` + lensa `frontend-design` *(principles-only)*.
> **Goal:** Membangun `lockdiff-guard` `v0.1.0` — gatekeeper keamanan diff lockfile & kebijakan lokal 100% offline, zero-SaaS, zero-HTTP-client untuk `package-lock.json` v3 dan `pnpm-lock.yaml` v9.0 (CLI `npx` + GitHub Action `node24`).
> **Architecture:** Outer layer akuisisi Git murni dari Git object store (`git.ts`) → Layer A validasi dokumen + Layer B adapter normalisasi pasangan `(base, head)` dengan `Evidence<T>` 4-state → `DiffEngine` (npm 3-lapis, pnpm `packages`/`snapshots`, multiset tuple) → Pipeline deterministik 28 rule atomik (`Candidate -> Suppressions -> Monotonic Dedup -> Threshold -> Incomplete Precedence -> Code-Point Sort`) → Centralized Per-Sink Sanitizers & Reporters (`text`, `json` v1.0, `markdown` Job Summary, `annotations`, 5 scalar `$GITHUB_OUTPUT`).
> **Tech Stack:** TypeScript (ESM murni), runtime CLI `Node >= 20` (`node:util` `parseArgs`, `node:test`), runtime Action `node24` (`esbuild` bundle `dist/index.js`), 1 dependensi produksi CLI (`yaml`), devDependencies minimal (`typescript`, `@types/node`, `esbuild`).
> **Spec & Threat Model:** `docs/planning/00-skills-map.md`, `docs/planning/01-research.md`, `docs/planning/02-design.md`, `docs/planning/03-spec.md`, `docs/planning/04-threat-model.md`.

---

## 1. Global Constraints (Salinan Verbatim Nilai Normatif `03-spec.md` & `04-threat-model.md`)
- **Runtime & Deps:** CLI `engines.node: ">=20"` (CI matrix Node 20, 22, 24 × Linux & Windows); `dependencies` produksi CLI hanya `{ "yaml": "<pinned>" }`; GitHub Action `runs: { using: "node24", main: "dist/index.js" }` dengan **0 HTTP client imports** (`node:http`, `node:https`, `http`, `https`, `undici`, `@octokit`, `globalThis.fetch`/`fetch(...)` terlarang di `src/` & `dist/index.js`).
- **Resource Caps:** `MAX_FILE_BYTES = 26_214_400` (25 MiB), `MAX_DEPTH = 64`, `MAX_ENTRIES = 100_000`, `MAX_SCALAR_BYTES = 1_048_576` (1 MiB), `MAX_LOCKFILES = 50`, `MAX_POLICY_FILES = 500`, `MAX_TOTAL_BYTES = 67_108_864` (64 MiB), `MAX_GIT_TIMEOUT_MS = 10_000` ms.
- **Git Acquisition:** `execFile('git', ...)` tanpa shell, stripped cross-OS env (`PATH`, `HOME`, `USERPROFILE`, `SystemRoot`, `COMSPEC`, `PATHEXT`, `TEMP`, `TMP`, `LC_ALL=C`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_TERMINAL_PROMPT=0`), two-dot `git diff --raw -z --no-renames --no-ext-diff --no-textconv`, validasi mode (`000000`/`100644`/`100755`) *sebelum* skip deleted lockfile, `cat-file -s` + `cat-file blob` + verifikasi `byteLength`, `TextDecoder('utf-8', { fatal: true })`, tolak byte NUL `0x00`, dan tolak non-canonical / colliding path casing (`GIT_AMBIGUOUS_PATH_CASING`).
- **Rule Catalog:** Tepat **28 rule ID unik** (`1 ID = 1 Severity`: `2 Critical, 19 High, 6 Medium, 1 Info`); urutan pipeline `Candidate -> Suppressions -> Monotonic Per-Change Dedup -> Threshold -> Incomplete Precedence -> Code-Point Sort`.
- **Outputs & UX/DX (`frontend-design` *principles-only*):** Terminal `<80` char/baris, tanpa emoji dekoratif/middle-dot `A · B`, terbaca `<5` detik, kalimat aktif & jujur atas batas offline; JSON `schemaVersion: "1.0"` valid di `stdout` untuk semua exit `0`/`1`/`2`; Job Summary `<512 KiB` UTF-8 *setelah* escaping penuh dengan **Decision Headline + Offline Scope + Suppressions** di atas; Annotations escape `%`/`\r`/`\n`/`:`/`,`, **`Diagnostic` error di-emit dulu** sebelum blocking findings, cap `9 + 1` per level; `$GITHUB_OUTPUT` ketat 5 scalar (`status`, `decision`, `blocking-count`, `warning-count`, `diagnostic-count`).
- **Anti-Scope-Creep `v0.1.0`:** Dilarang menambahkan placeholder, stub interface, feature flag, atau opsi config untuk PR Comment (`v0.1.1`), `DeltaEnricher` (`v0.2.0`), atau `.lockdiff-guard.json` (`v0.2.0`) ke dalam source `v0.1.0`.

---

## 2. Review Focus (5 Failure Modes Prioritas — Wajib Punya Regression Test pada Owning Task)
1. **Cross-OS CRLF & Path Separator Drift** (`\r\n` di `.npmrc`/YAML & `\` vs `/` pada path lokal `LD013` dan pengurutan output) → **Pinned di Task 2, 6, 10, 11** (matriks CI Linux + Windows).
2. **Ambiguitas Checkout GitHub Actions** (shallow `fetch-depth: 1`, user checkout eksplisit `head.sha`, octopus merge, atau env `GITHUB_EVENT_NAME` ≠ `"pull_request"`) → **Pinned di Task 3 & 11 (`T-ACTION-01`)**.
3. **Layer A/B Parser Crash & Untouched Legacy Corruption** (JSON `\u0061` dup-key, depth `65`, YAML non-string key `123:`, vs entri korup lama di luar delta yang harus dilewati) → **Pinned di Task 4, 5, 6, 7 (`T-PARSER-01`)**.
4. **Interaksi Suppression × Dedup × Multiset Swap** (`--ignore-rule LD019` tidak boleh membungkam `LD022`; `--allow-host` tidak boleh membungkam `LD021`; swap atribut silang tidak boleh `exit 0`) → **Pinned di Task 7 & 9 (`T-DIFF-01`, `T-RULE-01`)**.
5. **Sink Leakage & Bundle Drift** (sentinel `.npmrc`/query bocor lewat raw exception/stderr, atau `dist/index.js` berbeda dari source/memuat import HTTP) → **Pinned di Task 6, 10, 11, 12b (`T-NPMRC-01`, `T-OUTPUT-01`, `T-SUPPLY-01`, `T-RELEASE-01`)**.

---

## 3. Arsitektur Paket & Inventaris File Eksak (`v0.1.0`)

```text
lockdiff-guard/
  package.json                 # ESM, engines.node >=20, bin: lockdiff-guard, files: [build/, README.md, LICENSE], dependencies: { yaml } ONLY (Task 1)
  package-lock.json            # Frozen lockfile repo sendiri (Task 1)
  tsconfig.json                # Strict TS -> build/ (Task 1)
  action.yml                   # runs: node24 -> dist/index.js, 4 inputs, 5 scalar outputs (Task 11)
  dist/index.js                # Single-file Action bundle (Task 11, verified deterministic in Task 12b)
  .gitignore                   # Ignore node_modules/, build/; TRACK dist/index.js (Task 1)
  .github/workflows/ci.yml     # Matrix Node 20/22/24 (ubuntu + windows), verify-deps, verify-bundle (Task 1 -> 12b)
  scripts/
    verify-deps.mjs            # Cek dependencies produksi === { yaml } & 0 HTTP imports di src/ (Task 1)
    build-action.mjs           # Deterministic esbuild bundle src/action.ts -> dist/index.js (Task 11)
    verify-bundle.mjs          # T-SUPPLY-01 + T-RELEASE-01: 0 HTTP imports & exact rebuild diff (Task 11 / 12b)
    bench.mjs                  # Benchmark 5.000 entri npm & pnpm (<1s, <150 MB RSS) (Task 12a)
  src/
    core/
      model.ts                 # Evidence<T>, Raw/Normalized pair contracts, ScanReport, JSON v1.0 types (Task 2)
      limits.ts                # 8 numeric caps & aggregate budget tracker (Task 2)
      canonical.ts             # Code-point sort, linear URL/path/SRI/bin/overrides/glob, query redactor (Task 2)
      diff.ts                  # npm 3-layer cascade, pnpm packages/snapshots, multiset + tuple check (Task 7)
      scan.ts                  # Orchestrator: adapters -> diff -> 28 rules -> suppress -> dedup -> sort (Task 9)
    adapters/
      git.ts                   # Hardened execFile, ref/2-parent check, raw -z, cat-file, fatal UTF-8 (Task 3)
      parse.ts                 # Single-pass JSON pre-scanner & YAML parseDocument AST pre-walk (Task 4)
      npm.ts                   # npm-v3 Layer A + Layer B paired deep-equal & Evidence normalization (Task 5)
      pnpm.ts                  # pnpm-v9 Layer A + Layer B paired packages/snapshots normalization (Task 5)
      policy.ts                # .npmrc strict allowlist, pnpm-workspace.yaml, package.json Layer B (Task 6)
    rules/
      scripts.ts               # LD001–LD003 (Task 8a)
      policy.ts                # LD004–LD009 (Task 8b)
      sources.ts               # LD010–LD016, LD019, LD023 (Task 8c)
      overrides.ts             # LD017–LD018 (Task 8d)
      integrity.ts             # LD020–LD022 (Task 8e)
      binaries.ts              # LD030–LD032, LD040–LD041 (Task 8f)
      index.ts                 # Frozen 28-rule static registry & ID validation set (Task 8g)
    reporters/
      sanitize.ts              # Centralized per-sink sanitizers (ANSI, Markdown, annotations, query) (Task 10)
      terminal.ts              # <80 char scannable CLI output (Task 10)
      markdown.ts              # <512 KiB post-escape Job Summary (Task 10)
      json.ts                  # Deterministic JSON schemaVersion "1.0" serializer (Task 10)
      annotations.ts           # Diagnostics-first 9+1 GitHub workflow annotations (Task 10)
    cli.ts                     # parseArgs strict + --format json pre-scan + exit 0/1/2 (Task 11)
    action.ts                  # GITHUB_EVENT_NAME + 40-hex SHA check + 5 scalar outputs (Task 11)
  tests/
    unit/                      # Unit & invariant tests per modul
    adversarial/               # T-GIT-01..T-OUTPUT-01 + CRIT-1..CRIT-10
    integration/               # Temp git repo CLI & Action E2E
    fixtures/                  # npm/, pnpm/, policy/, malformed/, golden/
  README.md | SECURITY.md | CONTRIBUTING.md | LICENSE  # (Task 12d)
```

---

## 4. 9 Milestone & Task Atomik Berurutan (TDD-First Vertical Slices)

**Template TDD Definition of Done Wajib pada Setiap Task Implementasi (Task 2–11):**
1. **Red:** Tulis test positif, negatif, dan adversarial lebih dulu → jalankan `npm run build:test && node --test <file>` → verifikasi gagal karena perilaku belum ada.
2. **Green:** Implementasikan kode minimal sesuai tanda tangan `Produces` → jalankan test → verifikasi lulus `0 failures`.
3. **Refactor:** Rapikan tanpa menambah abstraksi spekulatif (`karpathy-guidelines`) → jalankan seluruh suite regresi sebelumnya.
4. **Verify:** Catat output perintah aktual (`tsc --noEmit` + `node --test`). *(Dilarang auto `git commit` tanpa instruksi eksplisit.)*

---

### Milestone 0 (`M0`) — Scaffold, Toolchain & Pre-Code `allowScripts` Verification

#### Task 1: Repo Scaffold, CI Matrix Bootstrap & Verifikasi Skema Aktual `allowScripts`
- **Files:** Create `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`, `scripts/verify-deps.mjs`, `.github/workflows/ci.yml`, `tests/fixtures/policy/npm-allow-scripts.json`, plus smoke test awal (`tests/unit/smoke.test.ts`).
- **Pre-Code Verification Spike Wajib (sebelum Task 6):** Inspeksi langsung format JSON aktual field `allowScripts` pada `npm/cli` v11.21+/v12 (`test/lib/commands/install-scripts.js` / `workspaces/arborist/lib/install-scripts.js`) dan simpan contoh kanonis terverifikasi ke `tests/fixtures/policy/npm-allow-scripts.json`.
- **Gate Bootstrap (tanpa forward dependency ke `src/action.ts`):** `package.json` memakai ESM, `engines.node: ">=20"`, `"files": ["build/", "README.md", "LICENSE"]`, `dependencies` produksi hanya `yaml`, skrip `prepack`, `typecheck`, `build:test`, `verify:deps`, `test`. `scripts/verify-deps.mjs` memeriksa `package.json` `dependencies` === `["yaml"]` dan memindai `src/` agar 0 import/pemanggilan HTTP client menggunakan pola spesifik (bukan substring mentah `"fetch"` yang akan false-positive pada pesan `fetch-depth: 2`). CI menjalankan `npm ci --ignore-scripts`, `npm run typecheck`, `npm run verify:deps`, dan `npm test` pada Node 20/22/24 (Linux + Windows).
- **Done:** `npm run typecheck`, `npm run verify:deps`, dan `npm test` (smoke test) lulus; `package-lock.json` terkunci; skema aktual `allowScripts` terdokumentasi di fixture.

---

### Milestone 1 (`M1`) — Core Types, Resource Caps & Canonicalizers

#### Task 2: Domain Model (`Evidence<T>` + Paired Layer B Contract), Limits & Linear Canonicalizers
- **Files:** Create `src/core/model.ts`, `src/core/limits.ts`, `src/core/canonical.ts`; Tests: `tests/unit/canonical.test.ts`, `tests/adversarial/url-dos.test.ts`.
- **Produces (Kontrak Beku Lintas Task 3–11):**
  - `model.ts`: `Evidence<T>`, `NormalizedLockDelta` (memisahkan `changedPairs`, `added`, `removed`, `unchangedCount`, `diagnostics` agar kepemilikan Layer B skip berada tunggal di adapter Task 5–6), `PolicyDelta`, `ChangeSet`, `Finding`, `Diagnostic`, `ScanReport`, `ScanReportJsonV1`.
  - `limits.ts`: Seluruh 8 konstanta cap + `BudgetTracker` (`consumeLockfile()`, `consumePolicyFile()`, `consumeBytes(n)`).
  - `canonical.ts`: `compareCodePoint(a, b)`, `canonicalizeUrl(raw)` (`hostPort`, `pathQuery`, `registryPkg`, `gitRepoKey` [case-insensitive hanya untuk 4 penyedia terverifikasi `P4-07`]), `redactPublicUrl(raw)` (`P4-05`), `canonicalizeLocalPath(raw, lockfileDir)` (`LD013` percent-decode maks 2 pass, absolut/UNC/drive-relative/root escape), `canonicalizeSriSet(raw)` & `compareSriSets(base, head)` (tabel normatif `LD020`–`LD022`), `canonicalizeBin(bin, effectiveName)`, `canonicalizeNestedTree(obj)`, `matchPosixGlob(path, glob)` (DP linear `O(n*m)` anti-ReDoS).
- **Acceptance & Adversarial Tests:** `T-URL-01`, `T-DOS-01` (matcher glob/URL/SRI linear pada input panjang), `CRIT-8`, `CRIT-10`, dan kasus `file:..%2F..%2F`, `file:%2e%2e`, `file:C:relative`, UNC `\\server\share`.

---

### Milestone 2 (`M2`) — Hardened Git Object Store Adapter

#### Task 3: `src/adapters/git.ts` (Zero-Network Git Acquisition & Path/Encoding Hardening)
- **Files:** Create `src/adapters/git.ts`; Tests: `tests/integration/git-adapter.test.ts`, `tests/adversarial/git-security.test.ts`.
- **Consumes:** `limits.ts` (`BudgetTracker`, `MAX_FILE_BYTES`, `MAX_GIT_TIMEOUT_MS`), `canonical.ts` (`matchPosixGlob`).
- **Produces:** `buildSafeGitEnv()`, `resolveCliRefs({ base, head, noMergeBase, cwd })`, `resolveActionRefs({ eventBaseSha, eventHeadSha, cwd })` (`rev-list --parents -n 1 HEAD` tepat 2 parent → `fetch-depth: 2`, fallback `merge-base` → `fetch-depth: 0`, fail-closed `exit 2` pada `fetch-depth: 1`), `discoverAndReadTargets({ baseCommit, headCommit, ignorePaths, cwd })`.
- **Invariants Ditegakkan:** `execFile` tanpa shell; `--end-of-options`; two-dot `git diff --raw -z --no-renames --no-ext-diff --no-textconv`; case-insensitive target & `node_modules` discovery + `GIT_AMBIGUOUS_PATH_CASING`; validasi `srcMode`/`dstMode` **sebelum** skip deleted lockfile; `cat-file -s` + `cat-file blob` + `buf.byteLength === expectedSize`; fatal UTF-8 & tolak NUL `0x00`; aggregate caps `50` lockfiles / `500` policy files / `64 MiB`.
- **Acceptance & Adversarial Tests:** `T-GIT-01` (`.gitattributes` textconv, symlink `120000`, deleted symlink `120000->000000`, record terpotong, stripped env check), `T-GIT-02` (`PACKAGE-LOCK.JSON`, `.NPMRC`, `NODE_MODULES/package.json`, collision casing, invalid UTF-8, NUL byte), dan boundary tests `T-DOS-01` (cap 25 MiB, 50 lockfile, 500 policy, 64 MiB total, timeout).

---

### Milestone 3 (`M3`) — Hardened Parsers, Lockfile Adapters & Policy Adapter

#### Task 4: Hardened JSON & YAML Pre-Scanners (`src/adapters/parse.ts`)
- **Files:** Create `src/adapters/parse.ts`; Tests: `tests/adversarial/parser-hardening.test.ts`.
- **Consumes:** `limits.ts` (`MAX_DEPTH`, `MAX_ENTRIES`, `MAX_SCALAR_BYTES`).
- **Produces:** `parseSafeJson(text, file)` (single-pass scanner depth `<= 64`, scalar `<= 1 MiB`, unescaped dup-key via `Set`, `Object.hasOwn` → `Map`/`Object.create(null)`), `parseSafeYaml(text, file)` (`YAML.parseDocument` single-doc strict, `schema: 'core'`, `uniqueKeys: true`, `maxAliasCount: 0`, `merge: false`, `customTags: []`, AST pre-walk depth/nodeCount/scalarLen + tolak mapping key non-string *sebelum* `.toJS()`).
- **Acceptance & Adversarial Tests:** `T-PARSER-01` (`"\u0061"` vs `"a"`, depth `64` pass vs `65` fail, `100_000` entries pass vs `100_001` fail, scalar `1 MiB` pass vs `+1` fail, YAML numeric/bool key, multi-doc `---`, alias bomb, nested flow collection).

#### Task 5: Lockfile Adapters (`src/adapters/npm.ts` & `src/adapters/pnpm.ts`)
- **Files:** Create `src/adapters/npm.ts`, `src/adapters/pnpm.ts`; Tests: `tests/unit/npm-adapter.test.ts`, `tests/unit/pnpm-adapter.test.ts`, `tests/fixtures/{npm,pnpm,malformed}/*`.
- **Consumes:** `model.ts`, `canonical.ts`, `parse.ts`.
- **Produces:** `normalizeNpmPair(file, baseText | null, headText | null) -> NormalizedLockDelta` & `normalizePnpmPair(file, baseText | null, headText | null) -> NormalizedLockDelta`.
- **Kepemilikan Layer A & Layer B (Tegas):** Adapter memvalidasi Layer A (`lockfileVersion === 3` & `packages` plain map; `lockfileVersion` `'9.0'`/`9` & `packages`/`snapshots` map), lalu membandingkan `structuralDeepEqual` per entri mentah identik `base == head` untuk **melewati Layer B pada entri tak berubah**; hanya entri baru/berubah/terhapus yang dinormalisasi ke `Evidence<T>` (dan bila field keamanan invalid → `Evidence.unknown` + `Diagnostic` error). `pnpm.ts` menghasilkan dua tabel terpisah (`packages` & `snapshots`) plus mengekstrak `overrides` & `patchedDependencies` (`path` + `hash`).
- **Acceptance Tests:** `CRIT-3`, deleted npm v2 lockfile tidak masuk adapter (dilewati di `git.ts`), untouched corrupt entry di luar delta → `complete`, changed corrupt entry → `Evidence.unknown` + `incomplete`, `packages: []` (Layer A) → `incomplete`.

#### Task 6: Policy Adapter (`src/adapters/policy.ts`)
- **Files:** Create `src/adapters/policy.ts`; Tests: `tests/unit/policy-adapter.test.ts`, `tests/adversarial/npmrc-leak.test.ts`, `tests/fixtures/policy/*`.
- **Consumes:** `model.ts`, `canonical.ts`, `parse.ts`.
- **Produces:** `normalizePolicyPair(file, format, baseText | null, headText | null) -> PolicyDelta` mencakup:
  - `.npmrc`: strict allowlist line scanner (`ignore-scripts`, `registry`, `@<scope>:registry`, `#`/`;`, bare boolean, fail-closed `${ENV_VAR}`/dup key, zero raw line text, CRLF/LF safe).
  - `pnpm-workspace.yaml`: `allowBuilds`, `onlyBuiltDependencies`, `ignoredBuiltDependencies`, `dangerouslyAllowAllBuilds`, `trustPolicy`, `trustPolicyExclude`, `minimumReleaseAge`, `overrides`, `patchedDependencies`.
  - `package.json`: Layer A root plain object; Layer B delta-dependent untuk `allowScripts` (sesuai skema aktual terverifikasi Task 1), top-level nested `overrides`, dan `pnpm.*`.
  - Policy deletion (`headText === null`) diperlakukan sebagai snapshot kosong; policy baru (`baseText === null`) diperlakukan sebagai baseline.
- **Acceptance & Adversarial Tests:** `T-NPMRC-01` (lapisan adapter/diagnostic: 0 sentinel bocor), policy deletion (`LD007`–`LD009`), baseline policy baru, edit `package.json` non-kebijakan (mis. `scripts.test`) tidak memicu `exit 2`.

---

### Milestone 4 (`M4`) — `DiffEngine` (Cascade 3-Lapis, pnpm `packages`/`snapshots` & Multiset Tuple)

#### Task 7: `src/core/diff.ts` + Cross-Layer Contract Tests (Task 5–7)
- **Files:** Create `src/core/diff.ts`; Tests: `tests/unit/diff-engine.test.ts`, `tests/adversarial/diff-evasion.test.ts`.
- **Consumes:** `model.ts` (`NormalizedLockDelta`, `PolicyDelta`), `canonical.ts`.
- **Produces:** `diffLockDelta(delta) -> LockChangeSet` (npm cascade 3-lapis: exact locator → unique `(effectiveName, version)` → `effectiveName` unique / multiset `countAdded > countRemoved` + tuple conservation `DIFF_AMBIGUOUS_SECURITY_SWAP`; pnpm `packages` match + `snapshots` agregasi `patched: true` per `pkg@version` + jumlah konteks peer).
- **Acceptance & Adversarial Tests:** `CRIT-1`, `CRIT-2`, `CRIT-3`, `T-DIFF-01` (cross-entry security-attribute swap → `exit 2` / detected), plus **cross-layer contract test** bersama `npm.ts`/`pnpm.ts` membuktikan untouched corrupt entry (`exit 0`) vs changed corrupt entry (`exit 2`).

---

### Milestone 5 (`M5`) — 28 Atomic Rules (`8a`–`8g`) & Scan Pipeline (Task 9)

#### Task 8 (`8a`–`8g`): Static Registry 28 Rule Atomik (`1 ID = 1 Severity`)
Dipecah menjadi 7 subtask kecil (~30–45 menit masing-masing) dengan manifest ID beku:
- **Task 8a (`src/rules/scripts.ts`):** `LD001` (`High`: `{absent, present(false)} -> present(true)`), `LD002` (`Medium`), `LD003` (`High`).
- **Task 8b (`src/rules/policy.ts`):** `LD004` (`High`), `LD005` (`High`), `LD006` (`Critical`), `LD007` (`High`, matriks `absent/present -> absent/present`), `LD008` (`High`), `LD009` (`Medium`).
- **Task 8c (`src/rules/sources.ts`):** `LD010` (`High`), `LD011` (`High`), `LD012` (`High`), `LD013` (`Critical`), `LD014` (`High`), `LD015` (`High`, matriks key-state), `LD016` (`Medium`), `LD019` (`High`: sub-kondisi `(a)`–`(d)`), `LD023` (`High`).
- **Task 8d (`src/rules/overrides.ts`):** `LD017` (`Medium`), `LD018` (`High`, nested `package.json` `overrides` + `pnpm-lock.yaml` `patchedDependencies` `path`/`hash`).
- **Task 8e (`src/rules/integrity.ts`):** `LD020` (`High`), `LD021` (`High`), `LD022` (`High`, pengecualian normatif `{sha512-A} -> {sha512-A, sha1-B}`).
- **Task 8f (`src/rules/binaries.ts`):** `LD030` (`Medium`), `LD031` (`Medium`), `LD032` (`High`), `LD040` (`High`, `effectiveName` dua arah), `LD041` (`Info`).
- **Task 8g (`src/rules/index.ts` & `tests/unit/rules-catalog.test.ts`):** Gabungkan menjadi `RULES` (array beku), `VALID_RULE_IDS` (`ReadonlySet<string>`). **Invariant Test Wajib:** assert tepat 28 ID eksak `{LD001..LD019, LD020..LD023, LD030..LD032, LD040..LD041}`, tepat `2 Critical, 19 High, 6 Medium, 1 Info`, setiap rule punya ≥1 fixture positif + ≥1 fixture negatif, dan seluruh `CRIT-4`..`CRIT-10` + 10 kasus Titik Audit 2 lulus.

#### Task 9: Scan Orchestrator Pipeline (`src/core/scan.ts`)
- **Files:** Create `src/core/scan.ts`; Tests: `tests/unit/scan-pipeline.test.ts`, `tests/adversarial/rule-pipeline.test.ts`.
- **Consumes:** `adapters/{npm,pnpm,policy}.ts`, `core/diff.ts`, `rules/index.ts`, `core/canonical.ts`.
- **Produces:** `runScan(targets, options) -> ScanReport` menjalankan pipeline ketat: `1. Candidate Findings` → `2. Explicit Suppressions (--ignore-rule, --allow-host HTTPS-only pada LD010/LD011/LD015/LD016-tarball)` → `3. Monotonic Per-Change Deduplication` → `4. Severity Threshold (--fail-on)` → `5. Cross-File Incomplete Precedence (exit 2 menang atas exit 1, tetap hitung blockingCount)` → `6. Total Deterministic Code-Point Sort`.
- **Acceptance & Adversarial Tests:** `T-RULE-01` (`--allow-host` tidak membungkam `LD021`/`LD014`/`LD019`; `--ignore-rule LD019` tidak membungkam `LD022`; monotonicity dedup), rumus `blockingCount`/`warningCount`/`diagnosticErrorCount`, dan cross-file `incomplete + blocking`.

---

### Milestone 6 (`M6`) — Sanitized Multi-Sink Reporters & Golden UX Tests

#### Task 10: Centralized Per-Sink Sanitizers & Formatters (`src/reporters/*`)
- **Files:** Create `src/reporters/{sanitize,terminal,markdown,json,annotations}.ts`; Tests: `tests/unit/reporters.test.ts`, `tests/adversarial/output-sanitization.test.ts`, `tests/fixtures/golden/*`.
- **Consumes:** `model.ts`, `canonical.ts` (`redactPublicUrl`, `compareCodePoint`).
- **Produces:**
  - `sanitize.ts`: `stripAnsi`, `escapeAnnotationMessage` (`%`, `\r`, `\n`), `escapeAnnotationProperty` (+ `:`, `,`), `escapeMarkdownLiteral` (`|`, `\n`, `` ` ``, `<`, `>`, `[`, `]`, `(`, `)`, `!`, `\`, `*`, `_`, control chars).
  - `terminal.ts`: `<80` karakter/baris (diuji otomatis di test!), tanpa emoji/middle-dot `A · B`, terbaca `<5` detik (Headline → temuan `before -> after` + Action → **Offline Scope** → **Suppressions** → Exit code), kalimat jujur anti-alarmist (`frontend-design` *principles-only*).
  - `markdown.ts`: **Decision Headline + Offline Scope + Suppressions di bagian atas**, lalu tabel temuan/diagnostik; cap `<512 KiB` UTF-8 (`Buffer.byteLength`) dihitung *setelah* escaping dengan footer jumlah temuan terpotong.
  - `json.ts`: `ScanReportJsonV1` (`schemaVersion: "1.0"`).
  - `annotations.ts`: **`Diagnostic` (`level: "error"`) di-emit lebih dulu** sebelum blocking findings; cap deterministik `9 + 1` overflow per level (`error` & `warning`).
- **Acceptance & Adversarial Tests:** `T-OUTPUT-01` (unit formatter), `T-NPMRC-01` (formatter layer), panjang baris terminal `<= 79` char, zero middle-dot/emoji check, dan golden fixtures (`pass`, `block`, `incomplete + blocking`).

---

### Milestone 7 (`M7`) — CLI (`npx`), GitHub Action (`node24`) & E2E All-Sink Verification

#### Task 11: `src/cli.ts`, `src/action.ts`, `action.yml`, & Action Bundler
- **Files:** Create `src/cli.ts`, `src/action.ts`, `action.yml`, `scripts/build-action.mjs`, `scripts/verify-bundle.mjs`, `dist/index.js`; Tests: `tests/integration/cli.test.ts`, `tests/integration/action.test.ts`.
- **Consumes:** `adapters/git.ts`, `core/scan.ts`, `reporters/*`, `rules/index.ts` (`VALID_RULE_IDS`).
- **Produces:**
  - `cli.ts`: `parseArgs({ strict: true, allowPositionals: false })`; validasi ketat `--allow-host` (exact canonical host+port, no wildcard/scheme/path/userinfo), `--ignore-rule` (`VALID_RULE_IDS`), `--fail-on`, `--format`; pre-scan `--format json` saat `parseArgs` gagal agar `stdout` tetap mencetak 1 JSON `"1.0"` valid + `exit 2`.
  - `action.ts` & `action.yml`: `runs: { using: "node24", main: "dist/index.js" }`; verifikasi ketat **`process.env.GITHUB_EVENT_NAME === "pull_request"`** + payload `GITHUB_EVENT_PATH` (`pull_request.base.sha` & `head.sha` tepat 40-char hex `P4-08`); parsing inputs (`fail-on`, `allow-hosts`, `ignore-paths`, `ignore-rules` newline/koma); tulis `$GITHUB_STEP_SUMMARY`, annotations, dan **5 scalar outputs** `$GITHUB_OUTPUT` (`status`, `decision`, `blocking-count`, `warning-count`, `diagnostic-count` — skip aman jika unset).
  - `build-action.mjs` & `verify-bundle.mjs`: bundle deterministik `dist/index.js`, verifikasi 0 import HTTP client di `dist/index.js`.
- **Acceptance & Adversarial Tests (E2E All-Sink):** `T-ACTION-01` (event salah, SHA non-hex, shallow `fetch-depth: 1`, 2-parent merge `fetch-depth: 2`, explicit `fetch-depth: 0`), **E2E `T-NPMRC-01` & `T-OUTPUT-01`** memverifikasi sentinel = 0 dan whitelist tepat 5 scalar outputs pada `$GITHUB_OUTPUT`, `$GITHUB_STEP_SUMMARY`, `stdout`, `stderr`, plus E2E `--format json --unknown-flag` & `T-GIT-02` di repo git sementara (Linux & Windows).

---

### Milestone 8 (`M8`) — Benchmark, Supply-Chain Integrity, Quality Gate & OSS Release Readiness

#### Task 12a: Benchmark Performa & Memori (`scripts/bench.mjs`)
- **Files:** Create `scripts/bench.mjs`.
- **Acceptance:** Lockfile sintetis diukur per skenario pada subprocess terisolasi menggunakan `process.resourceUsage().maxRSS` (KiB ÷ 1024 → MiB) dengan 200 entri berubah: `package-lock.json` v3 (**5.000 paket**) `<1.0s` (`1000 ms`) dan `maxRSS <150 MiB`; `pnpm-lock.yaml` v9.0 (**5.000 `packages` + 5.000 `snapshots` = 10.000 entri YAML per file**) `<2.0s` (`2000 ms`) dan `maxRSS <256 MiB` (selaras dengan `02-design.md` §1). Asersi `--assert` wajib memverifikasi `status === "complete"`, `diagnosticErrorCount === 0`, serta `decision` dan jumlah `findings` sesuai ekspektasi selain batas waktu dan `maxRSS`; output tercatat untuk dokumentasi README.

#### Task 12b: Supply-Chain & Reproducible Bundle Gate (`T-SUPPLY-01`, `T-RELEASE-01`)
- **Files:** Update `.github/workflows/ci.yml`, `scripts/verify-bundle.mjs`.
- **Acceptance:** CI menjalankan `npm ci --ignore-scripts`, `verify-deps.mjs` (`dependencies` === `{"yaml"}`), `verify-bundle.mjs` (0 HTTP client imports + `npm run build:action && git diff --exit-code dist/index.js` — modifikasi 1 byte pada `dist/index.js` wajib gagal CI).

#### Task 12c: Security & Quality Gate (Keranjang 2 `00-skills-map.md` — Pasca-Implementasi)
- **Pass Berurutan (tidak dicampur dalam 1 prompt):**
  1. `superpowers/verification-before-completion` (bukti fresh `tsc`, `node --test`, `bench`, `verify-bundle` lintas Node 20/22/24).
  2. `.codex/skills/.system/review-agent` (defect-first review `[P0]`–`[P3]`).
  3. `ponytail-audit` (pangkas over-engineering / dead code).
  4. `sast-analyzers` (`npm audit`, `semgrep`/linter keamanan) + `security-audit` (**Full Audit Mode** pra-rilis `v0.1.0`).

#### Task 12d: Dokumentasi Publik OSS & Checklist Rilis (`README.md`, `SECURITY.md`, `CONTRIBUTING.md`, `LICENSE`)
- **Skills Keranjang 3:** `.codex/skills/copywriting` diikuti `humanizer` (*File mode*) untuk prosa non-slop.
- **Checklist Rilis Publik `v0.1.0`:**
  - `README.md`: Workflow 10 baris (`fetch-depth: 2`, catatan `fetch-depth: 0` untuk checkout `head.sha`), panduan **SHA pinning (`uses: OWNER/lockdiff-guard@<40-char-sha> # v0.1.0`)**, tabel jujur **Offline Scope & Limits**, panduan TCB workflow (`CODEOWNERS`, branch protection, first-time contributor approval), dan contoh output CLI/Job Summary nyata.
  - `SECURITY.md`: Model ancaman ringkas, pelaporan kerentanan bertanggung jawab, kebijakan `v0.1.0` 0 HTTP client, serta instruksi verifikasi `npm --provenance`.
  - `CONTRIBUTING.md`: Panduan menambah rule/fixture positif+negatif (ramah kontributor & alur kerja Codex).
  - Rilis npm dengan **GitHub Actions Trusted Publishing (`npm publish --provenance`)** + rilis GitHub Marketplace (`v0.1.0` + SHA-256 digest artefak).

---

## 5. Matriks Traceability Keamanan, Boundary & Regresi

### 5.1 Boundary Test Matrix (Seluruh 8 Cap Numerik — `T-DOS-01`)

| Cap | Batas Normatif | Test Exact-at-Limit (Harus Pass) | Test Limit + 1 (Harus `exit 2` + Diagnostic) | Owning Task |
|---|---|---|---|:---:|
| `MAX_FILE_BYTES` | `25 MiB` (`26_214_400 B`) | Blob `26_214_400 B` | Blob `26_214_401 B` → `LIMIT_FILE_TOO_LARGE` | Task 3 |
| `MAX_TOTAL_BYTES` | `64 MiB` (`67_108_864 B`) | 3 blob total `64 MiB` | 3 blob total `64 MiB + 1 B` → `LIMIT_AGGREGATE_EXCEEDED` | Task 3 |
| `MAX_LOCKFILES` | `50` | `50` lockfile berubah | `51` lockfile berubah → `LIMIT_AGGREGATE_EXCEEDED` | Task 3 |
| `MAX_POLICY_FILES` | `500` | `500` policy file berubah | `501` policy file berubah → `LIMIT_AGGREGATE_EXCEEDED` | Task 3 |
| `MAX_GIT_TIMEOUT_MS` | `10_000 ms` | Subprocess selesai `< timeout` | Mock git lambat `> timeout` → `GIT_TIMEOUT` | Task 3 |
| `MAX_DEPTH` | `64` | JSON & YAML kedalaman `64` | Kedalaman `65` → `PARSE_DEPTH_EXCEEDED` | Task 4 |
| `MAX_ENTRIES` | `100_000` | `100_000` node/entri | `100_001` node/entri → `LIMIT_ENTRIES_EXCEEDED` | Task 4 |
| `MAX_SCALAR_BYTES` | `1 MiB` (`1_048_576 B`) | String/scalar `1 MiB` | String/scalar `1 MiB + 1 B` → `LIMIT_SCALAR_TOO_LARGE` | Task 2 & 4 |

### 5.2 Matriks Traceability `INV-01`–`INV-07`, `CRIT-1`–`CRIT-10`, & 12 Test Adversarial `v0.1.0`

| Requirement / Test ID | Owning Task(s) | Test File & Bukti Assertion | Release Gate |
|---|---|---|---|
| **`INV-01`** · `T-GIT-01`, `T-GIT-02` | Task 3, 11 | `git-security.test.ts`, `cli.test.ts` — stripped env, 2-parent SHA, mode check sebelum skip deleted, fatal UTF-8/NUL, `GIT_AMBIGUOUS_PATH_CASING` | `v0.1.0` |
| **`INV-02`** · `T-DOS-01`, `T-PARSER-01` | Task 2, 3, 4, 5, 6 | `url-dos.test.ts`, `git-security.test.ts`, `parser-hardening.test.ts` — seluruh 8 cap, unescaped JSON dup-key, YAML AST pre-walk, `Evidence.unknown` → `exit 2` | `v0.1.0` |
| **`INV-03`** · `T-NPMRC-01`, `T-OUTPUT-01` | Task 2, 6, 10, 11 | `npmrc-leak.test.ts`, `output-sanitization.test.ts`, `action.test.ts` — 0 sentinel bocor lintas semua sink, redaksi query URL, strip ANSI, escape Markdown/annotations, `<512 KiB`, 5 scalar `$GITHUB_OUTPUT` | `v0.1.0` |
| **`INV-04`** · `T-DIFF-01`, `T-URL-01`, `T-RULE-01` | Task 2, 7, 8a–8g, 9 | `diff-evasion.test.ts`, `url-dos.test.ts`, `rule-pipeline.test.ts` — multiset + tuple conservation, git host casing `P4-07`, pipeline `Suppress -> Monotonic Dedup` | `v0.1.0` |
| **`INV-05`** · `T-ACTION-01` | Task 11, 12d | `action.test.ts` — `GITHUB_EVENT_NAME === "pull_request"`, SHA 40-char hex, nol config dari `head`, panduan TCB di `README.md`/`SECURITY.md` | `v0.1.0` |
| **`INV-06`** · `T-SUPPLY-01`, `T-RELEASE-01` | Task 1, 11, 12b, 12d | `verify-deps.mjs`, `verify-bundle.mjs` — `dependencies === {"yaml"}`, 0 HTTP imports, exact rebuild diff `dist/index.js`, npm `--provenance` | `v0.1.0` |
| **`INV-07`** · `T-SUPPLY-01` *(v0.1.0)* | Task 1, 11, 12b | `verify-deps.mjs` & `verify-bundle.mjs` membuktikan **0 HTTP client** di `v0.1.0` (gate SSRF aktif saat `v0.2.0`) | `v0.1.0` → `v0.2.0` |
| **`CRIT-1`, `CRIT-2`, `CRIT-3`** | Task 5, 7 | `diff-engine.test.ts`, `pnpm-adapter.test.ts` — npm 3-layer cascade, multiset anti-decoy, pnpm `packages`/`snapshots` & agregasi `patched` | `v0.1.0` |
| **`CRIT-4`..`CRIT-10`** | Task 2, 6, 8a–8g | `CRIT-4` (`LD019` Task 8c), `CRIT-5` (`LD023` Task 8c), `CRIT-6` (`LD040` Task 8f), `CRIT-7` (`LD018` Task 8d), `CRIT-8` (`LD021`/`LD022` Task 2 & 8e), `CRIT-9` (`Evidence.unknown` Task 5–6), `CRIT-10` (`LD030` Task 2 & 8f) | `v0.1.0` |

### 5.3 Deferred Scope & Future Release Gates (Dilarang Masuk Source `v0.1.0`)

| Versi | Gate Keamanan Wajib | Ruang Lingkup & Batas Ketat |
|---|---|---|
| **`v0.1.0`** *(Blueprint ini)* | `T-GIT-01`..`T-RELEASE-01` | **100% Zero-Network End-to-End.** Dilarang ada placeholder, stub interface, flag, atau kode HTTP client untuk PR Comment, `DeltaEnricher`, atau `.lockdiff-guard.json`. |
| **`v0.1.1`** *(Fast Follow-Up)* | **`T-COMMENT-01`** (`TM-13` / `INV-05`) | Built-in opt-in PR Comment (`comment: false` default), marker `v1` + verifikasi `user.login`/`user.type === "Bot"`, tolak komentar ambigu, stale-SHA re-check sebelum `PATCH`, fork `403` graceful skip. |
| **`v0.2.0`** *(Ekspansi)* | **`T-ENRICH-01`** (`TM-14` / `INV-07`) | Adapter `uv.lock`/`Cargo.lock`; opt-in `DeltaEnricher` khusus delta PR (origin hanya dari `baseCommit`/CLI, HTTPS-only, `redirect: "error"`, anti-SSRF IP privat/metadata, nol token lintas-origin); opsional `.lockdiff-guard.json` dibaca ketat dari `baseCommit`. |
