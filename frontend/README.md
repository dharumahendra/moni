# MONI — Frontend

Folder ini disiapkan untuk aplikasi web MONI (dikerjakan Razaqi). Belum ada kode. Inisialisasi project langsung **di dalam folder ini**. Contoh dengan Vite + React:

```bash
cd frontend
npm create vite@latest . -- --template react
npm install
npm run dev   # http://localhost:5173 — port ini sudah diizinkan CORS backend lokal & staging
```

Framework lain (Next.js, Vue, dsb.) juga boleh. Yang penting `package.json` ada di `frontend/`, bukan di root repo.

## Menghubungkan ke backend

| Environment | Base URL API |
|---|---|
| Lokal (`docker compose up` di root repo) | `http://localhost:3000/api/v1` |
| Staging (Railway) | `https://backend-staging-27ff6ecf.up.railway.app/api/v1` |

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
| Environment Variable | `VITE_API_URL` (atau `NEXT_PUBLIC_API_URL`) = base URL staging di atas |
| Settings → Git → Ignored Build Step | "Only build if there are changes in the root directory" — supaya perubahan backend tidak memicu build frontend |

Abaikan tawaran Vercel untuk membuat `vercel.json` dengan `services` backend/ml-service. Backend dan ml-service sudah di-deploy di Railway (lihat [`docs/DEPLOYMENT.md`](../docs/DEPLOYMENT.md)). Vercel hanya untuk frontend.

Setelah deploy pertama, kirim domain production Vercel (mis. `https://moni-xxx.vercel.app`) ke Dharu untuk ditambahkan ke `CORS_ORIGIN` backend. Sebelum itu, request dari Vercel akan ditolak browser. Preview deployment (URL acak per commit) tidak masuk whitelist CORS, jadi testing integrasi dilakukan di domain production project.
