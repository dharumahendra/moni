# Deployment Backend MONI

## 1. Keputusan Provider

**Backend + database staging di [Railway](https://railway.com).** Frontend tetap di Vercel (dikelola Razaqi).

| Kriteria | Railway | Render | Azure (App Service + PostgreSQL) |
|---|---|---|---|
| Pakai `backend/Dockerfile` yang sudah ada | ✅ langsung | ✅ langsung | ✅ lewat registry (GHCR/ACR) |
| Managed PostgreSQL | ✅ satu project dengan backend, network privat | ✅ tapi DB free tier kedaluwarsa ~30 hari | ✅ biaya paling besar, butuh kredit student |
| Deploy otomatis dari GitHub | ✅ integrasi repo bawaan (repo boleh milik akun GitHub lain) | ✅ deploy hook (tanpa kontrol hasil build) | ✅ paling banyak langkah setup |
| Health check sebelum traffic dialihkan | ✅ (`healthcheckPath`) | ✅ | ✅ |
| Environment terpisah (staging / production) dalam satu project | ✅ | ❌ (project terpisah) | ✅ (resource terpisah) |

Alasan: paling cepat hidup (target M6.2 adalah staging bisa dipakai FE mulai Minggu 7), sesuai rekomendasi PRD bagian Hosting, dan environment `production` nanti (M11.2) cukup ditambahkan di project yang sama dengan database terpisah.

## 2. Arsitektur Staging

```
PR ke main
  └─ CI (.github/workflows/ci.yml): lint · unit + integration test (PostgreSQL) ·
     test ml-service · docker smoke test — wajib hijau sebelum merge (branch protection)

push/merge ke main
  └─ Railway (integrasi GitHub, repo dharumahendra/moni branch main)
       ├─ service "ml-service" — root /ml-service, build ml-service/Dockerfile (stage production)
       │     └─ hanya di-build kalau ada perubahan di /ml-service
       └─ service "backend"    — root /backend, build backend/Dockerfile (stage production)
             └─ hanya di-build kalau ada perubahan di /backend (frontend/ & docs/ tidak memicu build)
             └─ container start: prisma migrate deploy → node src/server.js
             └─ traffic dialihkan hanya jika /api/v1/health/ready = 200 (backend/railway.json)

Railway project "moni" — environment "staging" (https://backend-staging-27ff6ecf.up.railway.app)
  ├─ service "backend"     (public domain *.up.railway.app)
  ├─ service "ml-service"  (hanya network privat, dipanggil backend lewat FORECAST_SERVICE_URL)
  └─ service "Postgres"    (hanya network privat, DATABASE_URL di-referensikan ke backend)
```

Kalau deployment baru gagal health check (mis. migrasi error), Railway tetap menjalankan deployment lama. `GET /api/v1/health` menampilkan commit yang sedang live (`RAILWAY_GIT_COMMIT_SHA`, diisi Railway otomatis).

Repo GitHub dan akun Railway **boleh milik akun berbeda**. Deploy tidak memakai GitHub Actions maupun project token: Railway sendiri yang menarik kode dari repo.

## 3. Setup Awal (sekali saja)

### 3.1 Railway

1. Buat project baru di Railway, lalu buat environment **`staging`** (`railway environment new staging`).
2. **+ New → Database → PostgreSQL**.
3. **+ New → Empty Service**, beri nama **`backend`**.
4. Di service `backend` → **Variables**, isi:

   | Variable | Nilai |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference variable, lewat network privat) |
   | `NODE_ENV` | `production` |
   | `JWT_SECRET` | acak 32 byte (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
   | `JWT_REFRESH_SECRET` | acak 32 byte, **berbeda** dari `JWT_SECRET` |
   | `CORS_ORIGIN` | domain frontend staging dari Razaqi, mis. `https://moni-staging.vercel.app` (pisahkan dengan koma kalau lebih dari satu; jangan `*`) |
   | `AUTH_COOKIE_SAMESITE` | `none` (frontend dan backend beda domain, lihat bagian 6) |
   | `TRUST_PROXY` | `1` (rate limit butuh IP asli dari proxy Railway) |
   | `INTERNAL_CRON_SECRET` | acak 32 byte |
   | `TZ` | `Asia/Jakarta` |
   | `PORT` | `3000` (disamakan dengan target port domain di langkah 5) |
   | `FORECAST_SERVICE_URL` | `http://${{ml-service.RAILWAY_PRIVATE_DOMAIN}}:8000` (network privat, lihat langkah 7) |
5. Service `backend` → **Settings → Networking → Generate Domain** dengan target port `3000`. Catat URL-nya (mis. `https://moni-backend-staging.up.railway.app`).
6. **+ New → Empty Service**, beri nama **`ml-service`** (forecasting FR-06). **Jangan** generate public domain: service ini hanya dipanggil backend lewat network privat. Isi variable `PORT` = `8000` (port uvicorn di `ml-service/Dockerfile`, dipakai healthcheck Railway). Sudah diverifikasi: network privat Railway menerima uvicorn yang bind ke `0.0.0.0`.
7. **Hubungkan kedua service ke repo** (ml-service dulu, supaya private domain-nya ada sebelum backend start):

   ```bash
   railway service source connect --repo dharumahendra/moni --branch main --service ml-service --environment staging
   railway service source connect --repo dharumahendra/moni --branch main --service backend --environment staging
   ```

   Lalu di dashboard (environment `staging`) → tiap service → **Settings**:

   | Setting | `backend` | `ml-service` |
   |---|---|---|
   | Source → Root Directory | `/backend` | `/ml-service` |
   | Config-as-code → Railway Config File | `/backend/railway.json` | `/ml-service/railway.json` |

   Tanpa root directory, Railway mem-build dari root repo dan gagal.

### 3.2 Isi histori kurs (sekali)

Tanpa histori, `GET /exchange-rates/forecast` membalas `422` dari ml-service. Postgres staging tidak punya akses publik, jadi backfill dipicu lewat endpoint internal (idempotent, aman diulang):

```bash
curl -X POST https://<STAGING_URL>/api/v1/internal/cron/backfill-exchange-rate \
  -H "x-internal-cron-secret: <INTERNAL_CRON_SECRET>" \
  -H "Content-Type: application/json" -d '{}'     # default 2 tahun terakhir; atau {"from":"2024-01-01","to":"2026-12-01"}
```

Setelah itu cron harian mengisi kurs baru secara otomatis.

### 3.3 Cek setelah deploy

```bash
curl https://<STAGING_URL>/api/v1/health        # commit = SHA terakhir di main
curl https://<STAGING_URL>/api/v1/health/ready  # {"status":"ready","database":"up","exchangeRates":{"status":"fresh",...}}
```

`status: "degraded"` dengan `exchangeRates.status` `stale`/`missing` berarti cron kurs tidak berhasil lebih dari 48 jam (lihat bagian log di bawah). Endpoint tetap `200` dalam kondisi ini supaya healthcheck deploy tidak memblokir rilis perbaikannya; hanya database mati yang menghasilkan `503`.

### 3.4 Smoke test environment yang ter-deploy

`npm run smoke` menguji environment sungguhan dari ujung ke ujung lewat API publik. Isinya 17 cek (16 kalau `DEMO_PASSWORD` tidak diisi):
- health, kesegaran kurs, header keamanan, CORS, Swagger
- register/login (cookie `Secure`), goal, transaksi, upload CSV
- kalkulasi + dashboard (termasuk ml-service), burn-down chart, forecast, alert, kategori, rate limit
- bersih-bersih

User uji dihapus lagi di akhir, jadi **aman untuk production**.

```powershell
cd backend
$env:SMOKE_API_URL = 'https://<URL>/api/v1'
$env:SMOKE_EXPECT_COMMIT = git rev-parse origin/main      # opsional: pastikan versi yang live benar
$env:SMOKE_FRONTEND_ORIGIN = 'https://<domain-frontend>'  # opsional: pastikan CORS + cookie lintas domain benar
npm run smoke                                             # exit 1 kalau ada cek yang gagal
```

Memakai 3 dari kuota register/login (10 per IP per 15 menit).

## 4. Production

> **Keputusan 2026-12-02: production memakai AWS (EC2 + Docker Compose + RDS), bukan Railway. Live sejak 2026-12-03** di `https://13-229-220-146.sslip.io/api/v1` (region `ap-southeast-1`), frontend `https://moni-tor.vercel.app`. Railway staging sudah dimatikan, jadi bagian 2–3 dan 4.1–4.3 di dokumen ini adalah arsip. Langkah lengkap, checklist rilis, dan rollback ada di [`AWS_MIGRATION.md`](AWS_MIGRATION.md).

### 4.1 Prasyarat (belum terpenuhi = jangan go-live)

| Prasyarat | Siapa | Status |
|---|---|---|
| Domain frontend (Vercel) untuk `CORS_ORIGIN` | Razaqi/Dharu | ✅ `https://moni-tor.vercel.app` (project Vercel `moni`), sudah di `CORS_ORIGIN` staging; login + reload di Chrome terverifikasi 2026-12-02 |
| Staging lulus `npm run smoke` di commit yang akan dirilis | Backend | ✅ 2026-12-02 |
| Biaya Railway: production menambah 3 service (backend, ml-service, Postgres), kira-kira 2× pemakaian staging. Akun masih trial (dashboard 2026-12-01: "14 days or $4.22 left"), jadi production kemungkinan perlu upgrade plan berbayar sebelum demo. Cek pemakaian di Usage | Pemilik akun Railway | ⏳ |
| Cara rilis disepakati (lihat 4.3) | Tim | ⏳ |

### 4.2 Membuat environment production (sekali)

Sama seperti staging (bagian 3.1), di environment baru **`production`** dengan database sendiri. Jangan menyalin variable staging apa adanya:

| Variable | Production |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` dari Postgres **milik environment production** |
| `NODE_ENV` | `production` |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`, `INTERNAL_CRON_SECRET` | **Baru**, acak 32 byte masing-masing, berbeda dari staging (token staging tidak boleh berlaku di production) |
| `CORS_ORIGIN` | Domain frontend production saja, tanpa `localhost` |
| `AUTH_COOKIE_SAMESITE` | `none` |
| `TRUST_PROXY` | `1` |
| `TZ` | `Asia/Jakarta` |
| `PORT` | `3000` |
| `FORECAST_SERVICE_URL` | `http://${{ml-service.RAILWAY_PRIVATE_DOMAIN}}:8000` |
| `DEMO_PASSWORD` | **Jangan diset.** Akun demo hanya untuk staging/UAT |

Backend menolak start di production kalau `JWT_SECRET`/`JWT_REFRESH_SECRET` kurang dari 32 karakter atau sama. Railway lalu tetap menjalankan deployment lama karena healthcheck tidak hijau. `CORS_ORIGIN` `*`, `TRUST_PROXY` kosong, `INTERNAL_CRON_SECRET` kosong, atau SameSite yang salah tidak menggagalkan start, tapi muncul sebagai `warn` di log, jadi **cek log setelah deploy pertama**.

Setelah service hidup:
1. **Kategori:** tidak perlu langkah apa pun. Container menjalankan `prisma migrate deploy` + seed kategori setiap start.
2. **Histori kurs:** backfill sekali, sama seperti bagian 3.2, dengan URL dan secret production. Tanpa ini forecast membalas `422`.
3. **Verifikasi:** jalankan `npm run smoke` dengan `SMOKE_API_URL` production dan `SMOKE_FRONTEND_ORIGIN` domain frontend. Semua cek harus lulus.
4. **Cron malam:** keesokan harinya, cek `GET /health/ready` menunjukkan `lastFetchedAt` sekitar 23:59 WIB dan `exchangeRates.status: fresh`.

### 4.3 Cara rilis ke production

Staging tetap auto-deploy dari `main`. Production **tidak** boleh ikut setiap merge. Rekomendasinya:

- Service production di Railway terhubung ke branch **`production`**.
- Rilis = PR `main → production` setelah staging lulus smoke test di commit itu. Merge PR → Railway men-deploy production.
- Rollback = Redeploy deployment lama di dashboard (bagian Rollback), atau revert di branch `production`.

Alternatif tanpa branch baru: matikan auto-deploy di service production dan deploy manual dari dashboard. Kelemahannya, tidak tercatat di Git commit mana yang live (tetap terlihat di `GET /health`).

## 5. Operasional

### Deploy rutin

Merge PR ke `main` (setelah CI hijau) → Railway build & deploy otomatis. Tidak perlu langkah manual.

### Rollback

Pilih salah satu:

1. **Paling cepat (tanpa build ulang):** dashboard Railway → service `backend` → Deployments → pilih deployment lama yang sehat → **Redeploy**.
2. **Lewat Git (tercatat di riwayat):** `git revert <commit>` lalu PR ke `main`; Railway men-deploy hasil revert.

> ⚠️ Rollback kode **tidak** membatalkan migrasi database yang sudah jalan. Migrasi Prisma di proyek ini harus selalu *additive* (tambah kolom/tabel, jangan hapus/rename di rilis yang sama), supaya versi kode sebelumnya tetap kompatibel dengan skema terbaru.

### Melihat log

Dashboard Railway → service `backend` → Deployments → **View logs**, atau `railway logs --service backend --environment staging`.

Log backend berformat JSON satu baris per event (`pino`), jadi bisa difilter di kolom pencarian log Railway:

| Cari | Untuk |
|---|---|
| `@requestId:<id>` | Semua log satu request. Id-nya ada di header response `X-Request-Id`, minta user/frontend menyertakannya saat melapor error |
| `@job:daily-pipeline` | Ringkasan cron harian: `savedCount`, `missingCurrencies`, `recalculation`, `durationMs` |
| `@level:error` | Error saja (juga `warn`, `info`). Cron gagal total tercatat di sini |

Level log bisa diubah lewat variable `LOG_LEVEL` (`debug`, `info`, `warn`, `error`; default `info`).

### Akun demo (UAT)

Dua akun berisi data realistis supaya tester dan frontend langsung melihat dashboard terisi:

| Email | Skenario |
|---|---|
| `demo.aman@moni.test` | Goal Australia AUD 4.000 (±11 bulan), gaji tetap, tabungan rutin → **ON_TRACK** |
| `demo.defisit@moni.test` | Goal Jepang JPY 900.000 (5 bulan), gaji part-time, Hiburan melonjak → **DEFICIT** + alert `DEFICIT_RISK` & `OVERSPENDING` dengan rekomendasi pemangkasan |

Isi tiap akun: 3 bulan transaksi. Data 31–90 hari lalu di-upload sebagai mutasi CSV (kategori otomatis), 30 hari terakhir dicatat manual. Tanggal selalu relatif ke hari script dijalankan.

Password keduanya sama, disimpan di variable Railway `DEMO_PASSWORD` (service `backend`, staging), **tidak** di repo. Bagikan ke tim lewat chat.

Membuat atau me-reset (akun lama dihapus lewat `DELETE /auth/me` lalu dibuat ulang):

```powershell
$env:DEMO_API_URL = 'https://<STAGING_URL>/api/v1'
$env:DEMO_PASSWORD = '<DEMO_PASSWORD>'
$env:INTERNAL_CRON_SECRET = '<INTERNAL_CRON_SECRET>'   # opsional: picu cron supaya alert langsung muncul
npm run seed:demo
```

Script hanya memakai API publik, jadi tidak perlu akses database. Register/login dibatasi 10 per IP per 15 menit; satu kali jalan memakai 6, jadi beri jeda 15 menit sebelum menjalankan ulang. Memicu cron juga menghitung ulang goal user lain di environment tersebut (sama seperti cron harian).

### Keamanan (checklist sebelum production)

| Hal | Status |
|---|---|
| Header keamanan (`helmet`: nosniff, HSTS, frame-ancestors) | ✅ otomatis |
| Rate limit: semua endpoint tulis 300/user/15 menit, register/login 10/IP, upload CSV 20/user | ✅ otomatis (`WRITE_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, `CSV_UPLOAD_RATE_LIMIT_MAX`) |
| Error 500 tidak membocorkan pesan/stack (detail hanya di log dengan `requestId`) | ✅ diuji di `test/security.test.js` |
| `INTERNAL_CRON_SECRET` wajib di production; tanpa itu `/internal/cron/*` ditolak `503` | ✅ otomatis, secret dibandingkan waktu-konstan |
| `CORS_ORIGIN` = domain frontend saja (bukan `*`) | ⚠️ set manual; backend menulis `warn` di log kalau masih `*` di production |
| `TRUST_PROXY=1` di Railway (rate limit butuh IP asli client) | ✅ sudah di staging |
| Tidak ada secret ter-commit (`git log -p` pada `.env.example`, `docker-compose.yml`, `config.js`, workflow, `railway.json`) | ✅ dicek 2026-12-01: hanya placeholder dan nilai dummy CI |
| `npm audit` | ⚠️ sisa 4 temuan *high* di `prisma` CLI (`deepmerge-ts`, `effect`): hanya dipakai saat membaca config Prisma ketika migrasi, tidak menyentuh input user. Perbaikannya butuh upgrade besar ke Prisma 7 (driver adapter, `prisma.config.ts`), dijadwalkan terpisah |

## 6. Catatan Integrasi Frontend

**Status 2026-12-02:**
- Frontend live di **https://moni-tor.vercel.app** (Vercel project `moni`, root `frontend/`).
- API dipanggil lewat proxy di domain frontend (PR #63): `NEXT_PUBLIC_API_URL=/api/v1` (wajib persis ini, kalau tidak frontend memanggil backend langsung) dan `API_PROXY_TARGET=https://13-229-220-146.sslip.io/api/v1` (AWS, lihat [`AWS_MIGRATION.md`](AWS_MIGRATION.md) bagian 7). Keduanya ditanam saat build, jadi kalau diubah, frontend harus di-redeploy tanpa build cache.
- Karena lewat proxy, cookie refresh token jadi first-party di `moni-tor.vercel.app`. Masalah Safari/iOS yang memblokir cookie pihak ketiga tidak berlaku lagi.
- Backend di belakang dua proxy (Vercel + Caddy), jadi `TRUST_PROXY=2` supaya rate limit memakai IP user. Terverifikasi 2026-12-03: login salah dari dua mesin lewat Vercel dihitung terpisah.
- `CORS_ORIGIN` = `https://moni-tor.vercel.app`: tidak dipakai browser selama lewat proxy, tapi dibutuhkan smoke test dan sebagai cadangan kalau frontend memanggil API langsung.
- Sudah diuji di Chrome: login, lalu reload penuh → `POST /auth/refresh` 200, sesi bertahan.

Kalau mengisi variable Vercel dari Windows PowerShell 5.1, jangan pipe nilainya ke `vercel env add`. PowerShell menyisipkan BOM sehingga URL jadi `%EF%BB%BFhttps://...`. Pakai dashboard, atau `cmd /c "vercel env add NAMA production < file.txt"` dengan file tanpa BOM.


- Base URL API staging: `https://<STAGING_URL>/api/v1` (kontrak di `docs/API.md`).
- Tanpa proxy (frontend memanggil backend langsung, beda *site*): cookie refresh token harus `SameSite=None; Secure` (`AUTH_COOKIE_SAMESITE=none`, tetap diset di Railway dan AWS sebagai cadangan), frontend wajib memanggil `/auth/*` dengan `credentials: 'include'`, dan domain frontend harus ada di `CORS_ORIGIN`.
