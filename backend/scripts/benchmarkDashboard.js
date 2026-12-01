// Benchmark sekali jalan untuk NFR performa dashboard (< 500 ms, BACKEND_DEVOPS_PLAN M10.1).
// Membuat user sementara dengan N transaksi setahun terakhir, memanggil GET /goals/:id/dashboard
// berulang kali lewat app in-process, lalu menghapus semua data buatannya.
//
//   DATABASE_URL=... node scripts/benchmarkDashboard.js [--transactions=5000] [--runs=30]
//
// ml-service dibuat langsung gagal (fallback kurs terakhir), jadi yang diukur adalah kerja
// backend + database. Dalam kondisi normal pun ml-service jarang dipanggil: prediksi di-cache
// per mata uang per tanggal kurs, dan kegagalan di-cooldown 60 detik (rateOutlookService.js).
import { randomUUID } from 'node:crypto';
import request from 'supertest';

// Sebelum modul backend di-import: logger dibuat saat import.
process.env.LOG_LEVEL ||= 'silent';
global.fetch = async () => {
  throw new TypeError('fetch failed');
};
const { createApp } = await import('../src/app.js');
const { config } = await import('../src/config.js');
const { signAccessToken } = await import('../src/lib/jwt.js');
const { prisma } = await import('../src/prisma.js');
const { todayInJakarta } = await import('../src/validators/common.js');

const arg = (name, fallback) => Number(process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback);
const TRANSACTIONS = arg('transactions', 5000);
const RUNS = arg('runs', 30);
const SOURCE = 'dashboard-benchmark';
const CURRENCY = 'USD';
const auth = { ...config.auth, jwtSecret: 'benchmark-secret', jwtRefreshSecret: 'benchmark-refresh' };

const today = todayInJakarta();
const dayOffset = (days) => new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000);

const user = await prisma.user.create({ data: { name: 'Benchmark', email: `bench-${randomUUID()}@benchmark.test`, passwordHash: 'x' } });
try {
  await prisma.exchangeRate.createMany({
    data: Array.from({ length: 30 }, (_, i) => ({ baseCurrency: 'IDR', targetCurrency: CURRENCY, date: dayOffset(i), rate: '0.000063000000', source: SOURCE })),
    skipDuplicates: true,
  });
  const categories = await prisma.category.findMany();
  await prisma.transaction.createMany({
    data: Array.from({ length: TRANSACTIONS }, (_, i) => ({
      userId: user.id,
      date: dayOffset(i % 365),
      amount: i % 10 === 0 ? '3000000' : String(10_000 + (i % 50) * 1000),
      type: i % 10 === 0 ? 'INCOME' : 'EXPENSE',
      categoryId: categories[i % categories.length]?.id ?? null,
      description: `benchmark ${i}`,
      source: 'MANUAL',
    })),
  });
  const goal = await prisma.goal.create({
    data: { userId: user.id, targetCurrency: CURRENCY, targetDate: dayOffset(-365), targetAmount: '5000' },
  });

  const app = createApp({ db: { query: async () => ({ rows: [] }) }, prisma, config: { auth, forecast: { serviceUrl: 'http://127.0.0.1:1', historyDays: 180 } } });
  const token = `Bearer ${signAccessToken(user, auth)}`;
  const path = `/api/v1/goals/${goal.id}/dashboard`;

  await request(app).get(path).set('Authorization', token); // pemanasan koneksi pool & JIT
  const timings = [];
  for (let i = 0; i < RUNS; i += 1) {
    const started = performance.now();
    const res = await request(app).get(path).set('Authorization', token);
    timings.push(performance.now() - started);
    if (res.status !== 200) throw new Error(`Status ${res.status}: ${JSON.stringify(res.body)}`);
  }

  timings.sort((a, b) => a - b);
  const pick = (p) => timings[Math.min(timings.length - 1, Math.floor((p / 100) * timings.length))].toFixed(1);
  console.log(JSON.stringify({ transactions: TRANSACTIONS, runs: RUNS, p50Ms: pick(50), p95Ms: pick(95), maxMs: timings.at(-1).toFixed(1) }));
} finally {
  await prisma.user.delete({ where: { id: user.id } });
  await prisma.exchangeRate.deleteMany({ where: { source: SOURCE } });
  await prisma.$disconnect();
}
