import { SUPPORTED_CURRENCIES } from '../lib/currencies.js';

// Spesifikasi OpenAPI 3.1 untuk Swagger UI di /api/docs. Ditulis manual supaya mudah dibaca
// frontend; test/openapi.test.js memastikan setiap route Express terdokumentasi (dan sebaliknya)
// serta contoh request lolos validator zod yang sebenarnya. Uraian aturan bisnis lengkap ada di
// docs/API.md.

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const money = (example, description) => ({ type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$', example, ...(description && { description }) });
const date = (example) => ({ type: 'string', format: 'date', example });
const dateTime = { type: 'string', format: 'date-time' };
const uuid = { type: 'string', format: 'uuid' };
const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });

const json = (schema, example) => ({ content: { 'application/json': { schema, ...(example && { example }) } } });
const data = (properties) => ({ type: 'object', required: ['data'], properties: { data: { type: 'object', properties } } });
const ok = (description, properties, extra = {}) => ({ description, ...json({ ...data(properties), ...extra }) });
const paged = (description, properties) =>
  ok(description, properties, { properties: { data: { type: 'object', properties }, meta: ref('PageMeta') } });
const noContent = { description: 'Berhasil, tanpa body' };

const errorResponse = (description, codes) => ({
  description,
  ...json(ref('Error'), { error: { code: codes[0], message: '…' } }),
  ...(codes.length > 1 && { 'x-error-codes': codes }),
});
const err = {
  400: errorResponse('Data tidak valid (`VALIDATION_ERROR`, `details` per field)', ['VALIDATION_ERROR']),
  401: errorResponse('Token tidak ada, tidak valid, atau kedaluwarsa', ['UNAUTHORIZED']),
  404: errorResponse('Tidak ditemukan atau milik user lain', ['NOT_FOUND']),
  429: errorResponse('Terlalu banyak request (lihat header `RateLimit`)', ['TOO_MANY_REQUESTS']),
};

const idParam = (what) => ({ name: 'id', in: 'path', required: true, description: `ID ${what}`, schema: uuid });
const query = (name, schema, description) => ({ name, in: 'query', required: false, schema, ...(description && { description }) });
const pageParams = [
  query('page', { type: 'integer', minimum: 1, default: 1 }),
  query('perPage', { type: 'integer', minimum: 1, maximum: 100, default: 20 }),
];
const secured = { security: [{ bearerAuth: [] }] };

// Contoh request, juga dipakai test untuk memastikan lolos validator.
export const requestExamples = {
  register: { name: 'Budi', email: 'budi@contoh.com', password: 'rahasia123' },
  login: { email: 'budi@contoh.com', password: 'rahasia123' },
  deleteAccount: { password: 'rahasia123' },
  createGoal: { destinationCountry: 'Australia', targetCurrency: 'AUD', targetDate: '2099-07-01', targetAmount: '25000.50' },
  updateGoal: { targetAmount: '30000' },
  createTransaction: { date: '2026-02-10', amount: '35000.75', type: 'EXPENSE', categoryId: null, description: 'Kopi susu' },
  updateTransaction: { categoryId: '8c1f2a64-5d1e-4c3b-9a7f-2b6e4d1c0a99' },
  backfill: { from: '2025-01-01', to: '2025-12-31' },
};

const schemas = {
  Error: {
    type: 'object',
    required: ['error'],
    properties: {
      error: {
        type: 'object',
        required: ['code', 'message'],
        properties: {
          code: { type: 'string', example: 'VALIDATION_ERROR' },
          message: { type: 'string' },
          details: {
            description: 'Untuk VALIDATION_ERROR: daftar `{ field, message }`. Error lain bisa berisi objek detail',
            anyOf: [{ type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } }, { type: 'object' }],
          },
        },
      },
    },
  },
  PageMeta: {
    type: 'object',
    properties: { page: { type: 'integer', example: 1 }, perPage: { type: 'integer', example: 20 }, total: { type: 'integer', example: 42 } },
  },
  User: {
    type: 'object',
    properties: { id: uuid, name: { type: 'string', example: 'Budi' }, email: { type: 'string', format: 'email' }, createdAt: dateTime },
  },
  Session: {
    type: 'object',
    properties: {
      user: ref('User'),
      accessToken: { type: 'string', description: 'Simpan di memori, kirim sebagai `Authorization: Bearer <token>`' },
      tokenType: { type: 'string', const: 'Bearer' },
      expiresIn: { type: 'integer', description: 'Detik', example: 900 },
    },
  },
  Goal: {
    type: 'object',
    properties: {
      id: uuid,
      destinationCountry: nullable({ type: 'string', example: 'Australia' }),
      targetCurrency: { type: 'string', enum: SUPPORTED_CURRENCIES },
      targetDate: date('2027-07-01'),
      targetAmount: money('25000.50', 'Dalam mata uang tujuan'),
      status: { type: 'string', enum: ['ACTIVE', 'ACHIEVED', 'CANCELLED'] },
      createdAt: dateTime,
      updatedAt: dateTime,
    },
  },
  GoalInput: {
    type: 'object',
    properties: {
      destinationCountry: nullable({ type: 'string', maxLength: 100 }),
      targetCurrency: { type: 'string', enum: SUPPORTED_CURRENCIES, description: 'Tidak peka huruf besar/kecil' },
      targetDate: { ...date('2027-07-01'), description: 'Harus setelah hari ini (WIB)' },
      targetAmount: money('25000.50', '> 0, maks. 2 desimal, maks. 12 digit sebelum koma. String disarankan, number juga diterima'),
    },
  },
  Category: {
    type: 'object',
    properties: { id: uuid, name: { type: 'string', example: 'Hiburan' }, type: { type: 'string', enum: ['ESSENTIAL', 'NON_ESSENTIAL'] } },
  },
  Transaction: {
    type: 'object',
    properties: {
      id: uuid,
      date: date('2026-02-10'),
      amount: money('35000.75', 'IDR'),
      type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
      categoryId: nullable(uuid),
      category: nullable(ref('Category')),
      description: nullable({ type: 'string', example: 'Kopi susu' }),
      source: { type: 'string', enum: ['MANUAL', 'CSV'] },
      csvUploadId: nullable(uuid),
      createdAt: dateTime,
    },
  },
  TransactionInput: {
    type: 'object',
    properties: {
      date: { ...date('2026-02-10'), description: 'Tidak boleh di masa depan (WIB)' },
      amount: money('35000.75', 'IDR, > 0, maks. 2 desimal'),
      type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
      categoryId: nullable({ ...uuid, description: 'Dari GET /categories' }),
      description: nullable({ type: 'string', maxLength: 255 }),
    },
  },
  CsvUploadResult: {
    type: 'object',
    properties: {
      uploadId: uuid,
      fileName: { type: 'string', example: 'mutasi-februari.csv' },
      status: { type: 'string', example: 'COMPLETED' },
      inserted: { type: 'integer', example: 42 },
      categorized: { type: 'integer', example: 30 },
      uncategorized: { type: 'integer', example: 12 },
      skipped: { type: 'integer', example: 2 },
      errors: { type: 'array', items: { type: 'object', properties: { row: { type: 'integer' }, reason: { type: 'string' } } } },
    },
  },
  CsvUpload: {
    type: 'object',
    properties: { id: uuid, fileName: { type: 'string' }, status: { type: 'string' }, uploadedAt: dateTime, transactionCount: { type: 'integer' } },
  },
  ExchangeRate: {
    type: 'object',
    properties: {
      baseCurrency: { type: 'string', example: 'IDR' },
      targetCurrency: { type: 'string', example: 'AUD' },
      date: date('2026-11-30'),
      rate: { type: 'string', example: '0.000095', description: 'Mata uang tujuan per 1 IDR' },
      source: { type: 'string', example: 'frankfurter' },
    },
  },
  Forecast: {
    type: 'object',
    properties: {
      model: { type: 'string', enum: ['linear_regression', 'moving_average'] },
      window: { type: 'integer', example: 7 },
      horizon: { type: 'integer', example: 7 },
      predictions: { type: 'array', items: { type: 'object', properties: { date: date('2026-11-29'), predicted_rate: { type: 'number', example: 0.0000921 } } } },
      evaluation: {
        type: 'object',
        properties: { mape: nullable({ type: 'number' }), rmse: nullable({ type: 'number' }), test_size: { type: 'integer' } },
      },
    },
  },
  SavingCalculation: {
    type: 'object',
    properties: {
      id: uuid,
      goalId: uuid,
      date: date('2026-12-01'),
      status: { type: 'string', enum: ['ON_TRACK', 'AT_RISK', 'DEFICIT'] },
      reasons: {
        type: 'array',
        items: { type: 'string', enum: ['DEADLINE_PASSED', 'EXCEEDS_SAVING_CAPACITY', 'RATE_WEAKENING', 'DAILY_TARGET_JUMP', 'GOAL_ACHIEVED'] },
      },
      goalAchieved: { type: 'boolean' },
      currency: { type: 'string', example: 'SGD' },
      dailyTarget: money('1065822.79', 'IDR per hari'),
      daysRemaining: { type: 'integer', example: 100 },
      requiredAmountIdr: money('126582278.49'),
      collectedIdr: money('20000000.00'),
      remainingIdr: money('106582278.49'),
      savingCapacityPerDay: nullable(money('6666666.66')),
      rate: {
        type: 'object',
        properties: {
          latest: { type: 'string' },
          latestDate: date('2026-12-01'),
          predicted: { type: 'string' },
          changePercent: { type: 'number', example: 1.2658 },
          latestIdrPerUnit: { type: 'string', example: '12500.00' },
          predictedIdrPerUnit: { type: 'string', example: '12658.23' },
        },
      },
      forecast: {
        type: 'object',
        properties: {
          model: { type: 'string' },
          mape: nullable({ type: 'number' }),
          fallback: { type: 'boolean', description: 'true = ml-service tidak tersedia, prediksi = kurs terakhir' },
          horizonDays: { type: 'integer' },
          staleRateDays: { type: 'integer' },
        },
      },
    },
  },
  Recommendation: {
    type: 'object',
    properties: {
      id: uuid,
      categoryId: uuid,
      categoryName: { type: 'string', example: 'Makan di Luar' },
      categoryType: { type: 'string', enum: ['ESSENTIAL', 'NON_ESSENTIAL'] },
      cutAmount: money('320000', 'Saran potongan per bulan (IDR)'),
    },
  },
  Alert: {
    type: 'object',
    properties: {
      id: uuid,
      goalId: uuid,
      type: { type: 'string', enum: ['DEFICIT_RISK', 'RATE_WEAKENING', 'OVERSPENDING'] },
      message: { type: 'string', example: 'Rupiah diprediksi melemah 2,17% terhadap JPY dalam 7 hari ke depan. …' },
      date: dateTime,
      isRead: { type: 'boolean' },
      recommendations: { type: 'array', items: ref('Recommendation') },
    },
  },
  BurnDownChart: {
    type: 'object',
    description:
      'Semua nilai = sisa kebutuhan dana dalam IDR (rupiah bulat, number). `actual` terisi s.d. hari ini, `projected` dari hari ini s.d. targetDate (keduanya bertemu di hari ini), `ideal` garis lurus dari actual(startDate) ke 0 di targetDate.',
    properties: {
      series: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            date: date('2026-12-02'),
            ideal: nullable({ type: 'number', example: 4347826 }),
            actual: nullable({ type: 'number', example: 8500000 }),
            projected: nullable({ type: 'number', example: 8500000 }),
          },
        },
      },
      meta: {
        type: 'object',
        properties: {
          unit: { type: 'string', enum: ['IDR'] },
          currency: { type: 'string', enum: SUPPORTED_CURRENCIES },
          targetAmount: money('1000.00', 'Dalam mata uang tujuan'),
          targetDate: date('2027-03-12'),
          startDate: { ...date('2026-11-17'), description: 'Paling awal antara goal dibuat dan transaksi pertama' },
          today: date('2026-12-02'),
          range: { type: 'string', enum: ['30d', '90d', 'all'] },
          status: { type: 'string', enum: ['ON_TRACK', 'AT_RISK', 'DEFICIT'], description: 'Status engine FR-07 (sama dengan dashboard)' },
          savingCapacityPerDay: nullable(money('250000.00')),
          projectedShortfallIdr: { type: 'number', description: 'Sisa yang diproyeksikan belum terkumpul di targetDate; 0 = tercapai' },
          projectedCompletionDate: nullable({ ...date('2027-01-05'), description: 'null = tidak tercapai dengan laju sekarang (atau > 10 tahun)' }),
          projectedOnTime: { type: 'boolean' },
          forecast: {
            type: 'object',
            properties: { model: nullable({ type: 'string' }), fallback: { type: 'boolean' } },
          },
        },
      },
    },
  },
  Dashboard: {
    type: 'object',
    description: 'Kalau `warnings` berisi `GOAL_CANCELLED`/`RATES_UNAVAILABLE`, field kalkulasi bernilai null',
    properties: {
      goal: ref('Goal'),
      status: nullable({ type: 'string', enum: ['ON_TRACK', 'AT_RISK', 'DEFICIT'] }),
      reasons: { type: 'array', items: { type: 'string' } },
      progress: nullable({
        type: 'object',
        properties: {
          collectedIdr: money('40000000.00'),
          targetIdr: money('160000000.00'),
          remainingIdr: money('120000000.00'),
          percentage: { type: 'number', minimum: 0, maximum: 100, example: 25 },
        },
      }),
      dailyTarget: nullable(money('303797.47')),
      daysRemaining: nullable({ type: 'integer' }),
      savingCapacityPerDay: nullable(money('200000.00')),
      latestRate: nullable({
        type: 'object',
        properties: { currency: { type: 'string' }, date: date('2026-11-30'), rate: { type: 'string' }, idrPerUnit: { type: 'string' }, staleDays: { type: 'integer' } },
      }),
      ratePrediction: nullable({
        type: 'object',
        properties: {
          rate: { type: 'string' },
          idrPerUnit: { type: 'string' },
          changePercent: { type: 'number' },
          horizonDays: { type: 'integer' },
          model: { type: 'string' },
          mape: nullable({ type: 'number' }),
          fallback: { type: 'boolean' },
        },
      }),
      recentTransactions: { type: 'array', maxItems: 5, items: ref('Transaction') },
      activeAlerts: { type: 'array', maxItems: 10, items: ref('Alert') },
      warnings: { type: 'array', items: { type: 'string', enum: ['GOAL_CANCELLED', 'RATES_UNAVAILABLE'] } },
    },
  },
  Health: {
    type: 'object',
    properties: {
      status: { type: 'string', example: 'ok' },
      commit: nullable({ type: 'string', description: 'Commit yang sedang live' }),
      uptime: { type: 'integer', description: 'Detik' },
      timestamp: dateTime,
    },
  },
  Readiness: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['ready', 'degraded', 'not_ready'] },
      database: { type: 'string', enum: ['up', 'down'] },
      exchangeRates: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['fresh', 'stale', 'missing'] },
          lastFetchedAt: nullable(dateTime),
          ageHours: nullable({ type: 'number' }),
          staleAfterHours: { type: 'number' },
        },
      },
    },
  },
};

const paths = {
  '/health': {
    get: { tags: ['Health'], summary: 'Liveness', responses: { 200: { description: 'Server hidup', ...json(ref('Health')) } } },
  },
  '/health/ready': {
    get: {
      tags: ['Health'],
      summary: 'Readiness: database + kesegaran kurs',
      description: 'Kurs basi tetap `200` dengan `status: degraded`. Hanya database mati yang `503`.',
      responses: { 200: { description: 'Siap', ...json(ref('Readiness')) }, 503: { description: 'Database tidak bisa dihubungi', ...json(ref('Readiness')) } },
    },
  },

  '/auth/register': {
    post: {
      tags: ['Auth'],
      summary: 'Daftar akun',
      description: 'Password minimal 8 karakter, berisi huruf dan angka. Email dinormalkan ke huruf kecil. Rate limit 10 per IP per 15 menit.',
      requestBody: {
        required: true,
        ...json(
          {
            type: 'object',
            required: ['name', 'email', 'password'],
            properties: {
              name: { type: 'string', maxLength: 100 },
              email: { type: 'string', format: 'email' },
              password: { type: 'string', minLength: 8, maxLength: 128 },
            },
          },
          requestExamples.register,
        ),
      },
      responses: {
        201: ok('Akun dibuat', { user: ref('User') }),
        400: err[400],
        409: errorResponse('Email sudah terdaftar', ['EMAIL_TAKEN']),
        429: err[429],
      },
    },
  },
  '/auth/login': {
    post: {
      tags: ['Auth'],
      summary: 'Login',
      description: 'Mengembalikan access token di body dan refresh token di cookie httpOnly `refreshToken` (panggil dengan `credentials: "include"`).',
      requestBody: {
        required: true,
        ...json(
          { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } } },
          requestExamples.login,
        ),
      },
      responses: {
        200: { description: 'Berhasil login', ...json({ type: 'object', properties: { data: ref('Session') } }) },
        400: err[400],
        401: errorResponse('Email atau password salah', ['INVALID_CREDENTIALS']),
        429: err[429],
      },
    },
  },
  '/auth/refresh': {
    post: {
      tags: ['Auth'],
      summary: 'Perbarui access token',
      description: 'Tanpa body, memakai cookie `refreshToken`. Refresh token dirotasi.',
      responses: { 200: { description: 'Sesi baru', ...json({ type: 'object', properties: { data: ref('Session') } }) }, 401: err[401] },
    },
  },
  '/auth/logout': {
    post: { tags: ['Auth'], summary: 'Logout (hapus cookie refresh token)', responses: { 204: noContent } },
  },
  '/auth/me': {
    get: { tags: ['Auth'], summary: 'User yang sedang login', ...secured, responses: { 200: ok('User', { user: ref('User') }), 401: err[401] } },
    delete: {
      tags: ['Auth'],
      summary: 'Hapus akun sendiri beserta seluruh datanya',
      description: 'Tidak bisa dibatalkan. Goal, transaksi, upload CSV, dan alert ikut terhapus. Wajib konfirmasi password.',
      ...secured,
      requestBody: {
        required: true,
        ...json({ type: 'object', required: ['password'], properties: { password: { type: 'string' } } }, requestExamples.deleteAccount),
      },
      responses: {
        204: noContent,
        400: err[400],
        401: errorResponse('Password salah (`INVALID_CREDENTIALS`) atau tanpa token (`UNAUTHORIZED`)', ['INVALID_CREDENTIALS', 'UNAUTHORIZED']),
      },
    },
  },

  '/goals': {
    post: {
      tags: ['Goals'],
      summary: 'Buat goal keberangkatan',
      ...secured,
      requestBody: { required: true, ...json({ ...ref('GoalInput'), required: ['targetCurrency', 'targetDate', 'targetAmount'] }, requestExamples.createGoal) },
      responses: { 201: ok('Goal dibuat', { goal: ref('Goal') }), 400: err[400], 401: err[401] },
    },
    get: {
      tags: ['Goals'],
      summary: 'Daftar goal',
      description: 'Tanpa `status`, goal CANCELLED tidak ditampilkan. Urut dari targetDate terdekat.',
      ...secured,
      parameters: [query('status', { type: 'string', enum: ['ACTIVE', 'ACHIEVED', 'CANCELLED'] })],
      responses: { 200: ok('Daftar goal', { goals: { type: 'array', items: ref('Goal') } }), 400: err[400], 401: err[401] },
    },
  },
  '/goals/{id}': {
    parameters: [idParam('goal')],
    get: { tags: ['Goals'], summary: 'Detail goal', ...secured, responses: { 200: ok('Goal', { goal: ref('Goal') }), 401: err[401], 404: err[404] } },
    put: {
      tags: ['Goals'],
      summary: 'Ubah goal (parsial)',
      description: 'Kirim hanya field yang berubah, minimal satu.',
      ...secured,
      requestBody: { required: true, ...json(ref('GoalInput'), requestExamples.updateGoal) },
      responses: {
        200: ok('Goal', { goal: ref('Goal') }),
        400: err[400],
        401: err[401],
        404: err[404],
        409: errorResponse('Goal sudah dibatalkan', ['GOAL_CANCELLED']),
      },
    },
    delete: {
      tags: ['Goals'],
      summary: 'Batalkan goal (soft delete, status CANCELLED)',
      ...secured,
      responses: { 204: noContent, 401: err[401], 404: err[404] },
    },
  },
  '/goals/{id}/saving-calculation': {
    parameters: [idParam('goal')],
    get: {
      tags: ['Goals'],
      summary: 'Hitung ulang target tabungan harian (FR-07)',
      ...secured,
      responses: {
        200: ok('Hasil kalkulasi', { savingCalculation: ref('SavingCalculation') }),
        401: err[401],
        404: err[404],
        409: errorResponse('Goal sudah dibatalkan', ['GOAL_CANCELLED']),
        503: errorResponse('Belum ada data kurs untuk mata uang goal', ['RATES_UNAVAILABLE']),
      },
    },
  },
  '/goals/{id}/dashboard': {
    parameters: [idParam('goal')],
    get: {
      tags: ['Goals'],
      summary: 'Semua data dashboard dalam satu request (FR-08)',
      ...secured,
      responses: { 200: ok('Dashboard', { dashboard: ref('Dashboard') }), 401: err[401], 404: err[404] },
    },
  },
  '/goals/{id}/burn-down-chart': {
    parameters: [idParam('goal')],
    get: {
      tags: ['Goals'],
      summary: 'Seri waktu burn-down chart: ideal / actual / projected (FR-09)',
      ...secured,
      parameters: [query('range', { type: 'string', enum: ['30d', '90d', 'all'], default: '90d' }, 'Rentang histori `actual`; proyeksi selalu sampai targetDate')],
      responses: {
        200: ok('Data chart', { burnDownChart: ref('BurnDownChart') }),
        400: err[400],
        401: err[401],
        404: err[404],
        409: errorResponse('Goal sudah dibatalkan', ['GOAL_CANCELLED']),
        503: errorResponse('Belum ada data kurs untuk mata uang goal', ['RATES_UNAVAILABLE']),
      },
    },
  },

  '/categories': {
    get: {
      tags: ['Transaksi'],
      summary: 'Kategori standar',
      ...secured,
      responses: { 200: ok('Kategori', { categories: { type: 'array', items: ref('Category') } }), 401: err[401] },
    },
  },
  '/transactions': {
    post: {
      tags: ['Transaksi'],
      summary: 'Catat transaksi manual',
      ...secured,
      requestBody: { required: true, ...json({ ...ref('TransactionInput'), required: ['date', 'amount', 'type'] }, requestExamples.createTransaction) },
      responses: {
        201: ok('Transaksi dibuat', { transaction: ref('Transaction') }),
        400: errorResponse('Data tidak valid atau kategori tidak dikenal', ['VALIDATION_ERROR', 'UNKNOWN_CATEGORY']),
        401: err[401],
      },
    },
    get: {
      tags: ['Transaksi'],
      summary: 'Daftar transaksi (terbaru dulu)',
      ...secured,
      parameters: [
        query('from', { type: 'string', format: 'date' }, 'Inklusif'),
        query('to', { type: 'string', format: 'date' }, 'Inklusif'),
        query('type', { type: 'string', enum: ['INCOME', 'EXPENSE'] }),
        query('categoryId', uuid),
        ...pageParams,
      ],
      responses: { 200: paged('Daftar transaksi', { transactions: { type: 'array', items: ref('Transaction') } }), 400: err[400], 401: err[401] },
    },
  },
  '/transactions/upload-csv': {
    post: {
      tags: ['Transaksi'],
      summary: 'Upload mutasi rekening CSV (FR-04)',
      description:
        'Satu file `.csv` (maks. 2 MB) di field `file`. Format kolom, tanggal, nominal, dan aturan duplikat: lihat docs/API.md. Rate limit 20 upload per user per 15 menit.',
      ...secured,
      requestBody: {
        required: true,
        content: { 'multipart/form-data': { schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } } },
      },
      responses: {
        201: { description: 'File diproses', ...json({ type: 'object', properties: { data: ref('CsvUploadResult') } }) },
        400: errorResponse('File tidak ada/bukan CSV/kosong/header tidak dikenali', ['FILE_REQUIRED', 'INVALID_FILE_TYPE', 'INVALID_UPLOAD', 'EMPTY_CSV', 'INVALID_CSV_HEADER']),
        401: err[401],
        413: errorResponse('File lebih dari 2 MB', ['FILE_TOO_LARGE']),
        422: errorResponse('Tidak ada transaksi baru (semua baris rusak/duplikat)', ['CSV_NO_NEW_TRANSACTIONS']),
        429: err[429],
      },
    },
  },
  '/transactions/{id}': {
    parameters: [idParam('transaksi')],
    get: { tags: ['Transaksi'], summary: 'Detail transaksi', ...secured, responses: { 200: ok('Transaksi', { transaction: ref('Transaction') }), 401: err[401], 404: err[404] } },
    put: {
      tags: ['Transaksi'],
      summary: 'Ubah transaksi (parsial)',
      description: 'Transaksi dari CSV hanya boleh diubah `categoryId`/`description`.',
      ...secured,
      requestBody: { required: true, ...json(ref('TransactionInput'), requestExamples.updateTransaction) },
      responses: {
        200: ok('Transaksi', { transaction: ref('Transaction') }),
        400: err[400],
        401: err[401],
        404: err[404],
        409: errorResponse('Field transaksi CSV yang terkunci (`details.lockedFields`)', ['CSV_TRANSACTION_LOCKED']),
      },
    },
    delete: { tags: ['Transaksi'], summary: 'Hapus transaksi', ...secured, responses: { 204: noContent, 401: err[401], 404: err[404] } },
  },
  '/csv-uploads': {
    get: {
      tags: ['Transaksi'],
      summary: 'Riwayat upload CSV',
      ...secured,
      parameters: pageParams,
      responses: { 200: paged('Riwayat upload', { uploads: { type: 'array', items: ref('CsvUpload') } }), 401: err[401] },
    },
  },
  '/csv-uploads/{id}': {
    parameters: [idParam('upload')],
    delete: {
      tags: ['Transaksi'],
      summary: 'Hapus upload beserta seluruh transaksi CSV-nya',
      ...secured,
      responses: { 204: noContent, 401: err[401], 404: err[404] },
    },
  },

  '/alerts': {
    get: {
      tags: ['Alert'],
      summary: 'Daftar alert (terbaru dulu)',
      ...secured,
      parameters: [query('isRead', { type: 'string', enum: ['true', 'false'] }), query('goalId', uuid), ...pageParams],
      responses: { 200: paged('Daftar alert', { alerts: { type: 'array', items: ref('Alert') } }), 400: err[400], 401: err[401] },
    },
  },
  '/alerts/{id}/read': {
    parameters: [idParam('alert')],
    patch: { tags: ['Alert'], summary: 'Tandai sudah dibaca', ...secured, responses: { 200: ok('Alert', { alert: ref('Alert') }), 401: err[401], 404: err[404] } },
  },
  '/alerts/{id}/recommendations': {
    parameters: [idParam('alert')],
    get: {
      tags: ['Alert'],
      summary: 'Rekomendasi pemangkasan sebuah alert',
      ...secured,
      responses: { 200: ok('Rekomendasi', { recommendations: { type: 'array', items: ref('Recommendation') } }), 401: err[401], 404: err[404] },
    },
  },

  '/exchange-rates/latest': {
    get: {
      tags: ['Kurs'],
      summary: 'Kurs terbaru per mata uang',
      responses: {
        200: { description: 'Kurs terbaru (array langsung di `data`)', ...json({ type: 'object', properties: { data: { type: 'array', items: ref('ExchangeRate') } } }) },
      },
    },
  },
  '/exchange-rates/history': {
    get: {
      tags: ['Kurs'],
      summary: 'Riwayat kurs satu mata uang (sparkline)',
      description: 'N hari kalender terakhir (WIB). Kurs tidak terbit di akhir pekan/libur, jadi jumlah titik bisa lebih sedikit dari `days`.',
      parameters: [
        { name: 'target', in: 'query', required: true, schema: { type: 'string', enum: SUPPORTED_CURRENCIES } },
        query('days', { type: 'integer', minimum: 2, maximum: 730, default: 30 }),
      ],
      responses: {
        200: ok('Riwayat kurs', {
          baseCurrency: { type: 'string', example: 'IDR' },
          currency: { type: 'string', enum: SUPPORTED_CURRENCIES },
          days: { type: 'integer', example: 30 },
          points: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                date: date('2026-12-01'),
                rate: { type: 'string', description: 'Mata uang tujuan per 1 IDR', example: '0.00008' },
                idrPerUnit: { type: 'number', description: 'Rupiah per 1 unit mata uang tujuan', example: 12500 },
              },
            },
          },
          changePercent: nullable({ type: 'number', description: 'Perubahan idrPerUnit titik pertama → terakhir; positif = rupiah melemah', example: 1.25 }),
        }),
        400: errorResponse('`target` kosong/tidak dipantau, atau `days` di luar 2–730', ['VALIDATION_ERROR', 'UNKNOWN_CURRENCY']),
      },
    },
  },
  '/exchange-rates/forecast': {
    get: {
      tags: ['Kurs'],
      summary: 'Prediksi kurs IDR → target (FR-06)',
      ...secured,
      parameters: [
        { name: 'target', in: 'query', required: true, schema: { type: 'string', enum: SUPPORTED_CURRENCIES } },
        query('horizon', { type: 'integer', minimum: 1, maximum: 30, default: 7 }),
        query('model', { type: 'string', enum: ['linear_regression', 'moving_average'], default: 'linear_regression' }),
        query('window', { type: 'integer', minimum: 2, maximum: 60, default: 7 }),
      ],
      responses: {
        200: { description: 'Prediksi', ...json({ type: 'object', properties: { data: ref('Forecast') } }) },
        400: errorResponse('Query tidak valid atau mata uang tidak dipantau', ['VALIDATION_ERROR', 'UNKNOWN_CURRENCY']),
        401: err[401],
        422: errorResponse('ml-service menolak data (mis. histori terlalu pendek)', ['FORECAST_SERVICE_ERROR']),
        503: errorResponse('ml-service tidak bisa dihubungi', ['FORECAST_SERVICE_UNAVAILABLE']),
      },
    },
  },

  '/internal/cron/fetch-exchange-rate': {
    post: {
      tags: ['Internal'],
      summary: 'Jalankan pipeline harian (tarik kurs → hitung ulang → alert)',
      description: 'Bukan untuk frontend. Dipanggil scheduler/operator dengan header secret.',
      security: [{ cronSecret: [] }],
      responses: {
        200: { description: 'Ringkasan pipeline', ...json({ type: 'object' }) },
        401: err[401],
        503: errorResponse('INTERNAL_CRON_SECRET belum diset di production', ['CRON_SECRET_NOT_CONFIGURED']),
      },
    },
  },
  '/internal/cron/backfill-exchange-rate': {
    post: {
      tags: ['Internal'],
      summary: 'Isi histori kurs (idempotent)',
      description: 'Body opsional, default 2 tahun terakhir.',
      security: [{ cronSecret: [] }],
      requestBody: {
        required: false,
        ...json({ type: 'object', properties: { from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' } } }, requestExamples.backfill),
      },
      responses: {
        200: { description: 'Ringkasan backfill', ...json({ type: 'object' }) },
        400: err[400],
        401: err[401],
        503: errorResponse('INTERNAL_CRON_SECRET belum diset di production', ['CRON_SECRET_NOT_CONFIGURED']),
      },
    },
  },
};

export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'MONI Backend API',
    version: '1.0.0',
    description: [
      'API sinking fund MONI. Response sukses dibungkus `{ data }`, error selalu `{ error: { code, message, details? } }`.',
      'Nominal uang berupa **string** (mis. `"25000.50"`), tanggal `YYYY-MM-DD`.',
      '',
      '**Mencoba endpoint 🔒:** panggil `POST /auth/login`, salin `accessToken`, klik tombol **Authorize**, tempel token-nya.',
      '',
      'Semua POST/PUT/PATCH/DELETE dibatasi 300 per user per 15 menit. Uraian aturan bisnis lengkap: `docs/API.md` di repo.',
    ].join('\n'),
  },
  servers: [{ url: '/api/v1', description: 'Server ini' }],
  tags: [
    { name: 'Health' },
    { name: 'Auth', description: 'FR-01' },
    { name: 'Goals', description: 'FR-02, FR-07, FR-08' },
    { name: 'Transaksi', description: 'FR-03, FR-04, FR-12' },
    { name: 'Alert', description: 'FR-10, FR-11' },
    { name: 'Kurs', description: 'FR-05, FR-06' },
    { name: 'Internal', description: 'Bukan untuk frontend' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'accessToken dari /auth/login atau /auth/refresh' },
      cronSecret: { type: 'apiKey', in: 'header', name: 'x-internal-cron-secret' },
    },
    schemas,
  },
  paths,
};
