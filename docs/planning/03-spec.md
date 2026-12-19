# `docs/planning/03-spec.md` — Spesifikasi Teknis `lockdiff-guard` (`v0.1.0`)

> **Status:** Approved & Patched (Tahap 3 `/grill-me` Branch 1–8 + Titik Audit 1 & 2 + Patch Red-Team Tahap 4 `P4-01`–`P4-09`) — Single Source of Truth bersama `00-skills-map.md`, `01-research.md`, `02-design.md`, dan `04-threat-model.md`.
> **Dasar Fakta:** `docs/planning/00-skills-map.md`, `docs/planning/01-research.md`, `docs/planning/02-design.md`, `docs/planning/04-threat-model.md`.

## 1. Scope, Target Runtime & Batas Rilis
- **`v0.1.0` (100% Zero-Network End-to-End):**
  - **CLI (`npx lockdiff-guard`):** TypeScript ESM murni, `engines.node: ">=20"` (diuji pada matriks CI Node 20, 22, dan 24; nol API eksklusif Node 22/24), argumen via `node:util` `parseArgs`, dependensi produksi CLI minimal (**hanya `yaml`**).
  - **GitHub Action:** `runs: { using: "node24", main: "dist/index.js" }`, **nol kode HTTP client** di bundle `v0.1.0`, hanya `on: pull_request`, `permissions: { contents: read }`.
  - **Target File:** Lockfile (`package-lock.json` v3, `pnpm-lock.yaml` v9.0) dan file kebijakan lokal (`pnpm-workspace.yaml`, `package.json` [`allowScripts`, top-level `overrides`, `pnpm.*`], `.npmrc` [`ignore-scripts`, `registry`, `@<scope>:registry`]).
  - **Output `v0.1.0`:** Terminal (`text`, `<80` char), Markdown (`markdown` / `$GITHUB_STEP_SUMMARY`), JSON (`json`, `schemaVersion: "1.0"`), Workflow Annotations (`::error::` / `::warning::`), dan scalar Action outputs (`$GITHUB_OUTPUT`).
- **`v0.1.1` (Fast Follow-Up — Kontrak Terkunci di §8.3):** Built-in opt-in PR Comment (`comment: false` default) via GitHub Issues Comments API (wajib memenuhi gerbang `TM-13` / `T-COMMENT-01`).
- **`v0.2.0` (Seam Terkunci, Tidak Diimplementasikan di v0.1):** Adapter `uv.lock` / `Cargo.lock`, opt-in `DeltaEnricher` (packument install scripts + npm provenance downgrade khusus delta PR, wajib memenuhi gerbang `TM-14` / `T-ENRICH-01`), serta opsional `.lockdiff-guard.json` yang dibaca ketat dari `baseCommit`.

---

## 2. Kontrak Akuisisi Git (`src/adapters/git.ts`) — *Termasuk Patch `P4-01` & `P4-02`*
1. **Hardening Eksekusi & Stripped Environment (`P4-01`):**
   - Seluruh pemanggilan git wajib memakai `execFile('git', args, { maxBuffer, timeout: 10_000, windowsHide: true, env })` tanpa shell interpolation.
   - Bangun `env` subprocess dari **allowlist lintas-OS minimal**: `PATH`, `HOME`, `USERPROFILE`, `SystemRoot`, `COMSPEC`, `PATHEXT`, `TEMP`, `TMP` (hanya yang terdefinisi pada proses induk) ditambah konstanta keras `LC_ALL=C`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_TERMINAL_PROMPT=0` — **jangan pernah meneruskan `GITHUB_TOKEN`, secrets, `GIT_EXTERNAL_DIFF`, atau `GIT_CONFIG_PARAMETERS`**.
   - Tolak ref kosong atau berawalan `-` di level JS sebelum memanggil `git rev-parse --verify --end-of-options <ref>^{commit}`.
2. **Resolusi `baseCommit` & `headCommit` (Zero-Network):**
   - **CLI lokal:** `--base <ref>` wajib eksplisit (absen → `exit 2`); `--head <ref>` default `HEAD`. Default menghitung `baseCommit = git merge-base <baseResolved> <headResolved>` (kecuali `--no-merge-base`, memakai `<baseResolved>` langsung). Jika `merge-base` gagal (shallow clone / unrelated histories) → fail-closed `exit 2`.
   - **GitHub Action (`on: pull_request`):** Setelah validasi event (§8.1 `P4-08`), jalankan `git rev-list --parents -n 1 HEAD`.
     - Jika tepat **2 parent** dengan `parent1 === event.pull_request.base.sha` **dan** `parent2 === event.pull_request.head.sha` (synthetic PR merge commit GitHub): kunci `baseCommit = parent1`, `headCommit = HEAD` *(bekerja cepat pada `fetch-depth: 2` dan `fetch-depth: 0`)*.
     - Jika tidak cocok (mis. checkout eksplisit ke `head.sha`): hitung `baseCommit = git merge-base <event.base.sha> <event.head.sha>` dan `headCommit = <event.head.sha>` *(membutuhkan `fetch-depth: 0`)*.
     - Jika parent/ancestor tidak tersedia lokal (`fetch-depth: 1`): fail-closed **`exit 2`** dengan pesan 1 baris `Set fetch-depth: 2 (or 0) on actions/checkout`. **Dilarang menjalankan `git fetch`.**
3. **File Discovery, Casing Ambiguity & Mode Validation (`P4-01`, `P4-02`):**
   - Jalankan **two-dot** `git diff --raw -z --no-renames --no-ext-diff --no-textconv <baseCommit> <headCommit> --`. Tolak setiap record `--raw -z` yang terpotong/malformed → `Diagnostic` (`GIT_MALFORMED_DIFF_RECORD`) + `incomplete` (`exit 2`).
   - Cocokkan basename target & segmen `node_modules` secara **case-insensitive**: abaikan segmen `node_modules` (case-insensitive), lalu terapkan `--ignore-path <glob>` (path yang diabaikan tetap dicatat sebagai `changeKind: "ignored"` pada `files[]` & `suppressions`). Jika sebuah path target memakai **casing non-kanonis** (mis. `PACKAGE-LOCK.JSON`, `.NPMRC`) atau dua path berubah **bertabrakan secara case-insensitive** (mis. `package-lock.json` & `Package-Lock.json`) → emit `Diagnostic` (`level: "error"`, `code: "GIT_AMBIGUOUS_PATH_CASING"`) + `incomplete` (`exit 2`), jangan pernah menggabungkan atau mengabaikannya secara diam-diam.
   - **Validasi `srcMode` & `dstMode` WAJIB berjalan SEBELUM pengecualian skip deleted lockfile (`P4-01`):** hanya izinkan `000000` (absent), `100644`, atau `100755`. Jika salah satu sisi `120000` (symlink — termasuk deleted symlink `120000 -> 000000`), `160000` (submodule/gitlink), atau mode tak dikenal → emit `Diagnostic` (`level: "error"`, `code: "GIT_UNSAFE_FILE_MODE"`), tandai `status = "incomplete"` (`exit 2`), dan jangan pernah parse.
4. **Akuisisi Blob Murni dari Git Object Store & Strict UTF-8/NUL (`P4-01`, `P4-02`):**
   - **Pengecualian lockfile terhapus (`dstMode === 000000` & `srcMode` valid regular file):** Untuk **lockfile** yang dihapus, lewati akuisisi/parsing `base` dan catat `changeKind: "deleted"` pada `files[]` (tidak memicu `exit 2` walau lockfile lama berversi v1/v2). Untuk **policy file** yang dihapus, `base` **wajib** dibaca & di-parse normal (dan `head` dianggap kosong) agar penghapusan proteksi tetap diaudit (`LD007`, `LD008`, `LD009`).
   - Untuk setiap `<oid>` yang dibaca: cek `git cat-file -s <oid>` terlebih dahulu terhadap `MAX_FILE_BYTES = 26_214_400` (25 MiB) dan sisa anggaran agregat `MAX_TOTAL_BYTES = 67_108_864` (64 MiB). Baca buffer mentah lewat `git cat-file blob <oid>`, verifikasi **`buffer.byteLength === expectedSize`** (`P4-01`), tolak byte NUL `0x00` (`BLOB_CONTAINS_NUL`), dan dekode ketat via `new TextDecoder('utf-8', { fatal: true })` (`BLOB_INVALID_UTF8`) — seluruh kegagalan memicu `Diagnostic` (`level: "error"`) + `incomplete` (`exit 2`). Parse `base` → normalisasi → lepas AST mentah, lalu ulangi untuk `head`.

---

## 3. Hardening Parser, Validasi 2-Layer & Matriks `Evidence<T>` — *Termasuk Patch `P4-03`, `P4-04`, `P4-05`*
- **Resource Caps Per-File & Agregat Per-Invocation (`P4-03`):**
  - Per-file: `MAX_FILE_BYTES = 25 MiB`, `MAX_DEPTH = 64`, `MAX_ENTRIES = 100_000`, `MAX_SCALAR_BYTES = 1 MiB` (per string/scalar).
  - Agregat per-invocation: **`MAX_LOCKFILES = 50`**, **`MAX_POLICY_FILES = 500`**, **`MAX_TOTAL_BYTES = 64 MiB`**, **`MAX_GIT_TIMEOUT_MS = 10_000`** per subprocess `git`. Jika batas agregat tercapai, tandai cakupan tersisa sebagai belum diperiksa + `Diagnostic` (`LIMIT_AGGREGATE_EXCEEDED`) + `status = "incomplete"` (`exit 2`).
  - Seluruh matcher (glob `--ignore-path`, URL, pola registry, SRI) wajib memiliki **kompleksitas linear `O(n)`** tanpa nested regex quantifiers (anti-ReDoS).
- **Layer A — Validasi Struktural Tingkat Dokumen (Selalu Fail-Closed `exit 2` pada setiap file non-deleted yang dibaca):**
  - **JSON (`package-lock.json`, `package.json`):** Single-pass scanner sebelum `JSON.parse`: verifikasi depth `<= 64`, panjang scalar `<= 1 MiB`, deteksi duplicate key **setelah unescape** (menangkap `"\u0061"` vs `"a"`), lacak key per objek dengan `Set`. Setelah `JSON.parse`, baca properti hanya dengan `Object.hasOwn` dan pindahkan seluruh struktur ke `Map` / `Object.create(null)`.
    - `package-lock.json`: wajib `lockfileVersion === 3` (integer) dan `packages` berupa plain object map (bukan array/primitif).
    - `package.json`: di Layer A cukup wajibkan root berupa plain object (bukan array/primitif); validasi tipe field kebijakan (`allowScripts`, `overrides`, `pnpm`) dilakukan di **Layer B (delta-dependent)** agar edit non-kebijakan pada `package.json` tidak memicu `exit 2`. *(Catatan implementasi: verifikasi bentuk skema aktual `allowScripts` milik `npm/cli` v11.21+/v12 langsung dari source/fixture resmi sebelum menulis kode policy adapter.)*
  - **YAML (`pnpm-lock.yaml`, `pnpm-workspace.yaml`) (`P4-04`):** Wajib menggunakan **`YAML.parseDocument`** dengan opsi single-document strict (tolak multi-doc `---`), `schema: 'core'`, `uniqueKeys: true`, `maxAliasCount: 0`, `merge: false`, `customTags: []`. Lakukan **AST pre-walk sebelum `.toJS()`** untuk memverifikasi `depth <= 64`, `nodeCount <= 100_000`, `scalarLength <= 1 MiB`, serta **menolak mapping key non-string** (seperti `123:` atau `true:`) pada seluruh peta keamanan tanpa coercion implisit. Pindahkan hasil ke `Map` / `Object.create(null)`.
    - `pnpm-lock.yaml`: wajib `lockfileVersion === '9.0'` atau number `9` (dari skalar `9.0`), `packages` & `snapshots` bila ada wajib object map.
  - **`.npmrc` (`P4-05`):** Strict allowlist ingestion sejak scan baris awal (hanya `ignore-scripts`, `registry`, `@<scope>:registry`; dukung komentar `#`/`;` dan bare boolean `ignore-scripts` = `true`; buang seluruh key lain secara instan). Tolak interpolasi `${ENV_VAR}`, nilai ambigu/invalid pada key keamanan, dan **duplicate security key** → `Diagnostic` + `incomplete` (`exit 2`). Strip `userinfo@` pada URL; **dilarang** menyalin teks baris mentah `.npmrc`, pesan exception mentah parser/runtime, maupun `stderr` Git ke `PolicySnapshot`, `Finding`, atau `Diagnostic` (hanya kode error terstruktur + `file` + `key`/`lineNumber` aman).
- **Layer B — Validasi Field Tingkat Entri (Delta-Dependent, `P4-04`):**
  - Jalankan pemeriksaan keselamatan struktural tingkat dokumen (Layer A) lebih dulu sebelum optimasi deep-equal. Untuk key entri atau field kebijakan (`allowScripts`, `overrides`, `pnpm`) yang ada di `base` maupun `head`, bandingkan structural deep-equal atas nilai mentahnya: jika **100% identik** (entri/kebijakan tak tersentuh di luar delta PR), lewati validasi field.
  - Untuk setiap entri/kebijakan yang **ditambahkan, dimodifikasi, atau tidak dapat dibuktikan identik** (termasuk entri `base` terhapus yang identitas `effectiveName`-nya gagal diekstrak sehingga memengaruhi cascade matching): field keamanan bertipe/format tak terduga menghasilkan **`Evidence.unknown`** + `Diagnostic` (`level: "error"`) → `status = "incomplete"`.
  - **`Evidence.unsupported`** (mis. install script paket registry pada `pnpm-lock.yaml` v9.0, atau `binNames` pada pnpm v9.0) adalah batas skema normal yang dilaporkan di `offlineScope` dan **tidak pernah** menghasilkan `exit 2`.
- **Evaluasi Lintas-File & Precedence Akhir:**
  - Engine **tetap mengevaluasi seluruh file target lain** selama anggaran keamanan agregat masih tersedia walau 1 file memicu `incomplete`.
  - Precedence akhir: `status === "incomplete"` → `decision = "error"`, **`exit 2`** (sambil menampilkan jumlah blocking findings dari file lain secara eksplisit, mis. `INCOMPLETE — 2 blocking findings also detected`); jika `status === "complete"` dan `blockingCount > 0` → `decision = "block"`, **`exit 1`**; selain itu → `decision = "pass"`, **`exit 0`**.

---

## 4. Kontrak Kanonisasi Bersama (URL, Path, SRI, `bin`, Policy) — *Termasuk Patch `P4-05` & `P4-07`*
1. **Kanonisasi URL & Redaksi Publik (`LD010`, `LD011`, `LD014`, `LD015`, `LD016`, `LD019`, `--allow-host`):**
   - Parse dengan WHATWG `new URL(...)` (URL tidak valid pada delta → `Evidence.unknown` → `exit 2`).
   - Strip `userinfo@` segera setelah parsing (tidak pernah disimpan).
   - **Pemisahan Internal vs Publik (`P4-05`):** Secara internal, `canonicalPathQuery` menyimpan query parameters terurut `(key, value)` (mempertahankan nilai berulang) untuk perbandingan presisi `LD019(a)`. Pada seluruh **sink publik** (`text`, `markdown`, `json`, `annotations`), seluruh nilai parameter query URL wajib direduksi (`?key=<redacted>`) agar token query tidak pernah bocor!
   - `canonicalHostPort`: `hostname.toLowerCase()` dengan menghapus 1 trailing dot DNS (`registry.example.` → `registry.example`) + `:` + `effectivePort` (`443` untuk `https:`, `80` untuk `http:`).
   - Klasifikasi **URL tarball berpola registry standar (npm)** untuk `LD019(b)/(c)`: scheme `https:`, matcher linear `O(n)` memverifikasi segmen tepat sebelum `/-/` adalah `<pkgName>` (decode `%2F`/`%2f` → `/` pada scoped package `@scope%2Fpkg`) dan akhiran `/-/<file>.tgz`.
   - Klasifikasi **git / `gitHosted` (`P4-07`):** sumber `GitResolution`, URL ber-scheme `git:`/`git+https:`/`git+ssh:`/`ssh:`, atau `TarballResolution` dengan `gitHosted === true` / host `codeload.github.com`, `github.com`, `gitlab.com`, `bitbucket.org`. Normalisasi **case-insensitive `owner/repo` HANYA berlaku pada 4 penyedia terverifikasi tersebut** (strip akhiran `.git`); untuk host git kustom lainnya, **pertahankan path repo case-sensitive** agar tidak terjadi normalisasi lossy.
2. **Kanonisasi Path Lokal (`LD013`, `LD023`):**
   - Hapus prefix `file:` bila ada; jalankan percent-decoding terikat (maks 2 pass; jika ada `%00`, malformed `%XX`, atau hasil pass 2 berbeda dari pass 1 → fail-closed sebagai `LD013` jika mengandung indikasi path escape atau `Evidence.unknown` → `exit 2`).
   - Normalisasi `\` → `/`.
   - Langsung picu **`LD013` (`Critical`)** jika path hasil decode dimulai dengan `/` (POSIX absolut), `//` (UNC `\\server\share` / `//server/share`), `^[A-Za-z]:/` (Windows drive absolut), atau **`^[A-Za-z]:[^/]` (Windows drive-relative seperti `C:relative`)**.
   - Untuk path relatif murni, gabungkan dengan direktori lockfile relatif dari git repo root lalu resolve segmen `.` dan `..` secara leksikal; jika menembus keluar dari repo root → **`LD013` (`Critical`)**.
3. **Kanonisasi Himpunan SRI (`LD020`, `LD021`, `LD022`):**
   - Pecah berdasarkan whitespace ASCII menjadi himpunan unik `{ alg: lowercase, digest }` (urutan token & spasi tidak berpengaruh). Token tidak sesuai pola linear `^(sha512|sha384|sha256|sha1)-[A-Za-z0-9+/]+=*$` pada delta → `Evidence.unknown` → `exit 2`.
   - **Tabel Keputusan Normatif SRI (untuk paket dengan nama, versi, dan sumber/URL kanonis identik):**
     | Kondisi `base -> head` | Hasil Normatif |
     |---|---|
     | Himpunan identik (termasuk reorder token) | Aman (0 temuan) |
     | `sha512` tetap identik 100%, hanya menambah `sha1` | **Aman (0 temuan; dikecualikan dari `LD021` & `LD022`)** |
     | Seluruh `sha512` hilang dan hanya tersisa `sha1` | **`LD021` (`High`)** saja (dedup terhadap `LD022`) |
     | Seluruh integrity hilang pada sumber sebanding | **`LD020` (`High`)** (dedup bila `LD012`/`LD023` aktif) |
     | Perubahan/penambahan/penghapusan digest kuat (`sha512`/`sha384`/`sha256`) atau substitusi digest `sha1` saja | **`LD022` (`High`)** |
4. **Kanonisasi `bin` npm (`LD030`):**
   - `"bin": "./cli.js"` dinormalisasi menjadi `{ [stripScope(effectiveName)]: normalizePosixRelPath("./cli.js") }` (`./bin/cli.js` == `bin/cli.js`).
5. **Kanonisasi `overrides` & `patchedDependencies` (`LD018`):**
   - Top-level `package.json` `overrides` (mendukung objek *nested selector*), `package.json` `pnpm.overrides`, `pnpm-workspace.yaml` `overrides`, dan `pnpm-lock.yaml` `overrides` dibandingkan lewat serialisasi pohon kanonis (key terurut code-point order, mengabaikan urutan key).
   - `patchedDependencies` dibandingkan pada seluruh struktur `(key -> path & hash)` sehingga penggantian file patch maupun perubahan `hash` isi file `.patch` pada `pnpm-lock.yaml` v9.0 keduanya tertangkap.

---

## 5. Model Identitas, Relokasi & `DiffEngine` — *Termasuk Patch `P4-06`*
- **npm v3 (`packages` map):**
  - `effectiveName = explicitName ?? derivedPkgNameFromLocator`.
  - **Cascade 3-Lapis:**
    1. **Lapis 1:** Exact locator match (`packages[path]`).
    2. **Lapis 2:** Sisa `removed` & `added` dipasangkan 1-ke-1 unik berdasarkan `(effectiveName, version)` (menangkap *pure hoisting* + tetap menjaga `LD022`).
    3. **Lapis 3:** Sisa setelah Lapis 2 dikelompokkan berdasarkan `effectiveName`. Jika `removed.length === 1 && added.length === 1` → pasangkan sebagai `modified`. Jika multi-kandidat (keduanya non-empty) → jalankan **Multiset Anti-Decoy-Sibling + Tuple Conservation Check**.
- **pnpm v9.0 (2 Tabel Terpisah):**
  - **Tabel `packages`:** Exact package key match dulu; sisa dikelompokkan per `effectiveName` (1-ke-1 unik jika tunggal; jika multi-kandidat → **Multiset Anti-Decoy-Sibling + Tuple Conservation Check**).
  - **Tabel `snapshots`:** Khusus melacak `patched: true` & `optional` per instance sampai evaluasi perbedaan selesai; temuan `patched: true` baru diagregasikan per base package key (`pkg@version`, mengabaikan suffix peer) dengan pesan jumlah konteks terdampak (*"patched across N peer snapshots"*).
- **Multiset Anti-Decoy-Sibling & Tuple Conservation Check (`P4-06`):**
  - Untuk pool unmatched `removed` dan `added` pada `effectiveName` yang sama (keduanya non-empty):
    1. Hitung kardinalitas tiap atribut risiko dan terbitkan finding agregat bila **`countAdded(attr) > countRemoved(attr)`** sesuai pemetaan katalog:
       - `hasInstallScript === true` (npm) → `LD001` (`High`)
       - `prepare === true` (pnpm) → `LD003` (`High`)
       - Host baru yang tidak ada di `removed` (npm) → `LD010` (`High`)
       - Sumber `tarball` non-registry → `LD011` (pnpm, `High`) / `LD019` (npm, `High`)
       - Sumber `git` → `LD012` (`High`)
       - Sumber `directory`/`file:` → `LD023` (`High`)
       - Sumber `BinaryResolution` (pnpm) → `LD032` (`High`)
       - `bin` / `hasBin` bertambah → `LD030` / `LD031` (**tetap `Medium`**, tidak dinaikkan ke `High`)
    2. **Konservasi Tuple Keamanan (`P4-06`):** Bandingkan pula multiset **tuple atribut keamanan** `(installFlag, prepareFlag, sourceKind, canonicalHostPort, canonicalRepo, binFlag)` antara `removed` dan `added`. Jika kardinalitas per-atribut tidak meningkat tetapi multiset tuple berbeda (indikasi pertukaran atribut silang antar-entri yang tidak dapat dipasangkan unik) → emit `Diagnostic` (`level: "error"`, `code: "DIFF_AMBIGUOUS_SECURITY_SWAP"`) + `status = "incomplete"` (`exit 2`), tidak pernah diam-diam `pass`.

---

## 6. Katalog 28 Rule Atomik (`1 ID = 1 Severity`) & Pipeline Evaluasi — *Termasuk Patch `P4-06`*

**Invarian Wajib (diuji otomatis di test suite):** `RULES.length === 28`, seluruh ID unik, setiap ID memiliki tepat 1 severity (`2 Critical, 19 High, 6 Medium, 1 Info`), dan validasi `--ignore-rule` bersumber langsung dari katalog tunggal ini.

**Urutan Pipeline Normatif & Invarian Monotonicity (`P4-06`):**
`1. Candidate Findings` → `2. Explicit Suppressions (--ignore-rule, --allow-host HTTPS-only)` → `3. Monotonic Per-Change Deduplication (pada (file, locator/changeKey) yang sama; wajib mempertahankan severity maksimum dan seluruh ruleId aktif yang digabung — unsuppressed blocking evidence tidak boleh pernah turun menjadi pass)` → `4. Severity Threshold (--fail-on)` → `5. Final Decision & Precedence`.

| Grup (Subtotal) | ID | Severity | Kondisi Normatif | Baseline File Baru? | `--allow-host` (HTTPS-only)? |
|---|---|---|---|:---:|:---:|
| **Lifecycle & Policy (9)** | `LD001` | **High** | npm eksisting: `hasInstallScript` `{absent, present(false)} -> present(true)` (termasuk multiset Lapis 3). | Tidak | Tidak |
| | `LD002` | **Medium** | npm baru: membawa `hasInstallScript: true`. | Ya | Tidak |
| | `LD003` | **High** | pnpm: paket baru/berubah membawa `prepare: true` (git/tarball). | Ya | Tidak |
| | `LD004` | **High** | pnpm: `allowBuilds` `{absent, false} -> true` atau penambahan entri ke `onlyBuiltDependencies`. | Ya (policy) | Tidak |
| | `LD005` | **High** | npm `package.json`: penambahan persetujuan ke `allowScripts` (sorot khusus entri unpinned tanpa `@version`). | Ya (policy) | Tidak |
| | `LD006` | **Critical** | `pnpm-workspace.yaml`: `dangerouslyAllowAllBuilds` menjadi `true`. | Ya (policy) | Tidak |
| | `LD007` | **High** | `.npmrc` matriks `ignore-scripts`: `true -> false`, `true -> absent` (termasuk hapus `.npmrc`), atau `absent -> false` (file baru maupun eksisting). | Ya (policy) | Tidak |
| | `LD008` | **High** | `pnpm-workspace.yaml`: `trustPolicyExclude` bertambah, atau `trustPolicy: no-downgrade` dihapus/diturunkan (termasuk hapus file). | Ya (policy) | Tidak |
| | `LD009` | **Medium** | `pnpm-workspace.yaml`: `minimumReleaseAge` diturunkan atau dihapus (termasuk hapus file). | Tidak | Tidak |
| **Sumber & Host (11)** | `LD010` | **High** | npm: `canonicalHostPort` pada `resolved` berubah. | Tidak | **Ya** (tujuan HTTPS) |
| | `LD011` | **High** | pnpm: beralih dari `RegistryResolution` ke `TarballResolution`. | Tidak | **Ya** (tujuan HTTPS) |
| | `LD012` | **High** | npm/pnpm: sumber `registry` beralih ke `git`. | Tidak | Tidak |
| | `LD013` | **Critical** | npm/pnpm: `DirectoryResolution`/`file:` keluar repo root, path absolut (`/`, `C:/`), drive-relative (`C:foo`), atau UNC (`//server/share`). | Ya | Tidak |
| | `LD014` | **High** | npm/pnpm/policy: URL `resolved`/`tarball`/`.npmrc registry` baru atau berubah memakai `http://`. | Ya | Tidak |
| | `LD015` | **High** | `.npmrc` matriks `registry` / `@scope:registry`: `absent -> custom-non-default`, `urlA -> urlB`, atau `custom -> absent` (termasuk hapus `.npmrc`). | Ya (policy) | **Ya** (tujuan HTTPS) |
| | `LD016` | **Medium** | npm/pnpm: paket baru berasal dari `git` atau URL `tarball` non-registry. | Ya | **Ya** (khusus `tarball` HTTPS; **tidak** untuk `git`) |
| | `LD017` | **Medium** | npm/pnpm: `inBundle: true` baru atau `patched: true` baru di lockfile (pnpm diagregasi per `pkg@version`). | Ya | Tidak |
| | `LD018` | **High** | Penambahan **atau modifikasi nilai** pada `overrides` (termasuk top-level `package.json` bersarang) atau `patchedDependencies` (termasuk perubahan `path`/`hash` di `pnpm-lock.yaml`). | Ya (policy/lock) | Tidak |
| | `LD019` | **High** | **(a)** `canonicalPathQuery` berubah pada host & versi sama; **(b)** URL registry standar dengan `<pkgName> !== effectiveName`; **(c)** npm eksisting beralih dari URL registry standar → non-registry tarball (walau host sama & versi berubah); **(d)** `git`/`gitHosted` berpindah `host + owner/repo` (case-insensitive pada 4 penyedia terverifikasi, case-sensitive pada host kustom) walau versi berubah. | Ya (`(b)`) | Tidak |
| | `LD023` | **High** | npm/pnpm: paket eksisting beralih dari sumber eksternal (`registry`/`tarball`/`git`) → `DirectoryResolution`/`file:` di *dalam* workspace. | Tidak | Tidak |
| **Integritas (3)** | `LD020` | **High** | npm/pnpm: `integrity` hilang pada sumber sebanding (dedup bila `LD012`/`LD023` aktif pada perubahan sama). | Tidak | Tidak |
| | `LD021` | **High** | npm/pnpm: seluruh `sha512` hilang tersisa `sha1` saja (dedup terhadap `LD022`). | Tidak | Tidak |
| | `LD022` | **High** | npm/pnpm: himpunan SRI berubah pada nama, versi, & URL kanonis identik — kecuali penambahan `sha1` saja saat seluruh `sha512` tetap identik (dedup bila `LD019`/`LD021` aktif). | Tidak | Tidak |
| **Binary & Alias (5)** | `LD030` | **Medium** | npm: `bin` baru, nama perintah baru, atau perubahan target path pada nama perintah sama (kanonisasi string → map strip `@scope/` + POSIX path). | Ya | Tidak |
| | `LD031` | **Medium** | pnpm: `hasBin: true` baru pada paket. | Ya | Tidak |
| | `LD032` | **High** | pnpm: paket beralih ke atau baru menggunakan `BinaryResolution`. | Ya | Tidak |
| | `LD040` | **High** | npm: `effectiveName` berubah pada locator sama di kedua arah (`present -> absent`, `absent -> present`, `A -> B`). | Tidak | Tidak |
| | `LD041` | **Info** | npm: paket baru memakai alias (`explicitName !== derivedFolderName`). | Ya | Tidak |

---

## 7. Kontrak CLI, Allowlist & Skema JSON `"1.0"`

### 7.1 CLI (`node:util` `parseArgs({ strict: true, allowPositionals: false })`)
- **Flags:** `--base <ref>` *(wajib)*, `--head <ref>` *(default `HEAD`)*, `--no-merge-base`, `--format <text|markdown|json>` *(default `text`)*, `--fail-on <critical|high|medium|none>` *(default `high`)*, `--allow-host <hostname[:port]>` *(repeatable, exact canonical host+port, default port `443`, tolak wildcard/scheme/path/userinfo)*, `--ignore-path <glob>` *(repeatable, POSIX glob anti-ReDoS relatif repo root)*, `--ignore-rule <LDxxx>` *(repeatable, wajib ID valid dari 28 rule)*, `--version`, `--help`.
- **Fail-Closed Argument Error & Pre-Scan `--format json`:** Flag tak dikenal, positional nyasar, atau nilai flag tak valid selalu keluar dengan **`exit 2`**. Jika `parseArgs` gagal, lakukan pre-scan ringan pada `argv` mentah untuk mengecek keberadaan `--format json` / `--format=json` yang valid; jika ditemukan, tetap cetak tepat 1 objek JSON `"1.0"` valid ke `stdout` (`status: "incomplete"`, `decision: "error"`, `baseCommit: null`, `headCommit: null`, `diagnostics: [{ level: "error", code: "CLI_INVALID_ARGS", ... }]`). Fallback ke `stderr` hanya bila nilai `--format` sendiri tidak valid atau bukan `json`.

### 7.2 Skema Deterministik JSON `"1.0"` & Rumus Counter
```ts
type Severity = "critical" | "high" | "medium" | "info";
type ScanReportJsonV1 = {
  schemaVersion: "1.0";
  toolVersion: string;
  mode: "offline";
  baseCommit: string | null;
  headCommit: string | null;
  status: "complete" | "incomplete";
  decision: "pass" | "block" | "error";
  failOn: "critical" | "high" | "medium" | "none";
  summary: {
    blockingCount: number;
    warningCount: number;
    diagnosticErrorCount: number;
    bySeverity: Record<Severity, number>;
  };
  files: Array<{
    path: string;
    role: "lockfile" | "policy";
    format: "npm-v3" | "pnpm-v9" | "pnpm-workspace" | "package-json" | "npmrc" | "unknown";
    changeKind: "diff" | "baseline" | "deleted" | "ignored";
  }>;
  findings: Array<{
    ruleId: string;
    severity: Severity;
    file: string;
    subject: string;
    entryKey: string;
    before: string | null;
    after: string | null;
    message: string;
    action: string;
  }>;
  diagnostics: Array<{
    level: "error" | "info";
    code: string;
    file: string | null;
    entryKey: string | null;
    message: string;
  }>;
  suppressions: {
    allowHosts: string[];
    ignorePaths: string[];
    ignoreRules: string[];
    suppressedFindingCount: number;
    ignoredFileCount: number;
  };
  offlineScope: {
    npmV3: string;
    pnpmV9: string;
    provenanceAndCve: string;
  };
};
```
- **Rumus Counter (identik antara JSON `summary` & Action `$GITHUB_OUTPUT`):**
  - `blockingCount`: jumlah `findings` (pasca-supresi & dedup) dengan `severity >= failOn` (`0` bila `failOn === "none"`).
  - `warningCount`: jumlah `findings` (pasca-supresi & dedup) dengan `severity < failOn` dan `severity !== "info"` (bila `failOn === "none"`, seluruh `critical`/`high`/`medium` masuk `warningCount`; `info` selalu hanya di `bySeverity.info`).
  - `diagnosticErrorCount` (Action `diagnostic-count`): jumlah `diagnostics` dengan `level === "error"`.
- **Urutan Deterministik Lintas OS (Code-Point Order `a < b ? -1 : a > b ? 1 : 0`, BUKAN `localeCompare`):**
  - `findings`: `(severityRank, file, ruleId, subject, entryKey, message)`
  - `diagnostics`: `(levelRank, code, file ?? "", entryKey ?? "", message)`
  - `files`: `(path, role, changeKind)`
  - `suppressions.allowHosts / ignorePaths / ignoreRules`: code-point ascending.
- **Jaminan Zero-Secret (`P4-05`):** Seluruh field output tunduk pada strip `userinfo@`, redaksi nilai query URL (`?key=<redacted>`), dan larangan total menyertakan baris mentah `.npmrc` maupun raw exception/stderr Git.

---

## 8. Kontrak GitHub Action `v0.1.0` & Fast Follow-Up `v0.1.1` — *Termasuk Patch `P4-08` & `P4-09`*

### 8.1 Action `v0.1.0` (Zero HTTP Client) & Validasi Event (`P4-08`)
- **Workflow 10 Baris (Default Ringan):**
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
  *(Catatan README: gunakan `fetch-depth: 0` bila workflow melakukan checkout eksplisit ke `github.event.pull_request.head.sha`; dokumentasikan pula SHA pinning `@<40-char-sha> # v0.1.0` & TCB workflow.)*
- **Validasi Event Ketat (`P4-08`):** Verifikasi **`process.env.GITHUB_EVENT_NAME === "pull_request"`** dari environment variable, lalu parse `GITHUB_EVENT_PATH` dan validasi bahwa `pull_request.base.sha` serta `pull_request.head.sha` keduanya string hex tepat 40 karakter (`^[0-9a-f]{40}$`). Metadata hilang atau tidak valid → `Diagnostic` (`ACTION_INVALID_EVENT`) + `exit 2` tanpa `git fetch`.
- **Inputs (`action.yml`):** `fail-on` (default `high`), `allow-hosts`, `ignore-paths`, `ignore-rules` (mendukung pemisah newline atau koma; trim spasi; abaikan baris kosong).
- **Outputs (`$GITHUB_OUTPUT` — skalar enum/numerik saja):** `status`, `decision`, `blocking-count`, `warning-count`, `diagnostic-count`. Skip aman bila `$GITHUB_OUTPUT` unset.

### 8.2 Centralized Per-Sink Sanitizers & Kuota GitHub Actions (`P4-09`)
- Seluruh output Action & CLI wajib melewati **serializer terpusat per sink** (strip ANSI escape sequences `\x1b[...`, redaksi query URL, nol raw exception):
- **Workflow Annotations (`::error::` / `::warning::`):**
  - Escape wajib: pada pesan escape `%` → `%25`, `\r` → `%0D`, `\n` → `%0A`; pada property (`file`, `title`) escape tambahan `:` → `%3A` dan `,` → `%2C`.
  - **Kuota & Prioritas Deterministik (`9 + 1` per level):**
    - Level `::error::`: **`Diagnostic` (`level: "error"`) WAJIB di-emit lebih dulu** (dalam urutan kanonis) sebelum temuan blocking agar penyebab `exit 2` tidak pernah terpotong oleh overflow temuan dari file lain. Maksimal **9** item prioritas tertinggi + **1** annotation overflow bila total `>10` (`"...and N more items — see Job Summary"`).
    - Level `::warning::`: temuan non-blocking non-info (maksimal **9** item + **1** overflow summary bila `>10`). Total tidak pernah melampaui batas GitHub Actions (10 `error`, 10 `warning` per step).
- **Job Summary (`$GITHUB_STEP_SUMMARY`):**
  - Escape seluruh nilai untrusted sebagai teks literal: hapus karakter kontrol & ANSI, escape `|`, newline, backtick, HTML mentah (`<`, `>`), serta sintaks Markdown (`[`, `]`, `(`, `)`, `!`, `\`, `*`, `_`).
  - Susun **Decision Headline**, **Offline Scope**, dan **Suppressions** di **bagian atas** dokumen agar tidak pernah terpotong, lalu tabel temuan/diagnostik.
  - Batas ukuran aman **`<512 KiB` UTF-8 (`Buffer.byteLength`) dihitung SETELAH escaping**, dengan catatan pemotongan eksplisit berisi jumlah temuan tidak ditampilkan (tanpa pernah mengubah `summary` count atau `decision`). Skip aman bila `$GITHUB_STEP_SUMMARY` unset.

### 8.3 Kontrak Terkunci PR Comment (`v0.1.1` Fast Follow-Up — Gate `TM-13`)
- Input opt-in `comment: false` default (butuh `pull-requests: write` pada PR internal).
- Marker `<!-- lockdiff-guard:report:v1 -->` + verifikasi identitas bot penerbit (`user.login === "github-actions[bot]"` / app slug terverifikasi & `user.type === "Bot"`, tolak update bila >1 komentar bot ambigu) + body-hash dedup + re-verifikasi stale-SHA sebelum `PATCH` + sanitasi Markdown identik dengan §8.2 + graceful skip saat `403` pada fork PR tanpa mengubah exit code (`0`/`1`/`2`).

---

## 9. Strategi Verifikasi & Regression Matrix Wajib `v0.1.0`
1. **Unit & Invariant Tests:** 28 rule ID unik & 1 severity/ID; kanonisasi URL/path/SRI/`bin`/nested `overrides`; JSON scanner unescaped duplicate keys (`"\u0061"` vs `"a"`) & depth `64`; YAML `parseDocument` AST pre-walk (multi-doc/alias-bomb/custom-tag/non-string keys); `.npmrc` zero-secret & duplicate key.
2. **Fixture Corpus Positif, Negatif & Adversarial:** Seluruh 16 fixture baseline + seluruh skenario `CRIT-1`–`CRIT-10` + seluruh 10 skenario Titik Audit 2 + **12 test case adversarial Threat Model `v0.1.0` (`T-GIT-01`, `T-GIT-02`, `T-DOS-01`, `T-PARSER-01`, `T-NPMRC-01`, `T-DIFF-01`, `T-URL-01`, `T-RULE-01`, `T-ACTION-01`, `T-OUTPUT-01`, `T-SUPPLY-01`, `T-RELEASE-01`)**. *(Gate masa depan: `T-COMMENT-01` untuk `v0.1.1` & `T-ENRICH-01` untuk `v0.2.0`.)*
3. **Golden Output & Cross-OS Tests:** Golden fixture byte-identical untuk `text`, `markdown`, dan JSON `"1.0"` pada kondisi `pass`, `block`, `incomplete + blocking findings`, serta `--format json --unknown-flag`, diuji pada matriks CI Node 20/22/24 (Linux & Windows).
4. **Benchmark Performa & Memori:** Uji lockfile sintetis 5.000 entri untuk membuktikan target `<1s` dan `<150 MB` RSS.
