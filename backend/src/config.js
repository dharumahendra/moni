import { SUPPORTED_CURRENCIES } from './lib/currencies.js';

// Semua konfigurasi dibaca dari environment variable, sehingga nilai lokal, CI,
// dan Azure cukup dibedakan lewat .env / App Settings tanpa mengubah kode.
export const config = {
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL,
  // CA untuk memverifikasi sertifikat database (Amazon RDS), lihat src/db.js.
  databaseSslCaFile: process.env.DATABASE_SSL_CA_FILE || undefined,
  // Pisahkan beberapa origin dengan koma, misalnya: https://app.contoh.com,http://localhost:5173
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  // Jumlah reverse proxy di depan backend (0 di lokal, biasanya 1 di hosting cloud).
  trustProxy: Number(process.env.TRUST_PROXY || 0),
  // Ditampilkan di GET /health. Railway otomatis mengisi RAILWAY_GIT_COMMIT_SHA untuk deploy
  // dari GitHub (lihat docs/DEPLOYMENT.md); GIT_COMMIT_SHA untuk override manual / host lain.
  commitSha: process.env.GIT_COMMIT_SHA || process.env.RAILWAY_GIT_COMMIT_SHA || undefined,

  // FR-01. Pakai `||` dengan alasan yang sama seperti blok exchangeRate di bawah.
  auth: {
    jwtSecret: process.env.JWT_SECRET || undefined,
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || undefined,
    // Dalam detik. Default: access 15 menit, refresh 7 hari.
    accessTokenTtl: Number(process.env.ACCESS_TOKEN_TTL || 900),
    refreshTokenTtl: Number(process.env.REFRESH_TOKEN_TTL || 604_800),
    // SameSite cookie refresh token. `none` wajib kalau frontend & backend beda site
    // (mis. *.vercel.app ↔ *.up.railway.app), dan hanya berlaku dengan cookie `secure` (production).
    cookieSameSite: process.env.AUTH_COOKIE_SAMESITE || 'lax',
    // Maksimal percobaan register/login per IP per 15 menit.
    rateLimit: { windowMs: 15 * 60 * 1000, max: Number(process.env.AUTH_RATE_LIMIT_MAX || 10) },
  },

  // Batas umum POST/PUT/PATCH/DELETE per user (atau per IP kalau belum login) per 15 menit.
  writeRateLimit: { windowMs: 15 * 60 * 1000, max: Number(process.env.WRITE_RATE_LIMIT_MAX || 300) },

  exchangeRate: {
    // Pakai `||` (bukan `??`) di seluruh field ini: docker-compose meneruskan variabel
    // yang tidak diset di .env sebagai string kosong, bukan `undefined`, jadi `??` tidak
    // akan jatuh ke default.
    // Frankfurter tidak butuh API key (lihat docs/Exchange_Rate_API_Comparison.md).
    apiBaseUrl: process.env.EXCHANGE_RATE_API_BASE_URL || 'https://api.frankfurter.dev/v1',
    baseCurrency: process.env.EXCHANGE_RATE_BASE_CURRENCY || 'IDR',
    // Mata uang tujuan yang dipantau. Default-nya sama dengan mata uang yang boleh dipilih
    // di goal (src/lib/currencies.js); minggu 8 akan diturunkan dari GOAL.targetCurrency aktif.
    trackedCurrencies: (process.env.EXCHANGE_RATE_TRACKED_CURRENCIES || SUPPORTED_CURRENCIES.join(','))
      .split(',')
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean),
    // Format cron standar 5 kolom. Default: setiap hari pukul 23:59 (lihat ML_Architecture.md 3.1).
    cronSchedule: process.env.EXCHANGE_RATE_CRON_SCHEDULE || '59 23 * * *',
    cronTimezone: 'Asia/Jakarta',
    // GET /health/ready melaporkan kurs basi kalau penarikan terakhir lebih lama dari ini.
    staleAfterHours: Number(process.env.EXCHANGE_RATE_STALE_HOURS || 48),
    source: 'frankfurter',
    // Header rahasia untuk endpoint internal /internal/cron/*, karena FR-01 (JWT) belum ada.
    // String kosong dianggap "tidak diset" supaya endpoint tidak diam-diam terkunci oleh
    // variabel docker-compose yang kosong.
    internalCronSecret: process.env.INTERNAL_CRON_SECRET || undefined,
  },

  // FR-04: upload mutasi rekening CSV.
  csvUpload: {
    maxFileSizeBytes: Number(process.env.CSV_UPLOAD_MAX_BYTES || 2 * 1024 * 1024),
    // Maksimal upload per user per 15 menit.
    rateLimit: { windowMs: 15 * 60 * 1000, max: Number(process.env.CSV_UPLOAD_RATE_LIMIT_MAX || 20) },
  },

  // FR-06: proxy ke ml-service (lihat ml-service/README.md). `ml-service` adalah nama
  // service di docker-compose.yml, jadi itu default yang jalan di dalam container tanpa
  // konfigurasi tambahan; untuk dev tanpa Docker, override ke http://localhost:8000.
  forecast: {
    serviceUrl: process.env.FORECAST_SERVICE_URL || 'http://ml-service:8000',
    // Berapa hari histori yang dikirim ke ml-service per permintaan forecast.
    historyDays: Number(process.env.FORECAST_HISTORY_DAYS || 180),
  },

  // FR-10: pesan Smart Alert ditulis ulang oleh LLM (docs/ML_Architecture.md §4) lewat endpoint Chat
  // Completions yang kompatibel OpenAI. Default: Gemini API (key dari Google AI Studio). Opsional: tanpa
  // LLM_API_KEY alert tetap dibuat dengan pesan template.
  llm: {
    apiKey: process.env.LLM_API_KEY || undefined,
    // Untuk OpenRouter: https://openrouter.ai/api/v1 (dan LLM_MODEL mis. google/gemini-2.5-flash).
    baseUrl: process.env.LLM_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: process.env.LLM_MODEL || 'gemini-2.5-flash',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 15_000),
    // reasoning_effort yang dikirim. "default" = tidak dikirim (untuk model/penyedia yang menolaknya).
    reasoningEffort: process.env.LLM_REASONING_EFFORT || 'none',
  },
};
