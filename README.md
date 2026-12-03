**#MONI**  
![CI](https://github.com/dharumahendra/moni/actions/workflows/ci.yml/badge.svg)

MONI adalah web app *sinking fund* proaktif yang menarik data kurs via API untuk diolah Machine Learning. Sistem menyesuaikan target tabungan harian dan merekomendasikan pemotongan biaya non-esensial saat kurs melemah. Demi privasi, pencatatan memakai unggahan CSV tanpa integrasi API bank.  

**Kelompok MONI TOR**  
Ketua Kelompok: Muhammad Zakiyyuddin Abdul Adhiim - 24/545668/TK/60719  
Anggota 1: Dharu Bintang Mahendratama - 24/535960/TK/59484   
Anggota 2: Razaqi Alkautsar -24/544958/TK/60570

## Struktur Repo

| Folder | Isi | Deploy |
|---|---|---|
| `frontend/` | Web app (lihat [`frontend/README.md`](frontend/README.md)) | Vercel |
| `backend/` | REST API Express + PostgreSQL | AWS EC2 (Docker Compose) + Amazon RDS |
| `ml-service/` | Forecasting kurs (FastAPI) | AWS EC2 (network internal Docker) |
| `docs/` | PRD, kontrak API, deployment | — |

## Backend

Backend REST API (Express.js + PostgreSQL) yang dijalankan dengan Docker. Backend hanya mengirim data JSON, sehingga bisa dipakai oleh client web maupun mobile.

### Prasyarat

- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Node.js 24](https://nodejs.org/) (hanya kalau ingin menjalankan backend tanpa Docker, atau menjalankan lint/test)

### Menjalankan dengan Docker (disarankan)

1. Buat file `.env` di root project (file ini tidak di-commit), isi dengan format berikut lalu ganti password-nya:

   ```env
   POSTGRES_USER=app
   POSTGRES_PASSWORD=gantipasswordini
   POSTGRES_DB=app_db
   BACKEND_PORT=3000
   DB_PORT=5432
   CORS_ORIGIN=*
   # Hanya untuk menjalankan backend tanpa Docker; samakan dengan nilai di atas
   DATABASE_URL=postgres://app:gantipasswordini@localhost:5432/app_db
   ```

   Gunakan huruf dan angka saja untuk password. Kalau port 3000 atau 5432 sudah dipakai, ubah `BACKEND_PORT` / `DB_PORT` (dan port di `DATABASE_URL`).

   Variabel opsional untuk modul penarikan kurs (FR-05, lihat `docs/Exchange_Rate_API_Comparison.md`) — semua punya default yang cocok untuk development, cukup diisi kalau ingin diubah:

   ```env
   # Default: https://api.frankfurter.dev/v1 (tidak butuh API key)
   EXCHANGE_RATE_API_BASE_URL=https://api.frankfurter.dev/v1
   # Default: IDR
   EXCHANGE_RATE_BASE_CURRENCY=IDR
   # Default: USD,AUD,EUR,GBP,JPY,SGD
   EXCHANGE_RATE_TRACKED_CURRENCIES=USD,AUD,EUR,GBP,JPY,SGD
   # Default: 59 23 * * * (setiap hari pukul 23:59)
   EXCHANGE_RATE_CRON_SCHEDULE=59 23 * * *
   # Wajib diisi di staging/production untuk melindungi endpoint internal cron di bawah
   INTERNAL_CRON_SECRET=gantidengansecretacak
   ```
2. Jalankan backend dan database:

   ```bash
   docker compose up --build --watch
   ```

   Dengan `--watch`, perubahan di `backend/src` langsung diterapkan tanpa restart manual.
3. Buka http://localhost:3000/api/v1/health

Untuk berhenti, tekan `Ctrl+C` lalu jalankan `docker compose down`. Tambahkan `-v` (`docker compose down -v`) hanya kalau ingin **menghapus seluruh data database**.

### Menjalankan backend tanpa Docker

Tetap butuh PostgreSQL. Cara paling mudah adalah menjalankan database-nya saja lewat Docker:

```bash
docker compose up -d db
cd backend
npm install
npm run dev
```

### Perintah backend

Jalankan dari folder `backend/`.

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server dengan auto-restart saat file berubah |
| `npm start` | Menjalankan server (mode production) |
| `npm run lint` | Mengecek gaya dan potensi bug kode dengan ESLint |
| `npm test` | Menjalankan unit test |
| `npm run db:migrate` | Membuat & menerapkan migration baru dari `prisma/schema.prisma` (development) |
| `npm run db:deploy` | Menerapkan migration yang sudah ada tanpa membuat yang baru (dipakai saat deploy) |
| `npm run db:studio` | Membuka Prisma Studio (GUI) untuk lihat/edit data |
| `npm run db:seed` | Isi kategori standar esensial/non-esensial (FR-12). Idempotent; otomatis dijalankan saat container start |
| `npm run db:backfill-rates` | Isi histori kurs dari Frankfurter ke tabel `exchange_rates` (data training awal model FR-06) |
| `npm run smoke` | Smoke test end-to-end ke environment yang ter-deploy (`SMOKE_API_URL`). Aman untuk production, lihat `docs/DEPLOYMENT.md` 3.4 |
| `npm run seed:demo` | Buat/reset akun demo UAT (`demo.aman@moni.test`, `demo.defisit@moni.test`) lewat API. Lihat `docs/DEPLOYMENT.md` bagian Akun demo |
| `npm run bench:dashboard` | Ukur waktu respons dashboard dengan 5.000 transaksi (`-- --transactions=50000` untuk mengubah). Data uji dihapus otomatis |

### Database schema (Prisma)

Skema database (sesuai ERD pada `docs/PRD.md` bagian 10) didefinisikan di `backend/prisma/schema.prisma` dan divisikan lewat *migration files* di `backend/prisma/migrations/`. Jalur `docker compose up` (baik `dev` maupun `production` target) otomatis menjalankan `prisma migrate deploy` sebelum server start, sehingga schema lokal selalu sinkron.

Untuk menambah/mengubah tabel:
1. Ubah `backend/prisma/schema.prisma`.
2. Pastikan database jalan (`docker compose up -d db`), lalu dari folder `backend/` jalankan `npm run db:migrate -- --name nama_perubahan`.
3. Commit file migration baru yang muncul di `backend/prisma/migrations/`.

### Endpoint

Kontrak lengkap (body, response, kode error) ada di [`docs/API.md`](docs/API.md). Versi interaktif (Swagger UI) tersaji di `/api/docs` pada server mana pun, mis. `http://localhost:3000/api/docs`. Ringkasan:

| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/v1/health` | Liveness: server hidup |
| GET | `/api/v1/health/ready` | Readiness: server bisa terhubung ke database (503 kalau tidak) + status kurs `fresh`/`stale` (> 48 jam) |
| POST | `/api/v1/auth/register`, `/login`, `/refresh`, `/logout` · GET `/me` | Registrasi & sesi (FR-01) |
| POST, GET | `/api/v1/goals` | Buat / daftar target keberangkatan (FR-02, butuh login) |
| GET, PUT, DELETE | `/api/v1/goals/:id` | Detail / ubah / batalkan target (soft-delete) |
| GET | `/api/v1/goals/:id/dashboard` | Seluruh data halaman dashboard dalam satu request: progress, target harian, kurs & prediksi, 5 transaksi terbaru, alert aktif (FR-08). Butuh login |
| GET | `/api/v1/goals/:id/saving-calculation` | Target tabungan harian terkini + status `ON_TRACK`/`AT_RISK`/`DEFICIT` (FR-07). Butuh login |
| GET | `/api/v1/categories` | Kategori standar esensial/non-esensial (FR-12). Butuh login |
| GET, POST | `/api/v1/transactions` | List (filter `from`, `to`, `type`, `categoryId`, pagination) & catat transaksi manual (FR-03). Butuh login |
| GET, PUT, DELETE | `/api/v1/transactions/:id` | Detail, ubah, hapus transaksi. Butuh login |
| POST | `/api/v1/transactions/upload-csv` | Upload mutasi rekening CSV (FR-04): parsing, auto-kategori, lewati baris rusak & duplikat. Butuh login |
| GET | `/api/v1/csv-uploads` | Riwayat upload CSV. Butuh login |
| DELETE | `/api/v1/csv-uploads/:id` | Hapus upload beserta transaksi CSV-nya (transaksi manual aman). Butuh login |
| GET | `/api/v1/alerts` | Smart Alert milik user (filter `isRead`, `goalId`, pagination), dibuat otomatis oleh cron harian (FR-10). Pesannya ditulis ulang oleh LLM (Gemini) kalau `LLM_API_KEY` diset. Butuh login |
| PATCH | `/api/v1/alerts/:id/read` | Tandai alert sudah dibaca. Butuh login |
| GET | `/api/v1/alerts/:id/recommendations` | Rekomendasi pemangkasan kategori non-esensial per bulan (FR-11). Butuh login |
| GET | `/api/v1/exchange-rates/latest` | Kurs terbaru per pasangan mata uang yang sudah ditarik cron job |
| GET | `/api/v1/exchange-rates/forecast` | Prediksi tren kurs (FR-06) — proxy ke `ml-service`. Butuh login (JWT). Query: `target` (wajib, mis. `AUD`), `horizon`, `model` (`linear_regression`/`moving_average`), `window` |
| POST | `/api/v1/internal/cron/fetch-exchange-rate` | Trigger manual penarikan kurs dari Frankfurter (dipakai scheduler, bukan user — butuh header `x-internal-cron-secret` kalau `INTERNAL_CRON_SECRET` diset) |

Penarikan kurs juga berjalan otomatis lewat *background worker* (`node-cron`, lihat `backend/src/cron.js`) sesuai jadwal `EXCHANGE_RATE_CRON_SCHEDULE` selama proses backend hidup — endpoint di atas untuk trigger manual/testing.

### Backfill data historis kurs

Cron harian hanya mengisi 1 baris per hari sejak pertama kali dijalankan — tidak cukup untuk melatih/mengevaluasi model regresi (FR-06). Jalankan sekali (dari folder `backend/`, database harus sudah migrated):

```bash
npm run db:backfill-rates                                   # default: 2 tahun terakhir s.d. hari ini
npm run db:backfill-rates -- --from=2023-01-01 --to=2024-12-31  # rentang custom
```

> **Wajib dijalankan ulang setelah migration `widen_exchange_rate_precision`.** Sebelumnya kolom kurs `Decimal(18,6)` memotong kurs berbasis IDR (mis. USD ≈ 0.0000613 → 0.000061), sehingga pergerakan rupiah < ~1% hilang dari data. Backfill ulang meng-update nilai lama dengan presisi penuh.

Aman dijalankan berkali-kali (idempotent, upsert per tanggal) — termasuk kalau rentangnya tumpang tindih dengan data yang sudah ada. IDR hanya tersedia di Frankfurter sejak ~1999-01-04 (lihat `docs/Exchange_Rate_API_Comparison.md`); rentang lebih jauh dari itu akan gagal dengan error dari API.

## Forecasting Service (ML)

Microservice Python/FastAPI untuk prediksi tren kurs (FR-06), terpisah dari backend Node supaya dependency berat (pandas, numpy, scikit-learn) tidak membebani image backend. Detail lengkap (model baseline, endpoint, cara jalan lokal/Docker) ada di [`ml-service/README.md`](ml-service/README.md).

```bash
docker compose up --build ml-service   # http://localhost:8000/health
```

## CI

Workflow GitHub Actions (`.github/workflows/ci.yml`) berjalan pada setiap push dan pull request ke `main`/`dev`, dan bisa dijalankan manual dari tab **Actions**:

1. **Lint & Test**: `npm ci`, `npm run lint`, dan `npm test` di folder `backend/`.
2. **Docker Smoke Test** (hanya jalan kalau job pertama lulus): build image target `production`, menjalankannya bersama PostgreSQL, lalu memanggil `/api/v1/health` dan `/api/v1/health/ready`.

## Deployment (Production)

Production berjalan di AWS sejak 2026-12-03: backend, ml-service, dan Caddy (HTTPS otomatis) di satu EC2 lewat Docker Compose, database di Amazon RDS PostgreSQL. Frontend di Vercel meneruskan `/api/v1/*` ke AWS (proxy), sehingga browser hanya berhubungan dengan domain frontend.

- Aplikasi: https://moni-tor.vercel.app (Vercel), cadangan langsung dari EC2: https://13-229-220-146.sslip.io/
- API: `https://13-229-220-146.sslip.io/api/v1` (Swagger UI di `/api/docs`)
- Rilis **tidak** otomatis setiap merge: jalankan `./deploy/aws/deploy.sh` di EC2 mengikuti checklist rilis di [`docs/AWS_MIGRATION.md`](docs/AWS_MIGRATION.md). Frontend tetap di-deploy otomatis oleh Vercel.
- Runbook lengkap (setup, environment variables, rollback, troubleshooting): [`docs/AWS_MIGRATION.md`](docs/AWS_MIGRATION.md). Riwayat staging Railway: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).
