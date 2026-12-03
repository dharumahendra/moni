# MONI — Frontend

Aplikasi web MONI (dikerjakan Razaqi): Next.js 16 (App Router) + TypeScript + Tailwind CSS v4.

```bash
cd frontend
npm install
cp .env.example .env.local   # lalu sesuaikan NEXT_PUBLIC_API_URL
npm run dev                  # http://localhost:5173 — port ini sudah diizinkan CORS backend lokal & staging
```

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Dev server di port 5173 (port 3000 dipakai backend) |
| `npm run build` / `npm start` | Build & jalankan versi production |
| `npm run lint` | ESLint |
| `npm run type-check` | Buat tipe route Next (`next typegen`) lalu cek tipe TypeScript |
| `npm test` | Unit test (Jest + React Testing Library) |

Untuk backend lokal, `.env` di root repo harus berisi `CORS_ORIGIN=http://localhost:5173` (bukan `*`: dengan `*` backend mematikan credentials sehingga cookie refresh token tidak terkirim).

## Menghubungkan ke backend

| Environment | Base URL API |
|---|---|
| Lokal (`docker compose up` di root repo) | `http://localhost:3000/api/v1` |
| Production (AWS) | `https://13-229-220-146.sslip.io/api/v1`, dipanggil lewat proxy Vercel (`/api/v1`) |

- Simpan base URL di environment variable, jangan di-hardcode. Contoh untuk Vite: `VITE_API_URL` di file `frontend/.env.local` (jangan di-commit). Nama untuk Next.js: `NEXT_PUBLIC_API_URL`.
- Request ke `/auth/login`, `/auth/refresh`, dan `/auth/logout` **wajib** memakai `credentials: 'include'` (fetch) atau `withCredentials: true` (axios). Refresh token disimpan di cookie httpOnly lintas domain. Tanpa opsi ini, user ter-logout setiap access token kedaluwarsa (15 menit).
- Endpoint lain memakai header `Authorization: Bearer <accessToken>` dari respons login/refresh.
- Kontrak lengkap semua endpoint ada di [`docs/API.md`](../docs/API.md).

## Deploy ke Vercel

Vercel → **Add New → Project** → import repo `moni`, lalu atur:

| Setting | Nilai |
|---|---|
| Root Directory | `frontend` |
| Framework Preset | auto-detect (Vite / Next.js) |
| Environment Variable | `NEXT_PUBLIC_API_URL` = `/api/v1` dan `API_PROXY_TARGET` = base URL production di atas (lihat bagian proxy di bawah) |
| Settings → Git → Ignored Build Step | "Only build if there are changes in the root directory" — supaya perubahan backend tidak memicu build frontend |

Abaikan tawaran Vercel untuk membuat `vercel.json` dengan `services` backend/ml-service. Backend dan ml-service di-deploy di AWS (lihat [`docs/AWS_MIGRATION.md`](../docs/AWS_MIGRATION.md)). Vercel hanya untuk frontend.

### Proxy API lewat domain frontend

Kalau frontend (`*.vercel.app`) memanggil backend di domain lain langsung, cookie refresh token jadi cookie
pihak ketiga. Safari/iOS dan Chrome incognito memblokirnya, akibatnya user ter-logout setiap kali halaman di-refresh.
Karena itu di Vercel API dipanggil lewat domain frontend sendiri: `next.config.ts` meneruskan `/api/v1/*` ke
`API_PROXY_TARGET` (rewrite), sehingga cookie-nya first-party.

- Env Vercel: `NEXT_PUBLIC_API_URL=/api/v1`, `API_PROXY_TARGET=https://13-229-220-146.sslip.io/api/v1`.
  Keduanya dibaca saat build, jadi redeploy (tanpa build cache) setelah mengubahnya.
- **`NEXT_PUBLIC_API_URL` wajib `/api/v1` persis.** Kalau berisi URL backend, frontend memanggil backend langsung dan proxy
  tidak terpakai. Ini yang membuat login gagal ("Tidak bisa terhubung ke server") saat Railway dimatikan 2026-12-03.
- Backend menerima request dari server Vercel, jadi ada satu proxy tambahan: `TRUST_PROXY` backend perlu dinaikkan
  (Caddy + Vercel = 2) supaya rate limit per IP tetap memakai IP user, bukan IP Vercel. Lihat `docs/AWS_MIGRATION.md` bagian 7.
- Dengan proxy, request dari browser tidak lintas domain lagi, jadi CORS tidak diperlukan untuk domain ini.

Tanpa proxy (memanggil backend langsung), atur seperti berikut.

Setelah deploy pertama, kirim domain production Vercel (mis. `https://moni-xxx.vercel.app`) ke Dharu untuk ditambahkan ke `CORS_ORIGIN` backend. Sebelum itu, request dari Vercel akan ditolak browser. Preview deployment (URL acak per commit) tidak masuk whitelist CORS, jadi testing integrasi dilakukan di domain production project.
