// Smoke test end-to-end untuk environment yang sudah ter-deploy (staging/production), lewat API
// publik. Aman dijalankan di production: user uji dibuat lalu dihapus lagi (DELETE /auth/me),
// tidak ada data yang tertinggal.
//
//   SMOKE_API_URL=https://.../api/v1 [SMOKE_EXPECT_COMMIT=<sha>] [SMOKE_FRONTEND_ORIGIN=https://...]
//   [DEMO_PASSWORD=...] npm run smoke
//
// Memakai 3 dari kuota register/login (10 per IP per 15 menit), +1 kalau DEMO_PASSWORD diisi.

const API = (process.env.SMOKE_API_URL || 'http://localhost:3000/api/v1').replace(/\/+$/, '');
const ORIGIN = new URL(API).origin;
const EXPECT_COMMIT = process.env.SMOKE_EXPECT_COMMIT;
const FRONTEND_ORIGIN = process.env.SMOKE_FRONTEND_ORIGIN;
const DEMO_PASSWORD = process.env.DEMO_PASSWORD;

const results = [];
let failed = 0;

async function check(name, fn) {
  const started = Date.now();
  try {
    const note = await fn();
    results.push(`  ✔ ${name}${note ? ` (${note})` : ''} ${Date.now() - started}ms`);
  } catch (err) {
    failed += 1;
    results.push(`  ✖ ${name}: ${err.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function call(method, path, { token, body, form, headers = {}, base = API } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }), ...headers },
    body: form ?? (body && JSON.stringify(body)),
    redirect: 'follow',
  });
  const text = await res.text();
  return { status: res.status, data: parseBody(text), headers: res.headers };
}

function parseBody(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

const expectStatus = (res, status) => {
  assert(res.status === status, `HTTP ${res.status}, diharapkan ${status}: ${JSON.stringify(res.data?.error ?? res.data).slice(0, 200)}`);
  return res.data;
};

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const daysFrom = (n) => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const ddmmyyyy = (iso) => iso.split('-').reverse().join('/');

async function main() {
  console.log(`Smoke test: ${API}\n`);
  const email = `smoke-${Date.now()}@smoke.test`;
  const password = `Smoke${Math.random().toString(36).slice(2, 10)}9`;
  let token;
  let goalId;

  await check('health: hidup dan commit sesuai', async () => {
    const { commit } = expectStatus(await call('GET', '/health'), 200);
    if (EXPECT_COMMIT) assert(commit?.startsWith(EXPECT_COMMIT.slice(0, 7)), `commit live ${commit}, diharapkan ${EXPECT_COMMIT}`);
    return commit?.slice(0, 7) ?? 'commit tidak diketahui';
  });

  await check('health/ready: database up, kurs segar', async () => {
    const ready = expectStatus(await call('GET', '/health/ready'), 200);
    assert(ready.database === 'up', `database ${ready.database}`);
    assert(ready.exchangeRates.status === 'fresh', `kurs ${ready.exchangeRates.status} (${ready.exchangeRates.ageHours} jam)`);
    return `kurs ${ready.exchangeRates.ageHours} jam`;
  });

  await check('header keamanan + X-Request-Id', async () => {
    const res = await call('GET', '/health');
    assert(res.headers.get('x-content-type-options') === 'nosniff', 'nosniff tidak ada');
    assert(res.headers.get('strict-transport-security'), 'HSTS tidak ada');
    assert(!res.headers.get('x-powered-by'), 'X-Powered-By bocor');
    assert(res.headers.get('x-request-id'), 'X-Request-Id tidak ada');
  });

  await check('404 memakai format error standar', async () => {
    const body = expectStatus(await call('GET', '/tidak-ada'), 404);
    assert(body.error?.code === 'NOT_FOUND', JSON.stringify(body));
  });

  await check('CORS', async () => {
    const origin = FRONTEND_ORIGIN ?? 'https://contoh-asing.example';
    const res = await call('OPTIONS', '/auth/login', { headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } });
    const allowed = res.headers.get('access-control-allow-origin');
    if (FRONTEND_ORIGIN) {
      assert(allowed === FRONTEND_ORIGIN, `origin frontend tidak diizinkan (allow-origin: ${allowed})`);
      assert(res.headers.get('access-control-allow-credentials') === 'true', 'allow-credentials bukan true (cookie refresh tidak akan terkirim)');
      return `${FRONTEND_ORIGIN} diizinkan dengan credentials`;
    }
    return allowed === '*' ? 'masih "*" (belum dikunci ke domain frontend)' : `origin asing ditolak, allow-origin: ${allowed ?? '-'}`;
  });

  await check('Swagger UI + openapi.json', async () => {
    const page = await call('GET', '/api/docs/', { base: ORIGIN });
    assert(page.status === 200 && String(page.data).includes('swagger-ui'), `halaman docs HTTP ${page.status}`);
    const spec = expectStatus(await call('GET', '/api/docs/openapi.json', { base: ORIGIN }), 200);
    return `${Object.keys(spec.paths).length} path`;
  });

  await check('kurs terbaru (publik)', async () => {
    const { data } = expectStatus(await call('GET', '/exchange-rates/latest'), 200);
    assert(data.length >= 6, `hanya ${data.length} mata uang`);
    return data.map((rate) => rate.targetCurrency).join(',');
  });

  await check('endpoint 🔒 tanpa token → 401', async () => {
    expectStatus(await call('GET', '/goals'), 401);
  });

  await check('register + login', async () => {
    expectStatus(await call('POST', '/auth/register', { body: { name: 'Smoke Test', email, password } }), 201);
    const login = await call('POST', '/auth/login', { body: { email, password } });
    token = expectStatus(login, 200).data.accessToken;
    const cookie = login.headers.get('set-cookie') ?? '';
    assert(/refreshToken=/.test(cookie) && /HttpOnly/i.test(cookie) && /Secure/i.test(cookie), 'cookie refresh tidak HttpOnly/Secure');
    return /SameSite=None/i.test(cookie) ? 'cookie SameSite=None; Secure' : 'cookie Secure (SameSite bukan None)';
  });

  if (token) {
    await check('goal + transaksi manual + upload CSV', async () => {
      goalId = expectStatus(
        await call('POST', '/goals', { token, body: { destinationCountry: 'Jepang', targetCurrency: 'JPY', targetDate: daysFrom(200), targetAmount: '300000' } }),
        201,
      ).data.goal.id;
      expectStatus(await call('POST', '/transactions', { token, body: { date: daysFrom(-2), amount: '5000000', type: 'INCOME', description: 'Gaji' } }), 201);
      const csv = ['Tanggal,Keterangan,Debit,Kredit', `${ddmmyyyy(daysFrom(-3))},GOJEK GORIDE,25.000,`, `${ddmmyyyy(daysFrom(-4))},NETFLIX.COM,186.000,`].join('\n');
      const form = new FormData();
      form.append('file', new Blob([csv], { type: 'text/csv' }), 'smoke.csv');
      const upload = expectStatus(await call('POST', '/transactions/upload-csv', { token, form }), 201).data;
      assert(upload.inserted === 2 && upload.categorized === 2, `CSV inserted ${upload.inserted}, categorized ${upload.categorized}`);
    });

    await check('saving-calculation + dashboard (kalkulasi + prediksi ml-service)', async () => {
      const calc = expectStatus(await call('GET', `/goals/${goalId}/saving-calculation`, { token }), 200).data.savingCalculation;
      const dashboard = expectStatus(await call('GET', `/goals/${goalId}/dashboard`, { token }), 200).data.dashboard;
      assert(dashboard.recentTransactions.length === 3, `recentTransactions ${dashboard.recentTransactions.length}`);
      return `${calc.status}, ml-service ${calc.forecast.fallback ? 'TIDAK tersedia (fallback)' : 'aktif'}`;
    });

    await check('burn-down chart (3 garis, menyambung di hari ini)', async () => {
      const { series, meta } = expectStatus(await call('GET', `/goals/${goalId}/burn-down-chart?range=all`, { token }), 200).data.burnDownChart;
      const today = series.find((p) => p.date === meta.today);
      assert(today && today.actual !== null && today.actual === today.projected, 'actual & projected tidak bertemu di hari ini');
      assert(series.at(-1).date === meta.targetDate, `titik terakhir ${series.at(-1).date} ≠ targetDate ${meta.targetDate}`);
      return `${series.length} titik, selesai diproyeksikan ${meta.projectedCompletionDate ?? 'tidak tercapai'}`;
    });

    await check('forecast langsung dari ml-service', async () => {
      const { data } = expectStatus(await call('GET', '/exchange-rates/forecast?target=JPY&horizon=7', { token }), 200);
      return `${data.predictions.length} hari, MAPE ${data.evaluation.mape}`;
    });

    await check('alerts + kategori', async () => {
      expectStatus(await call('GET', '/alerts', { token }), 200);
      const { categories } = expectStatus(await call('GET', '/categories', { token }), 200).data;
      assert(categories.length === 12, `${categories.length} kategori (seed belum jalan?)`);
    });

    await check('rate limit aktif di endpoint tulis', async () => {
      const res = await call('POST', '/transactions', { token, body: {} });
      assert(res.headers.get('ratelimit-policy') || res.headers.get('ratelimit'), 'header RateLimit tidak ada');
    });

    await check('hapus akun uji (bersih-bersih)', async () => {
      expectStatus(await call('DELETE', '/auth/me', { token, body: { password } }), 204);
      expectStatus(await call('POST', '/auth/login', { body: { email, password } }), 401);
    });
  }

  if (DEMO_PASSWORD) {
    await check('akun demo bisa login dan dashboard terisi', async () => {
      const demoToken = expectStatus(await call('POST', '/auth/login', { body: { email: 'demo.defisit@moni.test', password: DEMO_PASSWORD } }), 200).data.accessToken;
      const [goal] = expectStatus(await call('GET', '/goals', { token: demoToken }), 200).data.goals;
      const dashboard = expectStatus(await call('GET', `/goals/${goal.id}/dashboard`, { token: demoToken }), 200).data.dashboard;
      return `${dashboard.status}, ${dashboard.activeAlerts.length} alert aktif`;
    });
  }

  console.log(results.join('\n'));
  console.log(`\n${failed === 0 ? 'SEMUA LULUS' : `${failed} GAGAL`} (${results.length} cek)`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
