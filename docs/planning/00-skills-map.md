# `docs/planning/00-skills-map.md` — Peta Skills, Override & Anti-Bentrok (`lockdiff-guard`)

> **Root Allowlist Resmi (Tahap 0–5):** `C:\Users\ASUS\Documents\ALIFKA\PROJECT\DesktopApp\lockdiff-guard\docs\planning\`
> **Status:** Approved (Tahap 0) — hanya `docs/planning/*.md` yang boleh ditulis setelah persetujuan eksplisit per tahap; dilarang menyentuh file lain atau menjalankan `git commit` otomatis sepanjang fase pra-eksekusi.

---

## 1. Inventaris 5 Direktori Skills Lokal

| # | Direktori | Path Absolut Aktual | Status | Top-Level Entries | Jumlah `SKILL.md` Valid | Catatan Struktural (Hasil Verifikasi Disk) |
|---|---|---|---|---:|---:|---|
| 1 | **`config/skills`** | `C:\Users\ASUS\.t3\userdata\providers\antigravity\ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32\config\skills` | `FOUND` | 88 | 88 | 7 direktori lokal (`advanced-animation-engine`, `anatomy`, `caveman`, `gitlab-integration`, `grill-me`, `hallmark`, `sast-analyzers`) + 81 symlinks menunjuk ke `.agents/skills/*`. |
| 2 | **`builtin/skills`** | `C:\Users\ASUS\.t3\userdata\providers\antigravity\ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32\antigravity-acp\builtin\skills` | `FOUND` | 20 | 20 | Skill sistem bawaan Antigravity (`permissioned-github`, `generative_ui`, `run-workflow`, `document_deliverables`, `native_swarm*`, dll.). |
| 3 | **`.agents/skills`** | `C:\Users\ASUS\.agents\skills` | `FOUND` | 101 | **115** | 100 direct `SKILL.md` + 1 bundle symlink `superpowers/` berisi **15 nested `SKILL.md`**. Sebanyak **16 entri** belum ter-symlink ke `config/skills` (`superpowers`, `brainstorming`, `karpathy-guidelines`, `design-taste-frontend`, `hairline-create`, `hairline-adopt`, `ponytail*` [6], `orca-cli`, `orchestration`, `rpl-architect`, `threads-human-dev-id`), tetapi tetap terbaca langsung dari path lokal. |
| 4 | **`.codex/skills`** | `C:\Users\ASUS\.codex\skills` | `FOUND` | 2 | **8** | `.system/` berisi 7 nested `SKILL.md` (`review-agent`, `openai-docs`, `create-statusline`, `imagegen`, `match-settings-to-the-task`, `skill-creator`, `skill-installer`) + 1 direct `SKILL.md` (`copywriting`). |
| 5 | **`.claude/skills`** | `C:\Users\ASUS\.claude\skills` | **`NOT_FOUND`** | 0 | 0 | Direktori tidak ada di sistem. |

### Temuan Kritis Hasil Pembacaan Langsung `SKILL.md`
1. **Perbedaan `grill-me` (KRITIS):** `C:\Users\ASUS\.agents\skills\grill-me\SKILL.md` hanyalah **stub 7 baris** (`disable-model-invocation: true`, memanggil `"grilling"`), sedangkan `config/skills/grill-me/SKILL.md` adalah **implementasi penuh 104 baris** (5 fase, *One Question at a Time*, opsi `(Recommended)`). Tahap 3 **wajib** memakai versi `config/skills/grill-me`.
2. **Duplikat `brainstorming`:** `C:\Users\ASUS\.agents\skills\superpowers\brainstorming\SKILL.md` (316 baris) adalah versi lebih baru/lengkap dibanding duplikat standalone `C:\Users\ASUS\.agents\skills\brainstorming\SKILL.md` (294 baris). Gunakan `superpowers/brainstorming`; skip standalone.
3. **Dependensi hilang pada `antislop-copywriting`:** `C:\Users\ASUS\.agents\skills\antislop-copywriting\SKILL.md` mensyaratkan file inti `antislop.md` (`R-02..R-38`), namun di direktorinya **hanya ada `SKILL.md`** (`antislop.md` tidak ada). Untuk Keranjang 3, gunakan kombinasi `.codex/skills/copywriting` + `humanizer` yang utuh dan *self-contained*.
4. **Dual-mode `security-audit`:** `C:\Users\ASUS\.agents\skills\security-audit\SKILL.md` memisahkan **Guidance mode** (default, tanpa menulis direktori audit/kode) dan **Full audit mode** (6 fase audit codebase). Gunakan *Guidance mode* di Tahap 4 (pre-code threat model), dan *Full audit mode* di Keranjang 2 (pra-rilis).

---

## 2. Saringan Khusus 4 Kategori (+ Cek Riset Tahap 1)

| Kategori | Skills Terverifikasi (Memiliki `SKILL.md`) | Penilaian Relevansi untuk `lockdiff-guard` |
|---|---|---|
| **(a) UI/UX & Visual Design / Design System** | `frontend-design`, `hallmark`, `design-taste-frontend`, `extract-design`, `generative_ui`, `game-ui-ux` | `frontend-design` (71 baris) paling ringan & prinsipial untuk UX/hierarki informasi. `hallmark` & `design-taste-frontend` khusus website/landing page → Keranjang 3 saja. `extract-design`, `generative_ui`, `game-ui-ux` tidak dipakai. |
| **(b) Developer Experience (DX), CLI/Terminal Output & Information Hierarchy** | *(Tidak ada skill `cli-ux` khusus di 5 direktori)* → Diisi oleh **`frontend-design` (mode *principles-only*, non-CSS)** + **`karpathy-guidelines` (minimalisme/zero-noise)** | Mengambil prinsip *visual structure = information*, batas baris `<80` char, *restraint* (buang dekorasi tanpa makna), suara aktif, dan *error/finding message* actionable untuk CLI & GitHub PR Comment/Job Summary (`<5` detik). |
| **(c) Testing, Verification & Code Quality** | `superpowers/test-driven-development`, `superpowers/verification-before-completion`, `superpowers/systematic-debugging`, `superpowers/requesting-code-review`, `superpowers/receiving-code-review`, `superpowers/finishing-a-development-branch`, `superpowers/executing-plans`, `superpowers/using-git-worktrees`, `.codex/skills/.system/review-agent`, `karpathy-guidelines`, `ponytail-review`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain`, `sast-analyzers`, `security-audit` | Ekosistem kualitas sangat lengkap dan ditempatkan di Keranjang 2 (kecuali `karpathy-guidelines` & `security-audit` Guidance mode di Pra-Eksekusi). `web-security-review` di-skip karena domain CLI/Action offline. |
| **(d) Documentation, Architecture Diagram & Release/Distribution** | `anatomy`, `hairline-create`, `hairline-adopt`, `.codex/skills/copywriting`, `humanizer`, `antislop-copywriting` *(missing core)*, `permissioned-github`, `content-strategy`, `social` | Diagram README/docs: `anatomy` atau `hairline-create` (pilih satu). Prosa/README/form Codex for OSS: `.codex/skills/copywriting` lalu `humanizer`. Rilis & distribusi organik: `permissioned-github`, `content-strategy`, `social`. |
| **Cek Riset/GitHub untuk Tahap 1** | `agent-reach`, `.codex/skills/.system/openai-docs`, `permissioned-github` | Tahap 1 cukup **`agent-reach` tunggal** (+ `search_web` bawaan sesuai aturan internal `agent-reach`). `.codex/skills/.system/openai-docs` hanya dipakai *on-demand* bila perlu verifikasi resmi Codex / Codex Security. `permissioned-github` adalah protokol izin `gh`/`git` CLI, bukan skill riset. |

---

## 3. Pemetaan Final ke 3 Keranjang Fase & Aturan Override Wajib

### Aturan Override Wajib untuk Skills `superpowers` (Hard Stop Protection)
- **Tahap 2 (`superpowers/brainstorming`):** Wajib **override path output ke `docs/planning/02-design.md`** (bukan path bawaan `superpowers`). **Dilarang otomatis melompat ke `writing-plans`, memulai implementasi, atau menjalankan `git commit`** — tetap wajib berhenti di Hard Stop Tahap 2 lalu lanjut ke Tahap 3 (`/grill-me`) setelah approval eksplisit.
- **Tahap 5 (`superpowers/writing-plans`):** Wajib **override path output ke `docs/planning/05-plan.md`** (bukan `docs/superpowers/plans/...`), dan **dilarang menjalankan `git commit` otomatis** atau memulai eksekusi implementasi tanpa persetujuan eksplisit.

### Keranjang 1 — Fase Pra-Eksekusi (Tahap 0–5 · Strict Single-Driver)

| Tahap | Artefak Target (di Root Allowlist) | Skill Driver Utama (1 saja) | Lensa Pendukung (Maks 1–2, Non-Bentrok) | Peran Subagent (`Astra 6.3 High`) |
|---|---|---|---|---|
| **Tahap 0** *(Selesai)* | `docs/planning/00-skills-map.md` | Audit filesystem langsung | — | **Tidak dipanggil** (Solo Gemini) |
| **Tahap 1** *(Riset Lapangan)* | `docs/planning/01-research.md` | **`agent-reach`** (`C:\Users\ASUS\.agents\skills\agent-reach\SKILL.md`) + built-in `search_web` | *(Opsional on-demand saja)* **`.codex/skills/.system/openai-docs`** khusus cek fakta resmi Codex / Codex Security | **Tidak dipanggil** (Solo Gemini) |
| **Tahap 2** *(Brainstorming Arsitektur & UX/DX)* | `docs/planning/02-design.md` | **`superpowers/brainstorming`** (`C:\Users\ASUS\.agents\skills\superpowers\brainstorming\SKILL.md`) — *dengan Override Wajib di atas* | 1. **`karpathy-guidelines`** — anti-overengineering & scope guard<br>2. **`frontend-design`** — *mode principles-only* khusus hierarki informasi CLI & PR Comment/Job Summary (tanpa web/CSS) | **Parallel Co-Architect** (Closed-World Packet dari `01-research.md` + Fact-Check Gate) |
| **Tahap 3** *(Stress-Test Spesifikasi)* | `docs/planning/03-spec.md` | **`/grill-me`** — wajib versi penuh `config/skills/grill-me/SKILL.md` | — *(matikan `brainstorming` & `frontend-design`)* | **Adversarial Critic** (edge-case parser, false positive/negative, lubang logika) |
| **Tahap 4** *(Threat Model & Trust Boundary)* | `docs/planning/04-threat-model.md` | **`security-audit`** — **Guidance mode only** (pre-code threat model, tanpa file/dir audit) | — *(`sast-analyzers` & `ponytail-audit` dilarang aktif sebelum ada kode)* | **Adversarial Critic** (bypass lockfile/symlink/YAML/JSON, token exfiltration, untrusted input) |
| **Tahap 5** *(Master Blueprint & Plan)* | `docs/planning/05-plan.md` | **`/plan`** + struktur **`superpowers/writing-plans`** — *dengan Override Wajib di atas* | 1. **`karpathy-guidelines`** — tugas kecil terverifikasi & anti-spekulasi<br>2. **`frontend-design`** *(principles-only)* — acceptance criteria keterbacaan output CLI/PR `<5` detik | **Blueprint Auditor** (audit urutan task, celah kontrak antarmuka, dan Review Focus / failure modes) |

### Keranjang 2 — Fase Implementasi, Testing & Quality Gate (Pasca-Tahap 5)
1. **Alur Eksekusi & Branching:** `superpowers/using-git-worktrees`, `superpowers/executing-plans`, `superpowers/finishing-a-development-branch`.
2. **Disiplin Kode & Testing:** `superpowers/test-driven-development`, `superpowers/systematic-debugging`, `karpathy-guidelines`.
3. **Verifikasi & Review Berlapis (berurutan, tidak dicampur dalam 1 pass):**
   - `superpowers/verification-before-completion` (bukti command fresh sebelum klaim selesai).
   - `.codex/skills/.system/review-agent` atau `superpowers/requesting-code-review` + `superpowers/receiving-code-review` (defect-first correctness review `[P0]`–`[P3]`).
   - `ponytail-review` (per PR) & `ponytail-audit` (pra-rilis — khusus memangkas over-engineering/kode mati).
   - `sast-analyzers` (SAST per rilis) & `security-audit` (**Full audit mode** sebelum rilis `v0.1.0` & sebelum apply *Codex for OSS*).

### Keranjang 3 — Fase Dokumentasi, UI/Showcase & Rilis (Pasca-MVP Jalan)
1. **Prosa README, `SECURITY.md`, `CONTRIBUTING.md`, & Form Codex for OSS:** `.codex/skills/copywriting` diikuti `humanizer` (*File/Embedded mode*).
2. **Diagram Arsitektur & Visual Teknis:** `anatomy` **atau** `hairline-create` (pilih satu gaya per artefak).
3. **Landing Page / Docs Showcase (opsional pasca-v0.1 stabil):** `hallmark` (prioritas utama) **atau** `design-taste-frontend` (alternatif tunggal).
4. **Rilis & Distribusi Organik:** `permissioned-github`, `content-strategy`, `social`.

---

## 4. Matriks Anti-Bentrok & Blacklist Permanen

### Matriks Anti-Bentrok (Dilarang Aktif Bersamaan dalam Satu Tahap/Prompt)

| Pasangan Skill | Alasan Bentrok (Berdasarkan Isi `SKILL.md`) | Aturan Resolusi |
|---|---|---|
| `superpowers/brainstorming` vs `.agents/skills/brainstorming` | Duplikat dengan instruksi tahap awal yang sedikit berbeda (316 vs 294 baris). | Selalu pakai `superpowers/brainstorming`; skip standalone. |
| `superpowers/brainstorming` vs `/grill-me` | `brainstorming` memakai eksplorasi terbuka; `grill-me` mewajibkan format `Option A (Recommended) / B / C` per giliran. | Pisahkan tegas: `brainstorming` hanya di Tahap 2, `/grill-me` hanya di Tahap 3. |
| `config/skills/grill-me` vs `.agents/skills/grill-me` | Versi `.agents` hanyalah stub 7 baris (`disable-model-invocation: true`). | Selalu baca/gunakan `config/skills/grill-me/SKILL.md`. |
| `frontend-design` vs `hallmark` vs `design-taste-frontend` | Ritual pre-flight, dial, dan format output saling menimpa (`Picks block`, `Design Read`, `Three Dials`, `token.css`). | Tahap 2 & 5 hanya `frontend-design` (*principles-only* non-CSS). Keranjang 3 pilih maksimal satu (`hallmark` direkomendasikan). |
| `anatomy` vs `hairline-create` | Dua engine & bahasa visual berbeda (solid 4-tone shaded vs single-stroke minimal line). | Pilih salah satu per gambar/halaman. |
| `humanizer` vs `antislop-copywriting` vs `.codex/skills/copywriting` | Aturan rewrite & format output saling tumpang tindih; `antislop-copywriting` kehilangan file inti `antislop.md`. | Skip `antislop-copywriting`. Jalankan `.codex/skills/copywriting` dulu, baru `humanizer` di pass akhir terpisah. |
| `security-audit` (Guidance) vs `sast-analyzers` / `ponytail-audit` | `sast-analyzers` & `ponytail-audit` membutuhkan source code nyata. | Kunci `sast-analyzers` & `ponytail-*` ketat di Keranjang 2 (pasca-kode). |
| `.codex/skills/.system/review-agent` vs `ponytail-review` | `review-agent` fokus *correctness/regression*; `ponytail-review` melarang review correctness dan hanya memotong kode berlebih. | Jalankan sebagai dua pass terpisah di Keranjang 2 (correctness dulu, baru simplifikasi). |

### Blacklist Permanen (Dilarang Aktif di Proyek `lockdiff-guard`)
- **Merusak kualitas spesifikasi/dokumentasi OSS:** `caveman`
- **Salah domain arsitektur (web full-stack Next.js + SQLite / Web OWASP):** `rpl-architect`, `clone-website`, `extract-design`, `web-security-review`
- **Di luar domain proyek (video, 3D, game, mobile, sosmed non-dev, harness lain):** `threejs-*` (23), `remotion-*` (14), `hyperframes*` (3), `advanced-animation-engine`, `reverse-any-video`, `short-form-video`, `slideshow`, `style-sampling`, `media-use`, `baoyu-youtube-transcript`, `youtube-*` (2), `tiktok-photo-mode`, `photobank-curator`, `carousel-writer-sms`, `thread-writer-sms`, `threads-*` (3), `hook-writer`, `viral-reverse-engineering`, `voice-builder`, `content-calendar`, `android-*` (2), `mobile-code-review`, `audio-design`, `camera-systems`, `game-feel`, `game-ui-ux`, `build-mobile-threejs-games`, `pixel-art-sprites`, `forma`, `figma`, `gitlab-integration`, `orca-cli`, `orchestration`, `.codex/skills/.system/create-statusline`.
