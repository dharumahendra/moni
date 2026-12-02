# Migrasi Backend: Railway → AWS (EC2 + RDS)

Target arsitektur:

```
Browser
   │ HTTPS, semua ke moni-tor.vercel.app (cookie sesi first-party)
   ▼
Vercel (frontend + rewrite /api/v1/* → API_PROXY_TARGET)
   │ HTTPS
   ▼
EC2 (Elastic IP) ── docker compose (deploy/aws/)
   ├─ caddy       :80/:443  HTTPS otomatis (Let's Encrypt), meneruskan X-Forwarded-For dari Vercel → backend
   ├─ backend     :3000     (tidak di-publish; migrasi Prisma + seed kategori saat start; cron kurs 23:59 WIB in-process)
   └─ ml-service  :8000     (tidak di-publish)
   │ SSL (diverifikasi dengan CA bundle RDS)
   ▼
RDS PostgreSQL (private, hanya dari security group EC2)
```

Data mulai bersih: tidak ada dump dari Railway. Kurs di-backfill, akun demo dibuat ulang dengan `seed:demo`.

File yang dipakai: `deploy/aws/docker-compose.yml`, `deploy/aws/Caddyfile`, `deploy/aws/.env.example`, `deploy/aws/deploy.sh`.

---

## 1. Sumber daya AWS

Pakai satu region untuk semuanya, mis. `ap-southeast-1` (Singapura) atau `ap-southeast-3` (Jakarta).

### 1.1 Security group

| Nama | Inbound | Untuk |
|---|---|---|
| `moni-ec2` | 80, 443 dari `0.0.0.0/0`; 22 **hanya dari IP kamu** | EC2 |
| `moni-rds` | 5432 **dari security group `moni-ec2`** (bukan dari IP) | RDS |

### 1.2 RDS

- Engine **PostgreSQL 17**, template Free tier / `db.t4g.micro`, storage 20 GB gp3.
- DB name awal: `moni`, master username: `moni`, password acak (simpan di password manager).
- **Public access: No**, VPC sama dengan EC2, security group `moni-rds`.
- Backup otomatis: aktif (7 hari).
- Setelah jadi, catat **endpoint** (`moni.xxxx.<region>.rds.amazonaws.com`).

### 1.3 EC2

- Ubuntu 24.04 LTS, **minimal `t3.small` (2 GB)**. Di `t3.micro` (1 GB) build image backend + ml-service (numpy/pandas) bisa kehabisan memori. Kalau terpaksa micro, tambah swap 2 GB (langkah 2).
- Disk 20 GB gp3, security group `moni-ec2`, key pair untuk SSH.
- Alokasikan **Elastic IP** dan pasang ke instance (IP publik biasa berubah saat stop/start, sertifikat HTTPS dan URL frontend ikut rusak).

### 1.4 Domain API

Caddy butuh nama domain untuk menerbitkan sertifikat HTTPS (HTTPS wajib: frontend https tidak boleh memanggil API http, dan cookie refresh butuh `Secure`).

- Punya domain: buat A record `api.<domain>` → Elastic IP.
- Tidak punya: pakai **sslip.io**, tanpa setup: Elastic IP `13.250.10.20` → `13-250-10-20.sslip.io`.

---

## 2. Siapkan EC2

```bash
ssh ubuntu@<ELASTIC_IP>

# Docker + compose plugin
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker

# (Hanya t3.micro) swap 2 GB
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

git clone https://github.com/dharumahendra/moni.git && cd moni
```

## 3. Konfigurasi

```bash
cp deploy/aws/.env.example deploy/aws/.env && chmod 600 deploy/aws/.env
openssl rand -hex 32   # jalankan 3x: JWT_SECRET, JWT_REFRESH_SECRET, INTERNAL_CRON_SECRET (harus berbeda)
nano deploy/aws/.env
```

Isi `API_DOMAIN`, `DATABASE_URL` (endpoint RDS, **tetap `?sslmode=require`**), `CORS_ORIGIN`, dan tiga secret. **Jangan pakai ulang secret Railway.**

Opsional: isi `LLM_API_KEY` (key Gemini dari [Google AI Studio](https://aistudio.google.com/apikey)) supaya pesan Smart Alert ditulis ulang oleh LLM. Kalau dikosongkan, alert tetap dibuat dengan pesan template dan log start menampilkan `warn`.

Catatan `DATABASE_URL`: password dengan karakter `@ : / ? #` harus di-URL-encode (`@` → `%40`).

## 4. Deploy

```bash
./deploy/aws/deploy.sh
```

Script ini:
1. `git pull` (lewati dengan `SKIP_PULL=1`),
2. mengunduh CA bundle resmi RDS ke `deploy/aws/certs/`,
3. build image dan menjalankan semuanya,
4. menunggu `/health/ready` hijau, atau mencetak 60 baris log backend kalau gagal.

Start pertama menjalankan `prisma migrate deploy` + seed kategori ke RDS.

Update berikutnya (setelah PR di-merge ke `main`): cukup `./deploy/aws/deploy.sh` lagi.

Cek dari laptop:

```bash
curl https://<API_DOMAIN>/api/v1/health         # commit harus sama dengan HEAD main
curl https://<API_DOMAIN>/api/v1/health/ready   # status ready, database ok
```

## 5. Isi data

```bash
# Histori kurs 2 tahun (idempotent). Tanpa ini forecast membalas 422.
curl -X POST https://<API_DOMAIN>/api/v1/internal/cron/backfill-exchange-rate \
  -H "x-internal-cron-secret: <INTERNAL_CRON_SECRET>" -H "Content-Type: application/json" -d '{}'
```

Akun demo (jalankan dari laptop yang punya repo, di folder `backend/`):

```bash
DEMO_API_URL=https://<API_DOMAIN>/api/v1 DEMO_PASSWORD=<password demo> INTERNAL_CRON_SECRET=<secret> npm run seed:demo
```

## 6. Verifikasi

```bash
cd backend
SMOKE_API_URL=https://<API_DOMAIN>/api/v1 SMOKE_FRONTEND_ORIGIN=https://moni-tor.vercel.app DEMO_PASSWORD=<password demo> npm run smoke
```

Semua cek harus lulus (17 cek dengan `DEMO_PASSWORD`, 16 tanpa).

## 7. Pindahkan frontend

Frontend memanggil API lewat domain sendiri (`/api/v1/*` diteruskan oleh rewrite di `frontend/next.config.ts`), jadi yang diganti adalah **tujuan proxy**, bukan URL API di browser.

Di Vercel project `moni` → Settings → Environment Variables (Production + Preview):

| Variable | Nilai |
|---|---|
| `NEXT_PUBLIC_API_URL` | `/api/v1` (**tetap**, jangan diganti ke domain AWS) |
| `API_PROXY_TARGET` | `https://<API_DOMAIN>/api/v1` (sebelumnya URL Railway) |

Lalu **Redeploy** (tanpa cache build). Kedua nilai dibaca saat build, jadi tanpa redeploy frontend tetap meneruskan ke Railway.

Verifikasi:

1. Buka https://moni-tor.vercel.app, login, lalu reload penuh: sesi harus tetap ada. Di DevTools → Network, request `/api/v1/*` harus ke `moni-tor.vercel.app` (bukan domain AWS), dan cookie `refreshToken` milik `moni-tor.vercel.app`.
2. Cek data benar-benar dari AWS: `curl https://moni-tor.vercel.app/api/v1/health` → `commit` sama dengan `curl https://<API_DOMAIN>/api/v1/health`.
3. **Rate limit memakai IP user, bukan IP Vercel.** Kirim satu login salah dari laptop dan satu lagi dari mesin lain (mis. dari EC2 lewat `ssh`, atau HP dengan hotspot), keduanya lewat domain Vercel:

   ```bash
   curl -si -X POST https://moni-tor.vercel.app/api/v1/auth/login \
     -H "Content-Type: application/json" -d '{"email":"cek-ip@example.com","password":"salah-salah"}' | grep -i '^ratelimit:'
   ```

   Ulangi 2× dari laptop: `r=` turun (mis. `r=9` lalu `r=8`). Dari mesin kedua `r=` harus mulai lagi dari `r=9`. Kalau mesin kedua ikut melanjutkan hitungan laptop, backend masih melihat IP Vercel: cek `TRUST_PROXY` (harus `2`) dan blok `trusted_proxies` di `Caddyfile`, lalu `deploy.sh` ulang. Kuota terisi lagi otomatis setelah 15 menit.

## 8. Matikan Railway

Hanya setelah langkah 6 dan 7 lulus. Hapus service staging di Railway (atau biarkan sampai trial habis). Data Railway tidak dipindah, jadi tidak ada yang hilang dari sisi AWS.

---

## Checklist rilis (setiap update production)

Production = EC2 ini. Rilis dilakukan manual (tidak otomatis setiap merge), supaya hanya commit yang sudah dicek yang naik.

1. PR sudah di-merge ke `main` dan CI hijau di commit itu.
2. Ada migrasi Prisma baru? Pastikan *additive* (tambah kolom/tabel, tanpa hapus/rename). Rollback kode tidak membatalkan migrasi.
3. Catat commit yang sedang live untuk rollback: `curl https://<API_DOMAIN>/api/v1/health` → `commit`.
4. Di EC2: `cd moni && ./deploy/aws/deploy.sh`.
5. `/api/v1/health` → `commit` sama dengan HEAD `main`. Lalu `npm run smoke` (bagian 6) harus lulus.
6. Ada perubahan tipe/precision kolom kurs (`exchange_rates`)? Jalankan ulang backfill (bagian 5). Aman diulang.
7. Ada perubahan di `frontend/`? Vercel men-deploy sendiri dari `main`; cek login + reload di https://moni-tor.vercel.app.
8. Gagal di langkah 5: rollback (tabel di bawah) ke commit dari langkah 3, lalu perbaiki lewat PR baru.

## Operasional

| Perlu | Perintah (di EC2, folder `moni/`) |
|---|---|
| Log backend | `docker compose -f deploy/aws/docker-compose.yml --env-file deploy/aws/.env logs -f backend` |
| Status container | `... ps` |
| Restart | `... restart backend` |
| Rollback | `git checkout <commit-lama> && SKIP_PULL=1 ./deploy/aws/deploy.sh`, lalu `git checkout main` setelah fix |

- **Cron kurs** berjalan di dalam proses backend (23:59 WIB, `TZ=Asia/Jakarta` sudah diset di compose). Tidak perlu crontab/EventBridge.
- **Log** dirotasi otomatis (5 × 10 MB per container).
- **Backup**: snapshot otomatis RDS. Restore lewat konsol RDS ("Restore to point in time").
- **Jangan hapus volume `caddy-data`**: berisi sertifikat; Let's Encrypt membatasi penerbitan ulang per domain.

## Troubleshooting

| Gejala | Penyebab | Solusi |
|---|---|---|
| `/health/ready` 503, log `self-signed certificate in certificate chain` / `unable to get local issuer` | CA bundle RDS tidak ada / kosong | Hapus `deploy/aws/certs/rds-global-bundle.pem`, jalankan `deploy.sh` lagi |
| Backend tidak start, log `Konfigurasi tidak valid` | Secret kosong, pendek (< 32), atau sama | Perbaiki `deploy/aws/.env` |
| Backend timeout ke database | SG `moni-rds` tidak mengizinkan SG `moni-ec2`, atau VPC beda | Perbaiki inbound rule RDS |
| Caddy gagal ambil sertifikat | Port 80/443 tertutup, atau `API_DOMAIN` tidak menunjuk ke Elastic IP | Cek SG dan DNS; `docker compose ... logs caddy` |
| Browser: error CORS | Origin frontend tidak ada di `CORS_ORIGIN` | Tambahkan, lalu `deploy.sh` |
| Build berhenti / `Killed` | Memori habis | Pakai `t3.small` atau tambah swap |
| Login dari banyak user cepat kena `429 TOO_MANY_REQUESTS` (cek bagian 7 langkah 3 gagal) | Backend melihat IP Vercel, bukan IP user | Pastikan `TRUST_PROXY=2` dan blok `trusted_proxies` ada di Caddyfile. Kalau Vercel ternyata menambah lebih dari satu IP di `X-Forwarded-For`, coba `TRUST_PROXY=3` di `deploy/aws/.env`, `deploy.sh`, lalu ulangi cek |
| Frontend masih memakai data Railway | `API_PROXY_TARGET` belum diganti atau frontend belum di-redeploy | Bagian 7 |
