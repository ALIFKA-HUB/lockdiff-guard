# `docs/planning/02-design.md` — Arsitektur & Desain UX/DX (`lockdiff-guard`)

> **Skills Aktif Tahap 2:** Driver `superpowers/brainstorming` *(override path ke `docs/planning/02-design.md`, Hard Stop sebelum `writing-plans`/implementasi/`git commit`)* + lensa `karpathy-guidelines` + lensa `frontend-design` *(mode principles-only, non-CSS)*.
> **Status Sinkronisasi:** Disinkronkan penuh dengan [03-spec.md](03-spec.md) (seluruh 8 cabang `/grill-me` + Titik Audit 1 & 2).
> **Dasar Fakta:** `docs/planning/00-skills-map.md` & `docs/planning/01-research.md`.

## 0. Tujuan, Non-Goals & Anti-Goals v0.1
- **Tujuan Inti:** Memberi reviewer PR jawaban jujur dalam `<5` detik atas tiga pertanyaan: *(1) paket atau kebijakan keamanan apa yang berubah di delta lockfile PR, (2) mengapa perubahan itu sensitif, dan (3) apakah PR diblokir atau lolos.*
- **Non-Goals v0.1:** Bukan web dashboard/SaaS, tidak butuh API key/akun, bukan scanner CVE (`osv-scanner` / `actions/dependency-review-action`), tidak membangun graph resolusi penuh, tidak mengeksekusi script/konfigurasi PR, dan **100% zero-network end-to-end di `v0.1.0`** (termasuk Action `dist/index.js` tanpa HTTP client; built-in opt-in PR Comment ditunda ke `v0.1.1`).
- **Anti-Goals:** Mengklaim *"Malware detected"* atau *"All dependencies are safe"* dari analisis statis; membombardir PR dengan ratusan *false positive*; atau mematahkan PR dari fork hanya karena `GITHUB_TOKEN` bersifat read-only.

---

## 1. Sumbu Keputusan 1 — Bahasa Implementasi & Target Runtime

### Perbandingan Opsi

| Kriteria | Opsi A: TypeScript (CLI Node `>=20`, Action `node24`) | Opsi B: Rust (Single Binary + npm wrapper) | Opsi C: Go (Single Binary + Composite Action) |
|---|---|---|---|
| **Distribusi GitHub Action (`<=10` baris)** | Native `runs: using: 'node24'`, `main: 'dist/index.js'` (pola identik `actions/dependency-review-action` v5); nol download binary saat runtime CI, lintas Linux/macOS/Windows. | Perlu composite Action yang mengunduh binary rilis per OS/arch atau Docker Action (lebih lambat start-up & hanya Linux). | Sama seperti Rust: perlu download binary per runner OS/arch atau composite script. |
| **Distribusi `npx`** | Publikasi 1 paket npm ESM standar (`engines.node: ">=20"`, diuji Node 20/22/24, zero CLI framework via `node:util` `parseArgs`, dependensi produksi hanya `yaml`). | Perlu matriks paket platform (`optionalDependencies` untuk Linux glibc/musl, macOS arm64/x64, Win x64) + skrip launcher. | Sama seperti Rust: butuh wrapper npm multi-platform. |
| **Kecepatan & Memori CI** | Sangat cukup untuk semantic diff 1.000–5.000 entri jika AST mentah langsung dilepas pasca-normalisasi (target `<1s`, `<150 MB` RSS — dibuktikan lewat benchmark v0.1). | Throughput tertinggi & kontrol memori paling ketat (menghindari GC spike). | Cepat & memori rendah, GC sangat ringan. |
| **Keamanan Parsing Untrusted JSON/YAML** | Aman dengan validasi 2-layer: cap 25 MiB / depth 64 / 100k entri, JSON single-pass unescaped duplicate-key scanner sebelum `JSON.parse` + `Object.hasOwn` + `Map`/`Object.create(null)`, YAML single-doc strict `schema: 'core'` / `uniqueKeys: true` / `maxAliasCount: 0` / `merge: false` / `customTags: []`. | Memory-safe & strongly typed (`serde`), namun tetap wajib pagar batas ukuran/kedalaman/alias/duplicate key. | Memory-safe, tetapi ekosistem parser YAML ketat lebih kecil. |
| **Kontributor JS/TS & Maintenance Codex** | **Hambatan terendah:** 100% target pengguna (`npm`/`pnpm`) sudah memakai TS/Node; 1 bahasa untuk core, CLI, Action, dan fixture memudahkan review/triage bersama Codex. | Hambatan kontribusi lebih tinggi dari komunitas JS/TS; beban release pipeline lintas-target lebih besar untuk solo maintainer. | Hambatan kontribusi menengah-tinggi untuk maintainer JS/TS; ekosistem kurang natural untuk `npx`. |

### Rekomendasi Final Sumbu 1
**Pilih Opsi A: TypeScript ESM (`engines.node: ">=20"` untuk CLI `npx`, `runs.using: "node24"` untuk Action `dist/index.js`, dependensi produksi CLI minimal hanya `yaml`).**
- **Pagar Migrasi:** Jangan bangun hybrid Rust+TS di v0.1. Pertimbangkan rewrite core ke Rust **hanya** jika benchmark nyata menunjukkan TS melampaui batas performa/memori (`>2s` atau `>256 MB` RSS pada lockfile monorepo 5.000 entri).

---

## 2. Sumbu Keputusan 2 — Batas Arsitektur v0.1 (100% Offline) vs Seam v0.2

### Rekomendasi Final Sumbu 2: **Normalized Snapshot + Static Rule Registry**

#### 2.1 Alur Data & Pemisahan Trust Boundary (Disinkronkan dengan `03-spec.md` §2–§3)
```text
[Outer Layer: CLI / GitHub Action — Zero-Network pada v0.1.0]
  git rev-list --parents -n 1 HEAD  (Action: exact 2-parent merge check, fetch-depth: 2)
  git merge-base <base> <head>      (CLI / non-merge checkout, fetch-depth: 0)
  git diff --raw -z --no-renames --no-ext-diff --no-textconv <baseCommit> <headCommit> --
  validasi srcMode/dstMode (000000 | 100644 | 100755; symlink 120000 / gitlink 160000 => exit 2)
  git cat-file -s <oid> (cek <= 25 MiB) -> git cat-file blob <oid> (nol fs.readFile working tree)
        |
        v
[Core Engine — 100% Offline, Pure, Read-Only, Zero Token]
  Layer A Document Validation + LockfileAdapters (npm-v3, pnpm-v9) + PolicyAdapter
        | (parse base -> normalize -> drop raw AST; ulangi untuk head; Layer B delta validation)
        v
  Base ProjectSnapshot  vs  Head ProjectSnapshot  (Map / Object.create(null))
        |
        v
  DiffEngine (npm cascade 3-lapis, pnpm packages vs snapshots terpisah, multiset anti-decoy)
        |
        v
  ChangeSet   <=== [SEAM v0.2: Opt-In DeltaEnricher (nol HTTP client di v0.1)]
        |
        v
  Pipeline: 28 Atomic Rules -> Explicit Suppressions -> Per-Change Dedup -> Threshold -> Decision
        |
        v
  ScanReport { status, decision, summary, files, findings, diagnostics, suppressions, offlineScope }
        |
        +---> Terminal Reporter (stdout, <80 char)
        +---> JSON v1.0 Reporter (stdout, deterministik code-point order)
        +---> Markdown Reporter ($GITHUB_STEP_SUMMARY <512 KiB UTF-8, sanitasi penuh)
        +---> Annotations Reporter (::error:: Diagnostics dulu, cap 9+1 per level)
        +---> Action Scalar Outputs ($GITHUB_OUTPUT)
```

#### 2.2 Model Domain Inti & Kejujuran Bukti (`Evidence<T>`)
Model `Evidence<T> = present(value) | absent | unsupported | unknown` memisahkan secara tegas antara field absen (npm tanpa `hasInstallScript`), tidak didukung skema (pnpm v9 registry install scripts), dan tidak dapat dievaluasi secara aman (`unknown` pada delta PR → fail-closed `exit 2`). Pada pnpm v9.0, `LockSnapshot` memisahkan tabel **`packages`** (diindeks package key) dan **`snapshots`** (diindeks snapshot key untuk `patched`/`optional`, dengan agregasi temuan per `pkg@version`).

#### 2.3 Cakupan Policy Adapter Lokal v0.1 (Zero Network & Zero Secret Leak)
Adapter kebijakan **hanya membaca allowlist field keamanan** dan membuang seluruh isi lain (penghapusan file kebijakan memperlakukan `head` sebagai kebijakan kosong agar `LD007`/`LD008`/`LD009` tetap terpicu; file kebijakan baru dievaluasi lewat baseline scan):
- **`pnpm-workspace.yaml`:** `allowBuilds`, `onlyBuiltDependencies`, `ignoredBuiltDependencies`, `dangerouslyAllowAllBuilds`, `trustPolicy`, `trustPolicyExclude`, `minimumReleaseAge`, `overrides`, `patchedDependencies`.
- **`package.json`:** `allowScripts` (validasi skema diverifikasi dari `npm/cli` v11.21+/v12 di Layer B), **top-level `overrides` (pohon kanonis bersarang)**, `pnpm.onlyBuiltDependencies`, `pnpm.neverBuiltDependencies`, `pnpm.overrides`, `pnpm.patchedDependencies`.
- **`pnpm-lock.yaml`:** `overrides` & `patchedDependencies` (termasuk field `path` dan **`hash`**).
- **`.npmrc`:** strict allowlist ingestion sejak scan baris awal (`ignore-scripts`, `registry`, `@<scope>:registry`), strip `userinfo@`, larangan menyalin baris mentah ke `PolicySnapshot`/`Diagnostic`, fail-closed `exit 2` pada `${ENV_VAR}`, nilai ambigu, dan duplicate security key.

#### 2.4 Kontrak Seam Multi-Ecosystem & Opt-In Network v0.2
- **Seam Adapter Lockfile:** `npm-v3`, `pnpm-v9` → v0.2+: `uv-lock`, `cargo-lock`.
- **Seam Opt-In Network v0.2 (`DeltaEnricher` — nol HTTP client di v0.1):** Menerima hanya paket berubah dari `ChangeSet` untuk memeriksa packument install scripts dan npm provenance downgrade (menghindari lonjakan ~2,3 GB RSS `pnpm/pnpm#16656`); dilarang fetch URL tarball arbitrer dari PR.
- **Seam Config File v0.2 (opsional):** Jika nanti mendukung `.lockdiff-guard.json`, wajib dibaca ketat dari `baseCommit` via Git object store.

#### 2.5 Struktur Direktori Minimal (`karpathy-guidelines`)
```text
src/
  adapters/     npm.ts | pnpm.ts | policy.ts | git.ts
  core/         model.ts | canonical.ts | diff.ts | scan.ts | limits.ts
  rules/        index.ts | scripts.ts | policy.ts | sources.ts | integrity.ts | binaries.ts | aliases.ts
  reporters/    terminal.ts | markdown.ts | json.ts | annotations.ts
  cli.ts
  action.ts
tests/
  fixtures/     npm/ | pnpm/ | policy/ | malformed/ | golden/
```

---

## 3. Sumbu Keputusan 3 — Strategi Diffing, Model Risiko & Keamanan Fork PR

### 3.1 Strategi Diffing & Identitas Paket (Disinkronkan dengan `03-spec.md` §5)
- **Two-dot `git diff --raw -z` + Semantic Snapshot Diff** dari blob Git object store (nol `fs.readFile` working tree).
- **npm v3:** Cascade 3-lapis — (1) exact locator `packages[path]`, (2) unique 1-to-1 `(effectiveName, version)` untuk pure hoisting, (3) pengelompokan `effectiveName` (1-to-1 unik atau **multiset anti-decoy-sibling `countAdded(attr) > countRemoved(attr)`**).
- **pnpm v9.0:** Tabel `packages` (exact key → `effectiveName` 1-to-1 atau multiset anti-decoy-sibling) dipisahkan dari tabel `snapshots` (agregasi `patched: true` per `pkg@version` + jumlah peer contexts).
- **Lockfile terhapus (`dstMode === 000000`):** Lewati parsing `base` (status `deleted`, tidak `exit 2`); lockfile baru (`srcMode === 000000`) menjalani baseline scan aturan absolut/penambahan.

### 3.2 Model Klasifikasi Risiko — 28 Rule Atomik (`1 ID = 1 Severity`)
- **Distribusi:** `2 Critical` (`LD006`, `LD013`), `19 High` (`LD001`, `LD003`–`LD005`, `LD007`–`LD008`, `LD010`–`LD012`, `LD014`–`LD015`, `LD018`–`LD023`, `LD032`, `LD040`), `6 Medium` (`LD002`, `LD009`, `LD016`–`LD017`, `LD030`–`LD031`), `1 Info` (`LD041`) — subtotal `9 Lifecycle/Policy + 11 Sumber/Host + 3 Integritas + 5 Binary/Alias = 28 ID`. Detail predikat lengkap dikunci di `docs/planning/03-spec.md` §4 & §6.
- **Pipeline Normatif:** `Candidate Findings -> Explicit Suppressions (--ignore-rule, --allow-host HTTPS-only) -> Per-Change Deduplication -> Severity Threshold (--fail-on) -> Final Decision & Precedence`.
- **Kontrak Exit Code & Precedence Lintas-File:** Tetap evaluasi seluruh file target walau 1 file `incomplete`. `0` = Pass · `1` = Block (`blockingCount > 0` saat `status === "complete"`) · `2` = Error/Incomplete (menang atas exit `1` sambil tetap menampilkan jumlah blocking findings dari file lain).

### 3.3 Keamanan GitHub Action, Allowlist v0.1 & Graceful Degradation pada Fork PR
- **Trigger:** Hanya `on: pull_request` dengan `permissions: { contents: read }` (`pull_request_target` ditolak permanen).
- **Workflow Adopsi 10 Baris (100% Zero-Network pada `v0.1.0`):**
  ```yaml
  name: Lockfile Guard
  on: pull_request
  permissions: { contents: read }
  jobs:
    lockdiff:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v4
          with: { fetch-depth: 2 }
        - uses: OWNER/lockdiff-guard@v0.1.0
  ```
  *(Gunakan `fetch-depth: 0` bila workflow melakukan checkout eksplisit ke `github.event.pull_request.head.sha`.)*
- **Konfigurasi Minimal v0.1 (Tanpa Config File Repo):** 4 opsi via CLI/Action (`--fail-on`, `--allow-host` exact canonical `hostname[:port]` HTTPS-only tanpa wildcard, `--ignore-path` glob POSIX anti-ReDoS, `--ignore-rule` ID valid); nilai invalid fail-closed `exit 2`; supresi selalu dilaporkan transparan di seluruh output dan tidak pernah membungkam `exit 2`.
- **Fork PR & Rilis Bertahap:** Pada `v0.1.0`, seluruh output utama (Terminal, `$GITHUB_STEP_SUMMARY`, Workflow Annotations, scalar `$GITHUB_OUTPUT`) bekerja penuh pada fork PR dengan `contents: read` dan **nol kode HTTP client**. Built-in opt-in PR Comment (`comment: false` default, marker + verifikasi bot author + body-hash dedup + stale-SHA check + fork `403` graceful skip) dikunci kontraknya sebagai fast follow-up **`v0.1.1`**.

---

## 4. Sumbu Keputusan 4 — Desain UX/DX Output & Kejujuran Sinyal (`frontend-design` *principles-only*)

Prinsip: **struktur visual = informasi** (kolom sejajar, tanpa emoji dekoratif, tanpa *middle-dot* `A · B`, tanpa ALL-CAPS eyebrow), **kalimat aktif**, **batas `<80` karakter** untuk CLI, **urutan kanonis code-point lintas OS**, sanitasi anti-injection ketat pada Workflow Annotations & Markdown, serta **kejujuran eksplisit atas batas offline**.

### 4.1 Ringkasan Kontrak Output `v0.1.0`
- **CLI Terminal (`text`, `<80` char):** Menampilkan headline keputusan (`PASSED` / `BLOCKED` / `INCOMPLETE`), daftar temuan terurut kanonis (`before -> after` + aksi konkret), ringkasan **Offline Scope** & **Suppressions**, dan exit code (`0`/`1`/`2`).
- **JSON (`--format json`, `schemaVersion: "1.0"`):** Tepat 1 objek JSON valid pada `stdout` untuk seluruh exit code (`0`/`1`/`2`), termasuk kegagalan `parseArgs` bila `--format json` valid terdeteksi lewat pre-scan.
- **GitHub Job Summary (`$GITHUB_STEP_SUMMARY`):** Sanitasi penuh karakter kontrol, `|`, newline, backtick, dan HTML mentah; **Decision Headline**, **Offline Scope**, dan **Suppressions** diletakkan di bagian atas agar tidak pernah terpotong oleh batas `<512 KiB` UTF-8 (`Buffer.byteLength`).
- **GitHub Annotations (`::error::`/`::warning::`):** Escape wajib (`%`, `\r`, `\n`, `:`, `,`); `Diagnostic` (`level: "error"`) di-emit **lebih dulu** sebelum blocking findings; kuota ketat 9 + 1 overflow summary per level.
- **GitHub PR Comment (`v0.1.1`):** Mengikuti template ringkas + sanitasi yang sama dengan Job Summary serta marker anti-hijack (`<!-- lockdiff-guard:report:v1 -->` + verifikasi bot author).

### 4.2 Tabel Kejujuran Sinyal (Wajib Ditegakkan di Seluruh Reporter)

| Fakta Struktural | Kalimat yang Digunakan | Klaim yang Dilarang |
|---|---|---|
| `hasInstallScript: {absent, false} -> true` | `Install script flag appeared` | `Malicious postinstall detected` |
| `hasInstallScript` tidak ada | `Install script flag absent` | `No install scripts` |
| Paket registry `pnpm-lock.yaml` v9.0 | `Registry install scripts not observable offline` | `No lifecycle script changes` |
| Perubahan host `resolved` / `tarball:` | `Resolved host changed` | `Package hijacked` |
| Scan bersih (`0` temuan) | `No risky structural or policy changes found` | `All dependencies are safe` |

---

## 5. Status Poin Keputusan Terbuka (Selesai di Tahap 3)
Seluruh 6 poin terbuka Tahap 2 plus 3 fokus tambahan dan 20 temuan audit adversarial (`CRIT-1`–`CRIT-10` Titik 1 + 10 temuan Titik 2) telah diselesaikan dan dikunci secara normatif pada [docs/planning/03-spec.md](03-spec.md).
