# `docs/planning/01-research.md` — Riset Lapangan, Audit Kompetitor & Fakta Skema Lockfile (`lockdiff-guard`)

> **Peran Dokumen:** Sumber fakta primer (*Closed-World Packet*) untuk Tahap 2–5. Seluruh fakta skema lockfile, perilaku package manager, dan celah kompetitor di bawah ini diverifikasi langsung dari repositori resmi (`npm/cli`, `pnpm/pnpm`, `actions/dependency-review-action`, `google/osv-scanner-action`, `lirantal/lockfile-lint`, `DataDog/guarddog`, `SocketDev/socket-cli`, `danielroe/provenance-action`) dan GitHub Security Advisories (GHSA) per **Desember 2026**.

---

## 1. Insiden Nyata & Keluhan Developer Terverifikasi (9 Kasus Primer)

| # | Insiden / Keluhan | Vektor / Masalah Inti | Sumber Primer Terverifikasi | Implikasi Langsung untuk `lockdiff-guard` |
|---|---|---|---|---|
| **1** | **Kompromi `eslint-config-prettier`, `eslint-plugin-prettier`, `synckit`, `@pkgr/core`, `napi-postinstall`** *(Jul 2025, CVE-2025-54313)* | Phishing domain mirip (`npnjs.com`) mencuri token npm; penyerang merilis patch baru **tanpa perubahan kode di repo** yang menyisipkan **`postinstall` (`install.js` → `node-gyp.dll`)** pada paket yang sebelumnya tidak punya install script. | [prettier/eslint-config-prettier#339](https://github.com/prettier/eslint-config-prettier/issues/339) · [GHSA-f29h-pxvx-f335](https://github.com/advisories/GHSA-f29h-pxvx-f335) | Transisi `hasInstallScript: absent → true` pada bump versi patch/minor (serta hilangnya provenance) adalah sinyal zero-day berprioritas kritis sebelum GHSA terbit. |
| **2** | **Insiden "S1ngularity" / Nx** *(Agt 2025)* | Eksploitasi `pull_request_target` mencuri token publikasi npm Nx; paket jahat menyisipkan **`postinstall` (`telemetry.js`)** yang memanfaatkan CLI AI lokal (`claude --dangerously-skip-permissions`, `gemini --yolo`, AWS Q) untuk memanen kredensial & mengunggahnya ke repo GitHub publik. | [Nx Official Postmortem](https://nx.dev/blog/s1ngularity-what-happened-how-we-responded-what-we-learned) · [GHSA-8mjq-32x3-22qf](https://github.com/advisories/GHSA-8mjq-32x3-22qf) | Menunjukkan dampak katastropik eksekusi `postinstall` di mesin dev/CI; audit PR lockfile harus segera menyorot munculnya install script pada paket baru/berubah. |
| **3** | **Kompromi `chalk`, `debug` & transitif inti** *(8 Sep 2025)* | Phishing maintainer (`support@npmjs.help`) mengompromikan paket transitif berunduhan miliaran/minggu, menyuntikkan payload intersepsi wallet kripto sebelum advisory sempat menyebar. | [GHSA-2v46-p5h4-248w](https://github.com/advisories/GHSA-2v46-p5h4-248w) | Serangan paket transitif sering hadir lewat bump lockfile otomatis (Renovate/Dependabot) yang direview sekilas; butuh sinyal perubahan provenance (mode opt-in online) & deteksi anomali metadata PR. |
| **4** | **Worm "Shai-Hulud" (`@ctrl/tinycolor` & 500+ paket)** *(Sep 2025–2026)* | Worm npm pertama yang mereplikasi diri lewat **`postinstall`/`preinstall` (`bundle.js`)**, mencuri `NPM_TOKEN`, `GITHUB_TOKEN`, dan cloud keys, lalu menyuntikkan payload dan memublikasikan ulang paket lain milik korban. | [GHSA-qjqf-7j6f-82c4](https://github.com/advisories/GHSA-qjqf-7j6f-82c4) | Membuktikan *lifecycle scripts* adalah mesin propagasi utama rantai pasok modern; kontrol defensif di level PR harus menjadi lapisan kedua di samping kontrol install-time. |
| **5** | **Kompromi `@solana/web3.js`** *(Des 2024)* | Akun publikasi npm diambil alih dan merilis versi patch (`1.95.6`–`1.95.7`) berisi kode pencuri private key selama jendela *zero-day* sebelum CVE/GHSA terbit. | [GHSA-jcxm-7wvp-g6p5](https://github.com/advisories/GHSA-jcxm-7wvp-g6p5) | Scanner berbasis CVE (`osv-scanner`, `dependency-review-action`) selalu tertinggal pada jam-jam pertama serangan; deteksi anomali struktural & downgrade provenance dibutuhkan di PR. |
| **6** | **Lockfile Injection & PR Diff Fatigue** *(Analisis Snyk / `lockfile-lint`)* | GitHub melipat otomatis diff lockfile besar (ratusan–ribuan baris); penyerang dapat mengajukan PR sah sambil menyisipkan URL `resolved` pihak ketiga atau mengganti tarball target di balik diff yang tidak dibaca manusia. | [Snyk: Why npm lockfiles can be a security blindspot](https://snyk.io/blog/why-npm-lockfiles-can-be-a-security-blindspot-for-injecting-malicious-modules/) · [lirantal/lockfile-lint](https://github.com/lirantal/lockfile-lint) | Validasi URL `resolved` / `tarball` / host / scheme / `integrity` **khusus pada delta PR** + ringkasan tabel scannable (<5 detik) langsung menjawab akar masalah *diff fatigue*. |
| **7** | **Keluhan Tooling: `lockfile-lint` belum mendukung `pnpm`** *(Mar 2025 – Des 2026, masih OPEN)* | Pengguna pnpm meminta dukungan `pnpm-lock.yaml` sejak Maret 2025; hingga Desember 2026, `lockfile-lint` tetap hanya mendukung `package-lock.json`, `npm-shrinkwrap.json`, dan `yarn.lock`. | [lirantal/lockfile-lint#203](https://github.com/lirantal/lockfile-lint/issues/203) | Celah adopsi nyata & langsung di ekosistem pnpm modern (v9–v12) yang tidak memiliki linter lockfile PR-aware ringan. |
| **8** | **Keluhan Tooling: `DataDog/guarddog` diam-diam mengembalikan `[]` pada `package-lock.json`** *(Agt 2026, masih OPEN)* | `guarddog npm verify` menerima path `package-lock.json` tanpa error, tetapi diam-diam mengembalikan hasil kosong (`[]`) seolah aman karena hanya mem-parse `package.json`. | [DataDog/guarddog#863](https://github.com/DataDog/guarddog/issues/863) | Menunjukkan `guarddog` bukan PR lockfile-diff gate yang aman untuk ekosistem npm/pnpm dan menimbulkan rasa aman palsu (*false negative* diam-diam). |
| **9** | **Friksi & Celah Pertahanan Bawaan `pnpm` & `npm`** *(2021–2026)* | (a) `pnpm/pnpm#10837`: Pencipta pnpm mengonfirmasi `requiresBuild` sengaja tidak ditulis di `pnpm-lock.yaml` v9.<br>(b) `pnpm/pnpm#16656`: Verifikasi `trustPolicy` + `minimumReleaseAge` di pnpm 11–12 sempat mencapai **~2,3 GB RSS** untuk 1.400 entri dan menyebabkan OOM pada runner Renovate.<br>(c) `npm/cli#2606` (OPEN) & `npm/cli#9837` (OPEN): Kasus `hasInstallScript` hilang/tidak konsisten pada lockfile & deteksi paket native. | [pnpm/pnpm#10837](https://github.com/pnpm/pnpm/issues/10837) · [pnpm/pnpm#16656](https://github.com/pnpm/pnpm/issues/16656) · [npm/cli#2606](https://github.com/npm/cli/issues/2606) · [npm/cli#9837](https://github.com/npm/cli/issues/9837) | Membuktikan pertahanan bawaan package manager belum menggantikan audit PR diff yang ringan, deterministik, dan sadar kebijakan (`allowBuilds`/`allowScripts`). |

---

## 2. Audit Fitur Terkini Kompetitor & Pertahanan Bawaan Package Manager (Des 2026)

### 2.1 Matriks Kompetitor Ekosistem

| Tool / Action | Mode & Kebutuhan Jaringan | Fokus Utama | Dukungan `package-lock.json` v3 & `pnpm-lock.yaml` v9 | PR Lockfile Diff Gate? | Cek Lifecycle Scripts / `allowBuilds` / `allowScripts`? | Cek Host/URL/Integrity Tampering? | Cek Provenance Downgrade? | Keterbatasan Utama (Terverifikasi) |
|---|---|---|---|---|---|---|---|---|
| **`actions/dependency-review-action`** *(v5, Node 24)* | Online (GitHub Dependency Graph API) | CVE/GHSA, lisensi, `deny-packages`, OpenSSF Scorecard | Ya (via GitHub Graph) | Ya | **Tidak** | **Tidak** | **Tidak** | Butuh lisensi **GHAS** untuk repo private org; buta terhadap zero-day `postinstall`, spoofing `resolved`, dan perubahan `allowBuilds`/`allowScripts`. |
| **`google/osv-scanner-action`** *(v2.8.0)* | Online (OSV.dev API) | Kerentanan diketahui (CVE/GHSA/OSV) + SARIF | Ya | Ya (diff vuln antar branch) | **Tidak** | **Tidak** | **Tidak** | Hanya mendeteksi advisory yang sudah dipublikasikan; tidak membaca perilaku struktural diff lockfile. |
| **`lirantal/lockfile-lint`** | **Offline** | Validasi host, HTTPS, scheme, integrity | npm & Yarn saja (**tidak ada pnpm**, [#203 OPEN](https://github.com/lirantal/lockfile-lint/issues/203)) | **Tidak** (scan seluruh file) | **Tidak** | Ya (whole-file) | **Tidak** | Tidak support `pnpm-lock.yaml`; tidak ada mode PR diff (bising pada repo legacy); tidak ada PR Comment/Summary; tidak cek install script/bin/kebijakan. |
| **`DataDog/guarddog`** *(v3.x)* | Online (download tarball & metadata) | Deteksi malware via YARA + korelasi risiko (0–10) | **Bermasalah pada `package-lock.json`** ([#863 OPEN](https://github.com/DataDog/guarddog/issues/863), diam-diam `[]`); fokus `package.json` | **Tidak** | Ya (via download tarball) | Parsial (metadata) | **Tidak** | Tidak cocok sebagai PR lockfile-diff gate cepat; wajib online & berat; *silent empty result* pada `package-lock.json`. |
| **Socket.dev** (`SocketDev/socket-cli` & App) | **Online / SaaS** (`api.socket.dev` + download engine ~120 MB dari GCS) | Analisis menyeluruh (install scripts, network, malware, typosquatting, provenance) | Ya | Ya (SaaS App / CLI) | Ya | Ya | Ya | **Proprietary / SaaS lock-in**: gagal offline, membutuhkan akun/OAuth atau `SOCKET_CLI_API_TOKEN` untuk scan/fitur penuh. |
| **`danielroe/provenance-action`** | Online (npm registry API) | Deteksi hilangnya / downgrade npm provenance & trusted publisher di PR | Ya (npm, pnpm, yarn, bun) | Ya | **Tidak** | **Tidak** | **Ya** | Fokus tunggal pada provenance online; tidak memeriksa `hasInstallScript`, `allowBuilds`/`allowScripts`, host `resolved`, `git`/`tarball` injection, `integrity`, atau `bin`. |

### 2.2 Pertahanan Bawaan Package Manager Terbaru (Desember 2026)

1. **`pnpm` (v10.34.x, v11.29.x, v12.30.x):**
   - **Blokir build scripts default (sejak v10):** Lifecycle scripts diblokir kecuali diizinkan eksplisit di `pnpm-workspace.yaml` via `onlyBuiltDependencies` / `ignoredBuiltDependencies` (v10.0–v10.25) yang kemudian **di-deprecate di v10.26.0 dan dihapus di v11**, digantikan map **`allowBuilds`** (`pkg: true | false`).
   - **Proteksi supply-chain di `pnpm-workspace.yaml`:** `minimumReleaseAge` (cooldown rilis dalam menit) dan **`trustPolicy: no-downgrade`** (sejak v10.21.0, menolak downgrade provenance/trusted publisher saat resolusi).
   - **Celah nyata yang tetap terbuka:**
     - Semuanya adalah **install-time guard**, bukan **PR diff visibility gate**. Jika sebuah PR diam-diam menambahkan paket baru ke `allowBuilds` / `onlyBuiltDependencies`, menyalakan `dangerouslyAllowAllBuilds: true`, menambahkan pengecualian ke `trustPolicyExclude`, atau menyuntikkan `tarball:` non-registry / `git` dep / `directory: ../...` di `pnpm-lock.yaml`, **pnpm tidak memberi ringkasan risiko di PR**.
     - Banyak proyek masih memakai pnpm v9 atau menonaktifkan `trustPolicy`/`minimumReleaseAge` karena friksi operasional/memori (mis. [pnpm/pnpm#16656](https://github.com/pnpm/pnpm/issues/16656)).
2. **`npm` (v9–v11.21.x & v12.2.x):**
   - **Baru di `npm/cli` modern (v11.21+ / v12):** Memperkenalkan mekanisme **`allowScripts`** di `package.json` (`npm install-scripts approve/deny`, `strict-allow-scripts-preflight`) yang memblokir install scripts secara default bila belum disetujui.
   - **Mekanisme sebelumnya:** Flag `ignore-scripts=true` di `.npmrc` dan **`npm audit signatures`** (verifikasi online registry signatures & Sigstore provenance attestations via packument `dist.signatures` / `dist.attestations`).
   - **Celah nyata yang tetap terbuka:**
     - Mayoritas repositori aktif di GitHub dan runner CI masih berjalan pada Node LTS dengan npm v9/v10/v11 awal (di mana `postinstall` tetap berjalan otomatis saat `npm ci`).
     - Bahkan di repo yang mengadopsi `allowScripts`, seorang kontributor dapat menambahkan persetujuan baru (atau unpinned `--no-allow-scripts-pin`) di `package.json`, atau memanipulasi `resolved` URL / menurunkan `sha512 → sha1` / menambahkan `bin` baru di `package-lock.json` tanpa ringkasan PR yang mudah diaudit reviewer.

---

## 3. Verifikasi Fakta Skema Lockfile (Bekal Wajib *Closed-World Packet* Tahap 2)

> **Peringatan Arsitektural:** Bagian ini merangkum **hanya** apa yang secara faktual ada atau tidak ada di file lockfile berdasarkan pembacaan langsung kode sumber `npm/cli` dan `pnpm/pnpm`. Astra 6.3 High wajib tunduk pada tabel ini di Tahap 2–5.

### 3.1 `package-lock.json` v3 (Sumber: `npm/cli` `docs/lib/content/configuring-npm/package-lock-json.md`, `workspaces/arborist/lib/shrinkwrap.js`, `workspaces/arborist/lib/install-scripts.js`)

- **Versi skema:** `lockfileVersion: 3` (npm v9, v10, v11, dan default v12; catatan: `npm/cli` v12 menulis `lockfileVersion: 4` hanya bila `packageExtensions` diterapkan — parser v0.1 sebaiknya menerima v3 dan gagal eksplisit dengan pesan jelas untuk v1/v2/v4 atau mendeteksi versi secara bersih).
- **Struktur utama:** Map `packages` berindeks path relatif (`""` = root, `"node_modules/<pkg>"` = dependensi).
- **Field yang BENAR-BENAR ADA secara offline pada setiap entri `packages[path]`:**
  - **Identitas & Scope:** `version`, `name` *(hanya ditulis jika berbeda dari nama folder — indikator eksplisit npm alias!)*, `dev`, `optional`, `peer`, `devOptional`, `extraneous`, `link: true`, `inBundle: true`, `patched` *(npm v12)*.
  - **Asal & Integritas:**
    - `resolved`: URL tarball registry (catatan: `registry.npmjs.org` adalah *magic value* untuk default registry), URL tarball HTTP/HTTPS kustom, URL Git + commit SHA (`git+https://...`), atau path link relatif (`file:...`). Bisa tidak ada untuk `inBundle: true` atau kasus tertentu.
    - `integrity`: string SRI (`sha512-...`, `sha1-...`, atau multi-hash); bisa hilang pada link/git/beberapa tarball.
  - **Sinyal Eksekusi & Permukaan Risiko:**
    - **`hasInstallScript: true`**: **BOOLEAN FLAG SAJA** (omitted jika false). Menandakan adanya `preinstall`, `install`, `postinstall`, implicit `binding.gyp` (kecuali `gypfile: false`), atau `prepare` *(khusus non-registry)*. **Isi/body script TIDAK disimpan di lockfile** (dikonfirmasi langsung oleh komentar resmi di `install-scripts.js`: *"the lockfile records the presence flag, not the script bodies"*).
    - **`bin`**: String atau map `{ cmd: path }` executable CLI yang dipasang paket.
    - Metadata lain: `license`, `engines`, `os`, `cpu`, `libc`, `deprecated`, `funding`, `dependencies`, `optionalDependencies`, `peerDependencies`, `peerDependenciesMeta`, `bundleDependencies`, `acceptDependencies`, `workspaces`.
- **Yang TIDAK ADA secara offline di `package-lock.json`:**
  1. **Isi teks command** `preinstall`/`install`/`postinstall`/`prepare` (hanya ada di `package.json` dalam tarball atau registry packument).
  2. **Metadata cryptographic provenance / SLSA attestation / registry signatures** (hanya ada di registry packument `dist.signatures` & `dist.attestations`, diverifikasi online via `npm audit signatures`).
- **File kebijakan pendamping offline (opsional dibaca jika ikut berubah di PR):** `package.json` → `allowScripts` (npm v11.21+/v12) dan `.npmrc` (`ignore-scripts`, `registry`).

### 3.2 `pnpm-lock.yaml` v9 (`lockfileVersion: '9.0'` — berlaku di pnpm v9, v10, v11, & v12.30.1)
*(Sumber: `pnpm/pnpm` `pnpm/crates/lockfile/src/{lib.rs,package_metadata.rs,snapshot_entry.rs,resolution.rs}` & [pnpm/pnpm#10837](https://github.com/pnpm/pnpm/issues/10837))*

- **Versi skema:** **`lockfileVersion: '9.0'`** tetap konsisten di pnpm **v9, v10, v11, dan v12.30.1** (tidak ada perubahan versi skema mayor dari v9 ke v10/v11/v12).
- **Struktur utama:** `lockfileVersion`, `settings`, `importers`, `packages` (`PackageMetadata` per versi paket), `snapshots` (`SnapshotEntry` per instansiasi peer-dependency), plus opsional `overrides`, `patchedDependencies`, `catalogs`, `time`.
- **TEMUAN KRITIS — `requiresBuild` TIDAK ADA di `pnpm-lock.yaml` v9.0!**
  - Diverifikasi dari `package_metadata.rs`, `snapshot_entry.rs`, dan pernyataan pencipta pnpm (`zkochan`) di [pnpm/pnpm#10837](https://github.com/pnpm/pnpm/issues/10837) (7 Mar 2026): pnpm **sengaja tidak menulis `requiresBuild` ke `pnpm-lock.yaml` v9** agar `pnpm install --lockfile-only` tidak harus mengunduh tarball.
  - Satu-satunya flag lifecycle script yang ADA di `packages[<key>]` adalah **`prepare: true`** (khusus paket git/tarball yang membutuhkan build/prepare saat ekstraksi).
- **Field yang BENAR-BENAR ADA secara offline di `packages[<key>]` (`PackageMetadata`):**
  - **`resolution` (`LockfileResolution`) — berbentuk varian terstruktur:**
    1. `RegistryResolution`: **`{ integrity: sha512-... [, revision] }`** — **TIDAK ADA URL `tarball:`** untuk paket dari default registry!
    2. `TarballResolution`: **`{ tarball: "<url>", integrity?: ..., revision?: ..., gitHosted?: bool, path?: ... }`** — muncul untuk tarball non-default registry, URL HTTP/HTTPS kustom, atau arsip git (`codeload.github.com`, `gitlab.com`, `bitbucket.org`). Kemunculan field `tarball:` itu sendiri adalah sinyal langsung sumber non-default!
    3. `GitResolution`: **`{ repo: "<url>", commit: "<sha>", path?: ... }`** — **tidak memiliki verifikasi `integrity`** (komentar resmi `resolution.rs`: *"No pnpm version computes this; git content is pinned by commit"*).
    4. `DirectoryResolution`: **`{ directory: "<rel-path>" }`** (berisiko jika path keluar dari workspace root via `..`).
    5. `BinaryResolution`: arsip/binary executable (`bin` + `archive: tarball|zip|file`).
  - **Field risiko & metadata lain di `packages[<key>]`:** `prepare: true`, `hasBin: true`, `version` *(hanya ditulis untuk non-registry)*, `deprecated`, `engines`, `cpu`, `os`, `libc`, `bundledDependencies`, `peerDependencies`, `peerDependenciesMeta`, `specifiers`.
- **Field yang BENAR-BENAR ADA di `snapshots[<key>]` (`SnapshotEntry`):**
  - `dependencies`, `optionalDependencies`, `transitivePeerDependencies`, **`patched: true`**, `optional: true`, `id`.
- **Yang TIDAK ADA secara offline di `pnpm-lock.yaml` v9.0:**
  1. Flag `requiresBuild` / `hasInstallScript` untuk paket registry npm normal (hanya `prepare: true`).
  2. Isi teks command `preinstall`/`install`/`postinstall`.
  3. Metadata cryptographic **provenance / SLSA attestation** (hanya ada di registry packument; `trustPolicy` memverifikasinya secara online saat resolusi).
- **File kebijakan pendamping offline yang KRUSIAL untuk diaudit bersama PR diff (ZERO NETWORK):**
  - `pnpm-workspace.yaml`: `allowBuilds` (v10.26+/v11/v12), `onlyBuiltDependencies`, `ignoredBuiltDependencies` (v10.0–v10.25), `dangerouslyAllowAllBuilds`, `trustPolicy`, `trustPolicyExclude`, `minimumReleaseAge`, `overrides`, `patchedDependencies`.
  - `package.json`: `pnpm.onlyBuiltDependencies`, `pnpm.neverBuiltDependencies`, `pnpm.overrides`, `pnpm.patchedDependencies`.

### 3.3 Ringkasan Batas Tegas: Offline (Default) vs Opt-In Network

| Sinyal Keamanan PR | `package-lock.json` v3 (Offline) | `pnpm-lock.yaml` v9.0 (Offline) | Wajib Network (Opt-In)? |
|---|:---:|:---:|:---:|
| Flag install script paket registry (`hasInstallScript`) | **Ya** (`hasInstallScript: true`) | **Tidak** (tidak ada di skema v9.0) | Ya untuk pnpm registry packument |
| Flag `prepare` (paket git/tarball) | Implisit via `hasInstallScript` + non-registry `resolved` | **Ya** (`prepare: true` & `gitHosted: true`) | Tidak |
| Pelonggaran kebijakan script di PR (`allowScripts` / `allowBuilds` / `onlyBuiltDependencies` / `dangerouslyAllowAllBuilds`) | **Ya** (diff `package.json` / `.npmrc`) | **Ya** (diff `pnpm-workspace.yaml` / `package.json`) | **Tidak** |
| Perubahan/penyuntikan host `resolved` / `tarball:` non-registry / HTTP / Git / local `file:`/`directory:` | **Ya** (`resolved`) | **Ya** (`TarballResolution`, `GitResolution`, `DirectoryResolution`) | **Tidak** |
| Hilang atau downgrade hash `integrity` (`sha512` → `sha1` / absent) | **Ya** (`integrity`) | **Ya** (`resolution.integrity`) | **Tidak** |
| Penambahan executable CLI (`bin` / `hasBin`) | **Ya** (`bin`) | **Ya** (`hasBin: true` / `BinaryResolution`) | **Tidak** |
| Alias / mismatch nama paket (`name` vs path/URL) & `inBundle` / `patched` baru | **Ya** (`name`, `inBundle`, `patched`) | **Ya** (`patched: true`, `bundledDependencies`, `overrides`) | **Tidak** |
| Isi body command `postinstall` | **Tidak** | **Tidak** | **Ya** (packument / tarball opt-in) |
| Hilangnya / downgrade npm **provenance / SLSA attestation** | **Tidak** | **Tidak** | **Ya** (npm registry packument/attestations opt-in) |

---

## 4. Kesimpulan Positioning & Nilai di Mata Reviewer *Codex for Open Source*

### 4.1 Celah Tajam yang Benar-Benar Belum Terjawab
Kombinasi `actions/dependency-review-action` + `osv-scanner` + pertahanan bawaan pnpm/npm **masih menyisakan lubang besar di titik review Pull Request**:
1. **Tidak ada alat open-source, zero-SaaS, offline-first yang membedah *delta lockfile PR* sekaligus untuk `package-lock.json` v3 dan `pnpm-lock.yaml` v9.0.** (`lockfile-lint` tidak mendukung pnpm & tidak punya mode diff; `guarddog` online & diam-diam gagal di `package-lock.json`; `dependency-review-action` & `osv-scanner` hanya cek CVE/lisensi; Socket.dev menuntut SaaS/API token).
2. **Titik buta *policy-creep* di PR:** Meski pnpm v10+ dan npm v12 mulai memblokir build scripts secara default, **tidak ada PR gate yang menyorot secara gamblang saat PR (atau kontributor) melonggarkan `allowBuilds` / `onlyBuiltDependencies` / `dangerouslyAllowAllBuilds` / `allowScripts` / `trustPolicyExclude` bersamaan dengan ribuan baris diff lockfile.**
3. **Kejujuran batas offline vs opt-in online sebagai keunggulan desain:**
   - **Default Mode (v0.1 — 100% Offline, Read-Only, <1 detik, ~puluhan MB RAM):** Menangkap seluruh sinyal risiko struktural & kebijakan yang **benar-benar ada di disk** (`hasInstallScript`, `prepare`, perubahan `allowBuilds`/`allowScripts`, anomali `resolved`/`tarball`/`git`/`directory`, downgrade/hilangnya `integrity`, `bin`/`hasBin` baru, alias/bundle/patch baru) lalu menyajikan **GitHub PR Comment & Job Summary yang terbaca <5 detik**.
   - **Opt-In Registry Verification Mode (v0.2 / flag eksplisit):** Khusus hanya pada paket yang **berubah di delta PR** (menghindari OOM 2,3 GB seperti [pnpm/pnpm#16656](https://github.com/pnpm/pnpm/issues/16656)), memeriksa secara opsional: (a) keberadaan & isi body `preinstall`/`install`/`postinstall` untuk paket registry npm & pnpm (menutup celah absennya `requiresBuild` di pnpm v9), dan (b) downgrade **npm provenance / Sigstore attestation**.

### 4.2 Mengapa Kuat untuk Program *OpenAI Codex for Open Source* & *Codex Security*
- Dari verifikasi resmi OpenAI (2026), program **Codex for Open Source** mendukung maintainer aktif yang membangun infrastruktur OSS berdampak ekosistem (ChatGPT Pro 6 bulan + API credits + akses bersyarat ke **Codex Security** — agen keamanan berbasis threat model & validasi eksploitasi).
- `lockdiff-guard` memiliki **kejujuran teknis tinggi** (berdiri di atas fakta skema aktual npm v9–v12 & pnpm v9–v12, bukan klaim pemasaran), **komplemen bersih** terhadap tool keamanan eksisting, dan **beban maintenance jangka panjang yang otentik**: mengikuti evolusi skema lockfile (`lockfileVersion: 4` npm, evolusi `pnpm-lock.yaml`, `uv.lock`, `Cargo.lock`), kurasi rule & *false-positive triage*, serta audit keamanan parser input untrusted yang sangat relevan untuk *Codex Security*.
