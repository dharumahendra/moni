// Pemeriksaan konfigurasi saat start. `errors` = server menolak jalan (salah konfigurasi yang
// berbahaya), `warnings` = tetap jalan tapi dicatat di log supaya terlihat saat go-live.
// Di luar production hanya secret JWT yang wajib ada.
const MIN_SECRET_LENGTH = 32;

export function checkConfig(config) {
  const errors = [];
  const warnings = [];
  const { jwtSecret, jwtRefreshSecret } = config.auth;

  if (!jwtSecret || !jwtRefreshSecret) {
    errors.push('JWT_SECRET / JWT_REFRESH_SECRET belum diset. Tambahkan ke file .env (lihat .env.example).');
    return { errors, warnings };
  }
  if (config.env !== 'production') return { errors, warnings };

  if (jwtSecret.length < MIN_SECRET_LENGTH || jwtRefreshSecret.length < MIN_SECRET_LENGTH) {
    errors.push(`JWT_SECRET dan JWT_REFRESH_SECRET minimal ${MIN_SECRET_LENGTH} karakter di production (buat dengan crypto.randomBytes(32)).`);
  }
  if (jwtSecret === jwtRefreshSecret) {
    errors.push('JWT_SECRET dan JWT_REFRESH_SECRET harus berbeda: kalau sama, refresh token bisa dipakai sebagai access token.');
  }

  if (config.corsOrigin === '*') {
    warnings.push('CORS_ORIGIN masih "*" di production: set ke domain frontend (mis. https://moni.vercel.app).');
  }
  if (!config.trustProxy) {
    warnings.push('TRUST_PROXY tidak diset: di belakang proxy (Railway), semua user terlihat ber-IP sama sehingga rate limit per IP berlaku bersama.');
  }
  if (!config.exchangeRate.internalCronSecret) {
    warnings.push('INTERNAL_CRON_SECRET tidak diset: endpoint /internal/cron/* ditutup (503). Cron terjadwal di dalam proses tetap jalan.');
  }
  if (/[?&]sslmode=/.test(config.databaseUrl ?? '') && !config.databaseSslCaFile) {
    warnings.push(
      'DATABASE_URL memakai sslmode tapi DATABASE_SSL_CA_FILE kosong: pg memverifikasi sertifikat dengan CA sistem, yang menolak sertifikat Amazon RDS (/health/ready akan 503). Set ke CA bundle RDS.',
    );
  }
  if (config.llm && !config.llm.apiKey) {
    warnings.push('LLM_API_KEY tidak diset: pesan Smart Alert memakai template (tanpa LLM).');
  }
  if (config.corsOrigin !== '*' && config.auth.cookieSameSite !== 'none' && !isSameSiteAsBackend(config.corsOrigin)) {
    warnings.push('AUTH_COOKIE_SAMESITE bukan "none" padahal frontend beda domain: cookie refresh token tidak akan terkirim (login hilang setelah 15 menit).');
  }

  return { errors, warnings };
}

// Cukup heuristik: frontend Vercel/domain lain hampir pasti beda site dengan *.up.railway.app.
function isSameSiteAsBackend(corsOrigin) {
  return corsOrigin.split(',').every((origin) => /localhost|127\.0\.0\.1/.test(origin));
}
