// Buat (atau reset) akun demo untuk UAT/demo, hanya lewat API publik, persis seperti user asli:
// register → login → goal → upload mutasi CSV (31–90 hari lalu) → transaksi manual (30 hari
// terakhir) → picu cron supaya target harian & Smart Alert langsung muncul.
//
//   DEMO_PASSWORD=... [DEMO_API_URL=https://.../api/v1] [INTERNAL_CRON_SECRET=...] npm run seed:demo
//
// Dijalankan ulang = reset: akun lama dihapus lewat DELETE /auth/me lalu dibuat ulang.
// Catatan: register/login dibatasi 10 per IP per 15 menit, jadi jangan jalankan lebih dari
// ±2 kali dalam 15 menit.

const API = (process.env.DEMO_API_URL || 'http://localhost:3000/api/v1').replace(/\/+$/, '');
const PASSWORD = process.env.DEMO_PASSWORD;
const CRON_SECRET = process.env.INTERNAL_CRON_SECRET;

if (!PASSWORD || PASSWORD.length < 8 || !/[A-Za-z]/.test(PASSWORD) || !/\d/.test(PASSWORD)) {
  console.error('DEMO_PASSWORD wajib diisi: minimal 8 karakter, mengandung huruf dan angka.');
  process.exit(1);
}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const daysAgo = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const daysAhead = (n) => daysAgo(-n);
const ddmmyyyy = (iso) => iso.split('-').reverse().join('/');
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const rupiah = (n) => new Intl.NumberFormat('id-ID').format(n);

// Pola transaksi berulang. `days` = berapa hari lalu. `csv` = deskripsi gaya mutasi bank (dikategorikan
// otomatis oleh FR-04), `manual` = deskripsi yang diketik user, `category` = nama kategori standar.
const PERSONAS = [
  {
    key: 'aman',
    name: 'Demo Aman',
    email: 'demo.aman@moni.test',
    goal: { destinationCountry: 'Australia', targetCurrency: 'AUD', targetDate: daysAhead(330), targetAmount: '4000' },
    story: 'Tabungan rutin, target AUD 4.000 dalam ±11 bulan → ON_TRACK',
    items: [
      { days: [5, 35, 65], type: 'INCOME', amount: 8_000_000, csv: 'GAJI PT MAJU JAYA', manual: 'Gaji bulanan' },
      { days: [3, 33, 63], amount: 1_500_000, category: 'Sewa/Kos', csv: 'TRF BAYAR KOS', manual: 'Bayar kos' },
      { days: range(2, 86, 7), amount: 220_000, category: 'Makanan Pokok', csv: 'INDOMARET', manual: 'Belanja mingguan' },
      { days: range(1, 89, 4), amount: 24_000, category: 'Transportasi', csv: 'GOJEK GORIDE', manual: 'Ojek ke kampus' },
      { days: [12, 42, 72], amount: 200_000, category: 'Tagihan Utilitas', csv: 'PLN TOKEN LISTRIK', manual: 'Token listrik' },
      { days: [10, 40, 70], amount: 54_000, category: 'Langganan Digital', csv: 'SPOTIFY', manual: 'Spotify' },
      { days: range(6, 90, 14), amount: 45_000, category: 'Kopi/Snack', csv: 'KOPI KENANGAN', manual: 'Kopi' },
      { days: [20, 50, 80], amount: 120_000, category: 'Hiburan', csv: 'CGV CINEMAS', manual: 'Nonton bioskop' },
      { days: [44, 74], amount: 150_000, csv: 'TRF KE IBU', manual: null },
    ],
  },
  {
    key: 'defisit',
    name: 'Demo Defisit',
    email: 'demo.defisit@moni.test',
    goal: { destinationCountry: 'Jepang', targetCurrency: 'JPY', targetDate: daysAhead(150), targetAmount: '900000' },
    story: 'Pemasukan part-time, target JPY 900.000 dalam 5 bulan, hiburan melonjak → DEFICIT + Smart Alert',
    items: [
      { days: [8, 38, 68], type: 'INCOME', amount: 4_500_000, csv: 'GAJI PART TIME CAFE', manual: 'Gaji part-time' },
      { days: [4, 34, 64], amount: 1_200_000, category: 'Sewa/Kos', csv: 'TRF BAYAR KOS', manual: 'Bayar kos' },
      { days: range(2, 86, 7), amount: 180_000, category: 'Makanan Pokok', csv: 'ALFAMART', manual: 'Belanja mingguan' },
      { days: range(1, 89, 3), amount: 30_000, category: 'Transportasi', csv: 'GRAB GRABBIKE', manual: 'Ojek online' },
      { days: range(5, 89, 7), amount: 85_000, category: 'Makan di Luar', csv: 'GRABFOOD', manual: 'Makan di luar' },
      { days: [10, 40, 70], amount: 186_000, category: 'Langganan Digital', csv: 'NETFLIX.COM', manual: 'Netflix' },
      { days: range(3, 89, 5), amount: 38_000, category: 'Kopi/Snack', csv: 'STARBUCKS', manual: 'Kopi' },
      // Hiburan: Rp250.000 di bulan sebelumnya → Rp900.000 di 30 hari terakhir (OVERSPENDING).
      { days: [45], amount: 250_000, category: 'Hiburan', csv: 'CGV CINEMAS', manual: 'Nonton bioskop' },
      { days: [4, 11, 18, 25], amount: 225_000, category: 'Hiburan', csv: null, manual: 'Konser & karaoke' },
      { days: [80], amount: 750_000, category: 'Gadget', csv: 'ERAFONE', manual: 'Earphone' },
    ],
  },
];

async function call(method, path, { token, body, form, headers = {} } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: form ?? (body && JSON.stringify(body)),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  return { status: res.status, data };
}

function expect(res, status, step) {
  if (res.status !== status) {
    throw new Error(`${step}: HTTP ${res.status} ${JSON.stringify(res.data?.error ?? res.data)}`);
  }
  return res.data;
}

async function login(email) {
  const res = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
  return res.status === 200 ? res.data.data.accessToken : null;
}

async function seedPersona(persona) {
  // Reset: hapus akun lama (cascade ke seluruh datanya).
  const oldToken = await login(persona.email);
  if (oldToken) expect(await call('DELETE', '/auth/me', { token: oldToken, body: { password: PASSWORD } }), 204, 'Hapus akun lama');

  const registered = await call('POST', '/auth/register', { body: { name: persona.name, email: persona.email, password: PASSWORD } });
  if (registered.status === 409) {
    throw new Error(`${persona.email} sudah terdaftar dengan password lain. Pakai DEMO_PASSWORD yang lama untuk me-reset.`);
  }
  expect(registered, 201, 'Register');
  const token = await login(persona.email);
  const categories = expect(await call('GET', '/categories', { token }), 200, 'Ambil kategori').data.categories;
  const categoryIds = Object.fromEntries(categories.map((c) => [c.name, c.id]));

  const goal = expect(await call('POST', '/goals', { token, body: persona.goal }), 201, 'Buat goal').data.goal;

  const entries = persona.items.flatMap((item) =>
    item.days.map((days) => ({ ...item, days, date: daysAgo(days), type: item.type ?? 'EXPENSE' })),
  );

  // 31–90 hari lalu: satu file mutasi CSV (Debit/Kredit seperti mutasi bank).
  const csvRows = entries.filter((e) => e.days > 30 && e.csv).sort((a, b) => b.days - a.days);
  const csv = [
    'Tanggal,Keterangan,Debit,Kredit',
    ...csvRows.map((e) => `${ddmmyyyy(e.date)},${e.csv},${e.type === 'EXPENSE' ? e.amount : ''},${e.type === 'INCOME' ? e.amount : ''}`),
  ].join('\n');
  const form = new FormData();
  form.append('file', new Blob([csv], { type: 'text/csv' }), `mutasi-${persona.key}-${daysAgo(90)}_${daysAgo(31)}.csv`);
  const upload = expect(await call('POST', '/transactions/upload-csv', { token, form }), 201, 'Upload CSV').data;

  // 30 hari terakhir: dicatat manual.
  const manual = entries.filter((e) => e.days <= 30 && e.manual);
  for (const e of manual) {
    expect(
      await call('POST', '/transactions', {
        token,
        body: { date: e.date, amount: String(e.amount), type: e.type, description: e.manual, categoryId: e.category ? categoryIds[e.category] : null },
      }),
      201,
      `Transaksi ${e.date} ${e.manual}`,
    );
  }

  return { token, goal, upload, manualCount: manual.length };
}

async function main() {
  console.log(`API: ${API}`);

  const results = [];
  for (const persona of PERSONAS) {
    results.push({ persona, ...(await seedPersona(persona)) });
  }

  if (CRON_SECRET) {
    const cron = await call('POST', '/internal/cron/fetch-exchange-rate', { headers: { 'x-internal-cron-secret': CRON_SECRET } });
    console.log(cron.status === 200 ? `Cron: ${JSON.stringify(cron.data.recalculation)}` : `Cron gagal: HTTP ${cron.status}`);
  } else {
    console.log('INTERNAL_CRON_SECRET tidak diset: alert baru muncul setelah cron harian 23:59 WIB.');
  }

  for (const { persona, token, goal, upload, manualCount } of results) {
    const dashboard = (await call('GET', `/goals/${goal.id}/dashboard`, { token })).data?.data?.dashboard;
    console.log(`\n${persona.email}  (${persona.story})`);
    console.log(`  CSV: ${upload.inserted} transaksi (${upload.categorized} terkategori otomatis), manual: ${manualCount}`);
    if (dashboard?.progress) {
      console.log(
        `  Status ${dashboard.status} | terkumpul Rp${rupiah(Number(dashboard.progress.collectedIdr))} (${dashboard.progress.percentage}%) | target harian Rp${rupiah(Number(dashboard.dailyTarget))} | alert aktif: ${dashboard.activeAlerts.length}`,
      );
    } else {
      console.log(`  Dashboard: ${JSON.stringify(dashboard?.warnings ?? dashboard)}`);
    }
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
