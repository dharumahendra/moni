import { Router } from 'express';

const HOUR_MS = 3_600_000;

export function createHealthRouter({ db, commitSha, staleAfterHours = 48, now = () => Date.now() }) {
  const router = Router();

  // Liveness: apakah proses masih hidup? Sengaja tidak menyentuh database,
  // supaya container tidak di-restart hanya karena database sedang lambat.
  // `commit` dipakai workflow deploy untuk memastikan versi baru yang sedang live.
  router.get('/', (req, res) => {
    res.json({
      status: 'ok',
      commit: commitSha ?? null,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness: apakah siap melayani request? Butuh database yang bisa dihubungi (503 kalau tidak).
  // Kurs basi (cron tidak berhasil > staleAfterHours) hanya membuat status `degraded` dengan
  // HTTP 200: API tetap bisa melayani, dan healthcheck deploy Railway memakai endpoint ini,
  // jadi 503 di sini akan memblokir deploy perbaikan cron-nya sendiri.
  router.get('/ready', async (req, res) => {
    let lastFetchedAt;
    try {
      // Prisma menyimpan `updated_at` (timestamp tanpa zona) dalam UTC, tapi driver `pg` membaca
      // kolom tanpa zona sebagai jam lokal proses (TZ=Asia/Jakarta di Railway → meleset 7 jam).
      // AT TIME ZONE 'UTC' mengubahnya jadi timestamptz sehingga terbaca benar di TZ mana pun.
      const { rows } = await db.query("SELECT MAX(updated_at) AT TIME ZONE 'UTC' AS last_fetched_at FROM exchange_rates");
      lastFetchedAt = rows[0]?.last_fetched_at ?? null;
    } catch {
      return res.status(503).json({ status: 'not_ready', database: 'down' });
    }

    const exchangeRates = rateFreshness(lastFetchedAt, staleAfterHours, now());
    res.json({
      status: exchangeRates.status === 'fresh' ? 'ready' : 'degraded',
      database: 'up',
      exchangeRates,
    });
  });

  return router;
}

function rateFreshness(lastFetchedAt, staleAfterHours, nowMs) {
  if (!lastFetchedAt) return { status: 'missing', lastFetchedAt: null, ageHours: null, staleAfterHours };
  const fetchedAt = new Date(lastFetchedAt);
  const ageHours = Math.round(((nowMs - fetchedAt.getTime()) / HOUR_MS) * 10) / 10;
  return {
    status: ageHours > staleAfterHours ? 'stale' : 'fresh',
    lastFetchedAt: fetchedAt.toISOString(),
    ageHours,
    staleAfterHours,
  };
}
