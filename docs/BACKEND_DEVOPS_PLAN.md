# Plan & Timeline Backend + DevOps — MONI (7 Minggu ke Depan)

**Pemilik dokumen:** Dharu Bintang Mahendratama — *Backend Engineer & DevOps/Cloud Engineer*
**Periode:** Pertemuan 5 s.d. 11 (7 minggu, 2 target per minggu = 14 target)
**Acuan:** `docs/PRD.md`, Worksheet Week 1 (perumusan masalah & fitur), Worksheet Week 2 (SDLC, FR-01..FR-12, ERD, Gantt, breakdown proyek)

---

## ⚠️ Disclaimer & Aturan Kerja (WAJIB DIBACA SEBELUM EKSEKUSI)

1. **Jangan menjalankan command yang tidak diperlukan.**
   Hindari kebiasaan menjalankan puluhan command hanya untuk "memastikan". Dalam satu sesi kerja, cukup:
   - `docker compose up --build --watch` (sekali, untuk menyalakan environment),
   - `npm run db:migrate` (hanya kalau `schema.prisma` benar-benar berubah),
   - `npm run lint` + `npm test` (sekali sebelum commit).

   Yang **tidak perlu** dilakukan: `docker compose down/up` berulang kali, `npm install` tanpa menambah dependency, `prisma generate` manual (sudah otomatis lewat `postinstall`), `git status` berkali-kali, membaca ulang file yang baru saja diedit, atau menjalankan test satu per satu padahal `npm test` sudah mencakup semuanya. Setiap command harus punya tujuan yang jelas.

2. **Jangan pernah melibatkan AI assistant sebagai contributor di GitHub.**
   Commit message **tidak boleh** mengandung baris `Co-Authored-By: Claude ...`, dan deskripsi Pull Request **tidak boleh** mengandung `🤖 Generated with Claude Code` atau tanda sejenis. Semua commit dan PR murni atas nama anggota tim. Ini berlaku untuk seluruh 14 target di bawah, tanpa pengecualian.

3. **Setiap fitur baru WAJIB diintegrasikan dengan fitur yang sudah ada.**
   Tidak ada fitur yang berdiri sendiri. Aturan konkretnya:
   - Semua endpoint baru (selain `/auth/*` dan `/internal/cron/*`) harus lewat middleware auth yang dibuat di Minggu 5 dan memverifikasi kepemilikan `user_id`.
   - Setiap entitas baru harus nyambung ke entitas sebelumnya sesuai ERD (`Goal` → `User`, `Transaction` → `User`+`Category`+`CsvUpload`, `SavingCalculation` → `Goal`+`ExchangeRate`, `Alert` → `Goal`, `BudgetRecommendation` → `Alert`+`Category`).
   - Setiap target ditutup dengan **integration test alur penuh** (auth → goal → transaksi → kurs → kalkulasi → dashboard), bukan hanya unit test modul baru.
   - Endpoint baru wajib ditambahkan ke `backend/src/docs/openapi.js` (Swagger); `test/openapi.test.js` gagal kalau ada route yang belum terdokumentasi.
   - Kalau fitur baru mengubah kontrak endpoint lama, update `docs/API.md` + beri tahu Razaqi (frontend) di PR description, jangan diam-diam.

4. **Definition of Done (DoD) berlaku untuk semua 14 target:**
   lint hijau · unit test modul baru · integration test alur terkait · migration ter-commit (kalau ada perubahan skema) · `docs/API.md` ter-update · CI hijau · PR di-review minimal 1 anggota · issue GitHub Projects dipindah ke Done.

5. **Timeline ini fleksibel pada tanggalnya, tidak pada urutannya.**
   Urutan target sudah disusun berdasarkan dependency teknis (auth → data input → kurs → AI → visualisasi → alert). Menukar urutan akan membuat fitur berikutnya ter-blok.

---

## 0. Status Saat Ini (sudah selesai, jangan dikerjakan ulang)

| Item | Status | Bukti di repo |
|---|---|---|
| Repo + branching `main`/`dev`/feature | ✅ | `.git`, README |
| Struktur folder FE/BE | ✅ | `backend/`, `frontend/`, `docs/` |
| Dockerfile multi-stage + docker-compose (backend + PostgreSQL) | ✅ | `backend/Dockerfile`, `docker-compose.yml` |
| CI GitHub Actions (lint, test, docker smoke test) | ✅ | `.github/workflows/ci.yml` |
| Health check `/api/v1/health` + `/health/ready` | ✅ | `backend/src/routes/health.js` |
| Skema database seluruh ERD + migration awal | ✅ | `backend/prisma/schema.prisma`, `prisma/migrations/20260924160222_init` |
| Prisma client singleton + graceful shutdown | ✅ | `backend/src/prisma.js`, `src/server.js` |

**Gap yang harus dikejar:** belum ada auth, belum ada satu pun endpoint bisnis, belum ada cron/kurs, belum ada deployment ke cloud, CI belum menjalankan integration test terhadap PostgreSQL sungguhan (baru unit test + docker smoke test).

---

## 1. Ringkasan Timeline 7 Minggu

| Minggu | Tanggal (perkiraan) | Target 1 | Target 2 | Fase PRD |
|:-:|---|---|---|---|
| **5** | 25 Sep – 1 Okt 2026 | Auth Core: register, login, JWT, hashing (FR-01) | Auth Hardening + CI Integration Test (PostgreSQL service) | Fase 1 |
| **6** | 2 – 8 Okt 2026 | CRUD Target Keberangkatan (FR-02) | **Deploy Staging** + pipeline CD (`dev` → staging) | Fase 1–2 |
| **7** | 9 – 15 Okt 2026 | Kategori (FR-12) + Transaksi Manual (FR-03) | Upload & Parsing CSV Mutasi (FR-04) | Fase 2 |
| **8** | 16 – 22 Okt 2026 | Integrasi API Kurs eksternal (FR-05a) | Cron Job / Background Worker + observability (FR-05b) | Fase 3 |
| **9** | 23 – 29 Okt 2026 | Integrasi AI Forecast Service (FR-06) + orkestrasi container | Engine Kalkulasi Ulang Target Harian (FR-07) | Fase 4 |
| **10** | 30 Okt – 5 Nov 2026 | Dashboard Sinking Fund API (FR-08) | Burn-Down Forecasting Chart API (FR-09) | Fase 5 |
| **11** | 6 – 12 Nov 2026 | Analisis Non-Esensial + Smart Alert (FR-11 & FR-10) | QA menyeluruh + **Deploy Production** + dokumentasi final | Fase 6 |

Konvensi branch: `feat/<slug>`, `chore/<slug>`, `ci/<slug>`, `fix/<slug>` → PR ke `dev` → akhir minggu 11 `dev` → `main`.

---

## 2. Detail Per Minggu

### MINGGU 5 — Fondasi Auth & CI yang Sungguhan

#### 🎯 Target 5.1 — Auth Core: Registrasi & Login (FR-01)
**Branch:** `feat/auth-core`

**Ruang lingkup:**
- `POST /api/v1/auth/register` — body `{ name, email, password }`, validasi Zod (email valid, password min 8 karakter + kombinasi huruf & angka), cek email unik (tangkap `P2002` dari Prisma → 409, jangan andalkan cek manual saja karena rawan race condition).
- `POST /api/v1/auth/login` — verifikasi kredensial, balas access token + set refresh token di `httpOnly` cookie (`secure` di production, `sameSite=lax`).
- Hashing password dengan **argon2id** (`argon2`) atau `bcrypt` cost 12. Simpan ke `User.passwordHash` yang **sudah ada di skema** — tidak perlu migration baru.
- Modul baru: `src/lib/password.js`, `src/lib/jwt.js`, `src/validators/auth.js`, `src/services/auth.service.js`, `src/routes/auth.js`.
- Standarisasi bentuk response error di `src/app.js` jadi `{ error: { code, message, details? } }` — dilakukan **sekarang**, sebelum ada 20 endpoint, supaya tidak perlu refactor besar nanti.
- Tambah `JWT_SECRET`, `JWT_REFRESH_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL` ke `src/config.js` + dokumentasikan di README (`.env` tidak di-commit).

**Integrasi dengan yang sudah ada:** memakai Prisma client singleton (`src/prisma.js`) dan pola `createApp({ db })` yang sudah ada, supaya test tetap bisa pakai dependency injection seperti `test/health.test.js`.

**Test:** unit test hashing & sign/verify JWT; integration test register → login → login dengan password salah (401) → register email duplikat (409).

**Deliverable:** endpoint auth jalan di lokal + `docs/API.md` bagian Auth.

#### 🎯 Target 5.2 — Auth Hardening + Upgrade CI ke Integration Test
**Branch:** `feat/auth-middleware` lalu `ci/integration-test`

**Ruang lingkup backend:**
- Middleware `requireAuth` (`src/middleware/require-auth.js`): baca `Authorization: Bearer`, verifikasi, taruh `req.user = { id, email }`, 401 kalau invalid/expired.
- `GET /api/v1/auth/me`, `POST /api/v1/auth/refresh` (rotasi refresh token), `POST /api/v1/auth/logout` (clear cookie).
- Rate limit (`express-rate-limit`) di `/auth/login` dan `/auth/register` — sesuai bagian Keamanan PRD.
- Helper `src/lib/ownership.js` untuk verifikasi `user_id` resource → dipakai berulang oleh SEMUA fitur minggu 6–11. Ini investasi kunci, jangan di-skip.

**Ruang lingkup DevOps:**
- Update `.github/workflows/ci.yml`: tambah `services: postgres:16` dengan health-check pada job `lint-test`, jalankan `prisma migrate deploy` ke DB test, lalu jalankan integration test (sesuai PRD 8.5).
- Pisahkan script: `npm run test:unit` dan `npm run test:integration`; `npm test` menjalankan keduanya.
- Upload coverage sebagai artifact CI.
- Tambah branch protection di `dev` dan `main`: PR wajib, CI wajib hijau.

**Catatan efisiensi:** cukup satu kali push untuk memverifikasi workflow. Kalau gagal, baca log-nya dan perbaiki sekali; jangan push berulang 10x untuk trial-and-error — pakai `act` lokal atau periksa YAML dengan teliti dulu.

---

### MINGGU 6 — Goal & Naik ke Cloud

#### 🎯 Target 6.1 — CRUD Target Keberangkatan (FR-02)
**Branch:** `feat/goals`

**Ruang lingkup:**
- `POST /goals`, `GET /goals`, `GET /goals/:id`, `PUT /goals/:id`, `DELETE /goals/:id` — semuanya di belakang `requireAuth` + `ownership`.
- Validasi Zod: `targetCurrency` = ISO-4217 3 huruf (whitelist mata uang yang didukung, mis. USD/AUD/EUR/JPY/GBP), `targetDate` harus di masa depan, `targetAmount` > 0 (pakai `Decimal`/string, **jangan** float JavaScript untuk uang).
- Dukung **multi-goal per user** (relasi 1-ke-N sudah ada di skema), termasuk filter `?status=ACTIVE`.
- `DELETE` → soft-delete via `status = CANCELLED` (bukan hard delete), karena `SavingCalculation` dan `Alert` bergantung padanya.
- `destinationCountry` opsional sesuai worksheet Week 2.

**Integrasi:** Goal tidak bisa dibuat tanpa user login (Minggu 5). Mata uang yang divalidasi di sini menjadi kontrak untuk fetch kurs di Minggu 8 — pakai satu sumber konstanta `src/lib/currencies.js`.

**Test:** unit validator; integration test user A tidak bisa akses goal user B (403/404), create → list → update → cancel.

#### 🎯 Target 6.2 — Deployment Staging + Pipeline CD
**Branch:** `ci/deploy-staging`

**Keputusan yang harus diambil di awal minggu ini (jangan digantung):** provider backend + managed PostgreSQL. Rekomendasi: **Railway atau Render** (paling cepat, cocok dengan Docker yang sudah ada, free/hobby tier cukup); pakai **Azure App Service + Azure Database for PostgreSQL** hanya kalau tim punya kredit student dan mau nilai tambah "Komputasi Awan". Tulis keputusan + alasannya di `docs/DEPLOYMENT.md` (ini juga jadi bukti deliverable "Setup environment cloud" di worksheet).

**Ruang lingkup:**
- Provision environment **staging**: service backend (dari `backend/Dockerfile` target `production`) + managed PostgreSQL.
- Set environment variables/secrets di provider: `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN` (domain Vercel milik frontend), `NODE_ENV=production`.
- Workflow baru `.github/workflows/deploy-staging.yml`: trigger `push` ke `dev`, `needs` CI hijau → build & push image → `prisma migrate deploy` → restart service → **smoke test `/api/v1/health/ready` dari CI** (kalau gagal, deploy dianggap gagal).
- Semua kredensial masuk GitHub Secrets. Tidak ada satu pun secret di repo.
- Update README: URL staging + cara rollback.

**Integrasi:** staging inilah yang dipakai Razaqi untuk integrasi frontend mulai minggu 7 — jadi endpoint auth + goals harus sudah hidup di staging di akhir minggu ini.

---

### MINGGU 7 — Input Data Pengguna

#### 🎯 Target 7.1 — Kategori (FR-12) + Transaksi Manual (FR-03)
**Branch:** `feat/categories-transactions`

**Ruang lingkup:**
- **Seed kategori standar** lewat `prisma/seed.js` (idempotent, pakai `upsert`): esensial (Makanan Pokok, Transportasi, Sewa/Kos, Tagihan Utilitas, Pendidikan, Kesehatan) dan non-esensial (Hiburan, Makan di Luar, Langganan Digital, Belanja Pakaian, Kopi/Snack, Gadget). Daftar non-esensial inilah yang jadi bahan rekomendasi pemangkasan di Minggu 11 — sepakati sekarang bersama Zakiy.
- `GET /categories` (boleh di-cache di memori, datanya statis).
- `POST /transactions`, `GET /transactions` (filter `?from=&to=&type=&categoryId=&page=`), `PUT /transactions/:id`, `DELETE /transactions/:id` — `source = MANUAL`, `userId` dari token, bukan dari body (celah keamanan klasik).
- Pagination konsisten: `{ data, meta: { page, perPage, total } }` — pola ini dipakai ulang oleh `/alerts` di Minggu 11.

**Integrasi:** transaksi wajib milik user yang login (Minggu 5) dan kategorinya harus ada di tabel `categories`. Tambahkan seed ke workflow deploy staging supaya kategori ikut ter-isi (idempotent, aman dijalankan tiap deploy).

**Test:** integration test create transaksi income/expense, filter rentang tanggal, tolak `categoryId` yang tidak ada (400), tolak akses transaksi user lain.

#### 🎯 Target 7.2 — Upload & Parsing Mutasi Rekening CSV (FR-04)
**Branch:** `feat/csv-upload`

Ini modul **paling rawan bug** menurut Testing Strategy PRD — prioritaskan test-nya.

**Ruang lingkup:**
- `POST /transactions/upload-csv` — `multer` dengan `memoryStorage`, limit ukuran file (mis. 2 MB) dan hanya `text/csv`. **Jangan simpan file mentah ke disk/DB** (sesuai keputusan privasi di Worksheet Week 1).
- Parser `src/services/csv-parser.service.js` dengan `papaparse`: normalisasi header (case-insensitive, trim), dukung format tanggal umum (`YYYY-MM-DD`, `DD/MM/YYYY`), nominal dengan pemisah ribuan `.`/`,`, kolom debit/kredit terpisah **atau** satu kolom bertanda.
- Buat record `CsvUpload` (`PROCESSING` → `COMPLETED`/`FAILED`), lalu insert transaksi dalam **satu transaksi database** (`prisma.$transaction`) dengan `source = CSV` + `csvUploadId`.
- Response ringkas: `{ uploadId, inserted, skipped, errors: [{ row, reason }] }` — baris rusak dilewati dengan alasan jelas, bukan menggagalkan seluruh file.
- Auto-kategorisasi sederhana berbasis keyword pada deskripsi (mis. "GOJEK" → Transportasi, "NETFLIX" → Langganan Digital); sisanya `categoryId = null` untuk dikategorikan manual user.
- `GET /csv-uploads`, `DELETE /csv-uploads/:id` — hapus upload beserta transaksi CSV-nya **tanpa menyentuh transaksi manual** (ini NFR "Portabilitas Data" di PRD).
- Rate limit endpoint upload.

**Integrasi:** hasil parsing masuk ke tabel `transactions` yang sama dengan Minggu 7.1 dan langsung terlihat di `GET /transactions` — buktikan dengan integration test end-to-end: upload CSV → `GET /transactions` menampilkan hasilnya.

**Test:** siapkan fixture di `test/fixtures/` — CSV normal, CSV header aneh, CSV dengan baris rusak, CSV kosong, CSV bukan format CSV. Minimal 8 unit test parser.

---

### MINGGU 8 — Integrasi Kurs & Background Worker

#### 🎯 Target 8.1 — Integrasi API Finansial Eksternal (FR-05a)
**Branch:** `feat/exchange-rate-integration`

**Ruang lingkup:**
- **Dokumen perbandingan API** (deliverable eksplisit di worksheet) di `docs/EXCHANGE_RATE_API.md`: bandingkan minimal 3 (ExchangeRate-API, Frankfurter/ECB, Alpha Vantage, atau open.er-api) dari sisi rate limit, biaya, panjang histori, cakupan mata uang, keandalan. Pilih satu + alasan. **Syarat penting:** harus menyediakan data historis minimal 90 hari, karena model regresi di Minggu 9 butuh histori.
- Adapter `src/integrations/exchange-rate/` dengan interface bersih (`getLatest(base, targets)`, `getHistorical(base, target, from, to)`) supaya provider bisa ditukar tanpa mengubah service — penting kalau provider kena limit di tengah semester.
- Retry + exponential backoff + timeout (`undici`/`axios`) sesuai NFR Ketersediaan.
- `GET /exchange-rates/latest?base=IDR&target=AUD` — **baca dari tabel `exchange_rates`**, bukan memanggil API eksternal per request (hemat kuota + response cepat).
- Backfill histori satu kali lewat script `scripts/backfill-rates.js` supaya tabel langsung punya data untuk forecasting.
- Simpan dengan `upsert` pada unique constraint `(baseCurrency, targetCurrency, date)` yang sudah ada di skema → idempotent.

**Integrasi:** mata uang yang di-fetch = daftar `targetCurrency` dari goal aktif (hasil Minggu 6), bukan hardcode semua mata uang dunia. `EXCHANGE_RATE_API_KEY` + `EXCHANGE_RATE_API_BASE_URL` masuk config + secrets staging.

#### 🎯 Target 8.2 — Cron Job / Background Worker + Observability (FR-05b)
**Branch:** `feat/rate-cron-worker`

**Ruang lingkup:**
- `node-cron` di dalam proses backend, jadwal dari `CRON_SCHEDULE` (default harian 23:59 WIB, `TZ=Asia/Jakarta`). Aktif hanya kalau `ENABLE_CRON=true` — supaya tidak jalan saat test/CI.
- `POST /internal/cron/fetch-exchange-rate` — diproteksi header `X-Cron-Secret` (bukan JWT user), supaya bisa dipicu manual atau oleh scheduler eksternal provider. Logika inti dipisah ke service yang dipanggil cron **dan** endpoint (satu sumber logika, dua pemicu).
- **Logging terstruktur** (`pino`) untuk seluruh backend, terutama job cron dan modul kalkulasi — deliverable "Observability minimum" di PRD 15. Sertakan `requestId`.
- Tabel/log ringkas hasil job: berapa mata uang berhasil, gagal, durasi. Kalau gagal total, kirim alert ke log level `error` (jangan silent fail — ini yang membuat data kurs basi).
- DevOps: pastikan container staging punya `TZ` benar, dan tambahkan health indicator "kurs terakhir < 48 jam" ke `/health/ready`.

**Integrasi:** cron mengisi tabel yang dibaca `GET /exchange-rates/latest` (Minggu 8.1), dan di Minggu 9 job yang sama akan memanggil forecasting + kalkulasi ulang target. Rancang service-nya sebagai pipeline berurutan sejak sekarang: `fetchRates() → forecast() → recalculate() → generateAlerts()`.

---

### MINGGU 9 — AI Forecast & Engine Kalkulasi

#### 🎯 Target 9.1 — Integrasi AI Forecast Service (FR-06)
**Branch:** `feat/forecast-integration`

Model regresi dikerjakan Zakiy (AI Engineer). Tugas saya: **kontrak, integrasi, dan infrastruktur**.

**Ruang lingkup:**
- Sepakati kontrak API microservice di `docs/AI_SERVICE_CONTRACT.md` di **awal minggu** (jangan tunggu modelnya siap): `POST /predict` body `{ base, target, history: [{date, rate}] }` → `{ predictions: [{date, rate}], model, mae }`.
- Client `src/integrations/forecast/` dengan timeout ketat (mis. 5 s) + **fallback**: kalau microservice mati atau lambat, pakai kurs terakhir sebagai prediksi datar dan tandai `fallback: true`. Sistem tidak boleh ikut mati karena AI service mati.
- `GET /exchange-rates/forecast?base=IDR&target=AUD` — meneruskan hasil prediksi (cache hasil harian).
- **DevOps:** tambahkan service `ai` ke `docker-compose.yml` (Python/FastAPI, port internal, health check), tambahkan job build/test AI service ke CI, dan deploy AI service ke staging sebagai service terpisah (sesuai NFR Skalabilitas: layanan terpisah, bisa di-scale independen). Backend memanggilnya lewat `AI_SERVICE_URL` (internal network, bukan public).

**Integrasi:** histori yang dikirim ke microservice diambil dari tabel `exchange_rates` hasil Minggu 8. Forecast dipanggil dari pipeline cron Minggu 8.2, bukan dari request user.

#### 🎯 Target 9.2 — Engine Kalkulasi Ulang Target Harian (FR-07)
**Branch:** `feat/sinking-fund-engine`

Ini **inti produk** dan modul paling rawan bug bersama parser CSV. Kerjakan dengan pendekatan test-first.

**Ruang lingkup:**
- Modul murni (pure function, tanpa DB) `src/domain/sinking-fund.js`:
  - `saldoTerkumpul = Σ income − Σ expense` (dari transaksi user, hasil Minggu 7).
  - `kebutuhanDanaIDR = targetAmount (mata uang tujuan) × kursPrediksi`.
  - `sisaKebutuhan = kebutuhanDanaIDR − saldoTerkumpul`.
  - `hariTersisa = targetDate − hariIni`.
  - `targetHarian = sisaKebutuhan / hariTersisa` (tangani `hariTersisa <= 0`, `sisaKebutuhan <= 0` → goal `ACHIEVED`).
  - `status`: `ON_TRACK` / `AT_RISK` / `DEFICIT` berdasarkan ambang yang disepakati (mis. target harian naik >20% dari rata-rata historis → `AT_RISK`; melebihi kapasitas tabung rata-rata user → `DEFICIT`).
- Pakai `Decimal.js`/`Prisma.Decimal` konsisten — **tidak ada aritmatika uang dengan float**.
- Persist ke `SavingCalculation` (`goalId`, `rateId`, `date`, `dailyTarget`, `predictedRate`, `status`) — satu baris per goal per hari (`upsert` agar idempotent).
- Trigger: (a) setiap selesai job cron kurs, (b) saat goal dibuat/diubah, (c) endpoint `GET /goals/:id/saving-calculation` membaca hasil terkini.
- Definisikan "perubahan kurs signifikan" (mis. deviasi > 1%) sebagai ambang untuk recalculate + jadi pemicu alert Minggu 11.

**Integrasi:** menyatukan Goal (M6) + Transaksi & CSV (M7) + Kurs (M8) + Forecast (M9.1). Ini titik di mana seluruh fitur sebelumnya harus benar-benar nyambung.

**Test:** minimal 12 unit test skenario — kurs melemah, kurs menguat, goal hampir jatuh tempo, goal sudah tercapai, `hariTersisa = 1`, `hariTersisa = 0`, tanpa transaksi, transaksi hanya expense. Plus integration test pipeline cron penuh dengan API kurs yang di-mock.

---

### MINGGU 10 — API Visualisasi

#### 🎯 Target 10.1 — Dashboard Sinking Fund API (FR-08)
**Branch:** `feat/dashboard-api`

**Ruang lingkup:**
- `GET /goals/:id/dashboard` → satu response agregat untuk seluruh wireframe dashboard (PRD 13): `{ goal, progress: { collected, target, percentage }, dailyTarget, daysRemaining, latestRate, ratePrediction, status, recentTransactions: [...5], activeAlerts: [...] }`.
- **Satu request untuk satu halaman** — frontend tidak boleh perlu memanggil 6 endpoint untuk merender dashboard.
- Kejar NFR performa **< 500 ms**: gunakan agregasi di sisi DB (`groupBy`/`aggregate`, bukan ambil semua transaksi lalu jumlahkan di Node), manfaatkan index `@@index([userId, date])` dan `@@index([goalId, date])` yang sudah ada. Ukur dengan satu kali benchmark sederhana (mis. seed 5.000 transaksi), catat hasilnya di PR — cukup sekali, tidak perlu load testing berulang.

**Integrasi:** murni komposisi dari Goal, Transaction, ExchangeRate, SavingCalculation, dan Alert. Kalau di target ini ada data yang ternyata belum tersedia, berarti ada gap di minggu sebelumnya — perbaiki di sini.

#### 🎯 Target 10.2 — Burn-Down Forecasting Chart API (FR-09)
**Branch:** `feat/burndown-api`

**Ruang lingkup:**
- `GET /goals/:id/burn-down-chart?range=30d|90d|all` → time series tiga garis:
  1. **ideal** — garis lurus dari kebutuhan awal ke 0 pada `targetDate`,
  2. **actual** — sisa kebutuhan dana riil per hari (dari `SavingCalculation` + saldo transaksi),
  3. **projected** — proyeksi ke depan berdasarkan laju tabung rata-rata user + kurs prediksi.
- Format siap pakai Recharts/Chart.js: `{ series: [{ date, ideal, actual, projected }], meta: { currency, targetDate } }` — sepakati bentuknya dengan Razaqi **sebelum** coding, supaya tidak ada rework di sisi frontend.
- Isi hari kosong (hari tanpa `SavingCalculation`) dengan interpolasi/carry-forward supaya grafik tidak bolong.

**Integrasi:** sumber datanya `SavingCalculation` hasil Minggu 9.2 — inilah alasan kalkulasi harian dipersist per hari sejak awal, bukan dihitung on-the-fly.

---

### MINGGU 11 — Smart Alert, QA, dan Production

#### 🎯 Target 11.1 — Analisis Non-Esensial + Smart Alert & Rekomendasi (FR-11 & FR-10)
**Branch:** `feat/smart-alert`

**Ruang lingkup:**
- Modul analisis `src/domain/spending-analysis.js`: hitung rata-rata pengeluaran per kategori (mis. 30 hari terakhir), urutkan kategori `NON_ESSENTIAL` berdasarkan nominal, lalu tentukan nominal potongan yang **cukup untuk menutup defisit** (mis. potong maksimal 40% per kategori sampai defisit tertutup, jangan sarankan potongan tidak realistis).
- Generator alert: kalau `SavingCalculation.status` = `AT_RISK`/`DEFICIT` → buat `Alert` (`type` bebas string sesuai skema: `RATE_WEAKENING`, `DEFICIT_RISK`, `OVERSPENDING`) + baris `BudgetRecommendation` per kategori.
- **Anti-spam:** maksimal satu alert per goal per tipe per hari (cek sebelum insert). Tanpa ini, cron harian akan membanjiri user.
- `GET /alerts` (pagination, filter `?isRead=false`), `PATCH /alerts/:id/read`, `GET /alerts/:id/recommendations`.
- Opsional (kalau waktu cukup, koordinasi dengan Zakiy): perkaya `message` lewat OpenRouter LLM sesuai `docs/ML_Architecture.md` — **dengan syarat** ada fallback ke pesan template kalau API LLM gagal/timeout, dan API key hanya di secrets.
  - ✅ Selesai: `src/services/alertMessageWriter.js`, aktif kalau `LLM_API_KEY` diset. Default memakai Gemini API (Google AI Studio) lewat endpoint yang kompatibel OpenAI, bukan OpenRouter. Ada fallback ke template dan validasi nominal rupiah di jawaban LLM (lihat `docs/API.md` bagian Smart Alert).

**Integrasi:** dipicu dari pipeline cron (M8.2) setelah kalkulasi (M9.2), memakai kategori (M7.1) dan transaksi termasuk hasil CSV (M7.2), dan tampil di dashboard (M10.1) — tutup dengan **integration test alur penuh sistem**: register → login → buat goal → upload CSV + transaksi manual → trigger cron (kurs di-mock melemah) → kalkulasi ulang → alert & rekomendasi muncul → dashboard & burn-down chart menampilkannya. Satu test ini adalah bukti terkuat bahwa semua fitur terintegrasi.

#### 🎯 Target 11.2 — QA Menyeluruh, Deploy Production, Dokumentasi Final
**Branch:** `chore/qa-hardening`, `ci/deploy-production`, `docs/final`

**QA:**
- Lengkapi integration test yang bolong, jalankan coverage; tetapkan gate minimum (mis. 70% untuk `src/domain/**` dan `src/services/**` — modul kritikal), catat kesepakatan di PR.
  - ✅ Gate terpasang di `npm run test:coverage` (dijalankan CI) untuk seluruh `src/**`: **line ≥ 95%, branch ≥ 90%, function ≥ 95%**. Posisi 2026-12-01: 99,6% / 94,8% / 97,4%. Batas dibuat sedikit di bawah posisi sekarang supaya refactor kecil tidak langsung merah, tapi fitur baru tanpa test akan menggagalkan CI.
- Bug fixing dari temuan UAT (UAT dipimpin Zakiy/Razaqi; saya menyiapkan **environment staging + akun demo + data seed demo** agar sesi UAT lancar).
- Security pass singkat: `helmet`, rate limit di seluruh endpoint tulis, cek tidak ada secret ter-commit (`git log -p` pada file config saja, bukan scan buta seluruh repo), pastikan `CORS_ORIGIN` di production hanya domain frontend, pastikan error 500 tidak membocorkan stack trace.

**Deploy production:**
- Provision environment **production** terpisah dari staging (DB terpisah — jangan pernah pakai satu DB untuk keduanya).
- `.github/workflows/deploy-production.yml`: trigger `push` ke `main`, `needs` CI hijau, `prisma migrate deploy`, smoke test `/health/ready`, dan **environment protection** (butuh approval manual) supaya tidak ada deploy production tak sengaja.
- Tulis prosedur rollback di `docs/DEPLOYMENT.md` dan uji sekali.
- Merge `dev` → `main`.

**Dokumentasi final:**
- Swagger/OpenAPI (`swagger-jsdoc`) di `/api/v1/docs` — mencakup seluruh endpoint FR-01..FR-12.
- `docs/DEPLOYMENT.md` (arsitektur cloud, env vars, runbook, rollback) + README final (setup guide).
- Diagram arsitektur deployment untuk laporan akhir & slide demo.

---

## 3. Dependency & Koordinasi Antar Anggota

| Yang saya butuhkan | Dari | Kapan (paling lambat) |
|---|---|---|
| Kontrak `POST /predict` + microservice forecast jalan | Zakiy (AI) | awal Minggu 9 |
| Daftar kategori esensial/non-esensial final + aturan ambang alert | Zakiy (PM/AI) | Minggu 7 |
| Domain frontend (Vercel) untuk `CORS_ORIGIN` | Razaqi (UI/UX, FE) | Minggu 6 |
| Konfirmasi bentuk response dashboard & chart | Razaqi (FE) | Minggu 10, sebelum coding |

| Yang tim butuhkan dari saya | Kapan |
|---|---|
| Endpoint auth + goals hidup di **staging** | akhir Minggu 6 |
| `docs/API.md` selalu ter-update tiap PR | setiap minggu |
| Endpoint transaksi + CSV siap dipakai FE | akhir Minggu 7 |
| Dashboard + chart API siap dipakai FE | akhir Minggu 10 |
| Environment staging + akun & data demo untuk UAT | awal Minggu 11 |

---

## 4. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| API kurs gratis kena rate limit / mati | Data kurs basi, kalkulasi salah | Adapter provider yang bisa ditukar (M8.1), retry+backoff, simpan hasil ke DB sehingga request user tidak bergantung API live |
| Microservice AI belum siap saat Minggu 9 | Blokir kalkulasi (M9.2) | Kontrak API disepakati lebih dulu + fallback prediksi kurs datar; `SavingCalculation` tetap bisa dihitung |
| Bug presisi uang (float) | Nominal target salah — fatal untuk produk finansial | `Decimal` konsisten dari DB sampai response, unit test khusus pembulatan |
| Cron membanjiri user dengan alert | UX buruk saat demo | Batas satu alert per goal per tipe per hari (M11.1) |
| Deploy production mendadak bermasalah di Minggu 11 | Gagal demo | Staging sudah hidup sejak Minggu 6, prosedur rollback teruji, deploy production butuh approval |
| Free tier cloud tidur / DB dihapus | Demo mati | Health check terjadwal, backup DB sebelum demo, jangan andalkan data yang hanya ada di staging |

---

## 5. Checklist Cepat (centang tiap akhir minggu)

- [x] **M5.1** Register & login jalan, password ter-hash, JWT terbit
- [x] **M5.2** `requireAuth` + ownership helper + CI menjalankan integration test dengan PostgreSQL service
- [x] **M6.1** CRUD goals dengan proteksi kepemilikan
- [x] **M6.2** Staging hidup, CD dari `dev` jalan, secrets aman — *realisasi: Railway auto-deploy dari `main` lewat integrasi GitHub (tanpa token), lihat `docs/DEPLOYMENT.md`*
- [x] **M7.1** Kategori ter-seed + CRUD transaksi manual
- [x] **M7.2** Upload CSV → transaksi muncul di `GET /transactions`
- [x] **M8.1** Dokumen perbandingan API + kurs tersimpan di DB + histori ter-backfill
- [x] **M8.2** Cron berjalan terjadwal, logging terstruktur, `/health/ready` mendeteksi kurs basi
- [x] **M9.1** AI service ter-container, ter-deploy, dipanggil backend, ada fallback
- [x] **M9.2** Target harian terhitung & tersimpan per hari, 12+ unit test hijau
- [x] **M10.1** `GET /goals/:id/dashboard` satu request, < 500 ms — *benchmark lokal: 5.000 transaksi p50 17 ms / p95 46 ms, 50.000 transaksi p50 49 ms (`npm run bench:dashboard`)*
- [x] **M10.2** Burn-down chart 3 garis — *`GET /goals/:id/burn-down-chart` mengikuti format di 10.2 (`series[{date, ideal, actual, projected}]` + `meta`), terdokumentasi di `docs/API.md` dan Swagger; integration test `burnDown.test.js` + ikut dicek di `fullFlow.test.js`. Tinggal konfirmasi format dari Razaqi saat membuat komponen chart.*
- [x] **M11.1** Alert + rekomendasi pemangkasan otomatis, integration test alur penuh hijau — *`test/integration/fullFlow.test.js`, termasuk burn-down chart*
- [x] **M11.2** Production live, Swagger terbit, dokumentasi & runbook selesai — *production live di AWS sejak 2026-12-03 (EC2 + Docker Compose + RDS, `ap-southeast-1`), frontend Vercel lewat proxy, smoke test 17/17; runbook, checklist rilis, dan rollback di `docs/AWS_MIGRATION.md`; security pass, Swagger UI di `/api/docs`, akun demo UAT, dan coverage gate di CI sudah selesai sebelumnya*
