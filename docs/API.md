# MONI Backend API

Base URL: `/api/v1` — lokal `http://localhost:3000/api/v1`, staging lihat `docs/DEPLOYMENT.md`.

**Swagger UI (bisa dicoba langsung dari browser):** `/api/docs`, mis. https://backend-staging-27ff6ecf.up.railway.app/api/docs/. Spesifikasi OpenAPI mentah di `/api/docs/openapi.json` (bisa di-import ke Postman/Insomnia atau generator client). Untuk endpoint 🔒: login lewat `POST /auth/login`, salin `accessToken`, klik **Authorize**. Dokumen ini tetap jadi rujukan aturan bisnis yang lengkap.

## Konvensi

- Request dan response memakai JSON. Response sukses dibungkus `{ "data": ... }`.
- Response error selalu berbentuk:

  ```json
  { "error": { "code": "VALIDATION_ERROR", "message": "Data yang dikirim tidak valid", "details": [{ "field": "targetDate", "message": "..." }] } }
  ```

  `details` hanya ada untuk error validasi.
- Endpoint yang ditandai 🔒 butuh header `Authorization: Bearer <accessToken>` (didapat dari login/refresh). Tanpa token atau token kedaluwarsa → `401 UNAUTHORIZED`.
- Resource milik user lain dibalas `404 NOT_FOUND` (bukan 403), supaya id milik orang lain tidak bisa ditebak.
- Nominal uang dikirim dan dikembalikan sebagai **string** (mis. `"25000.50"`) agar presisi tidak hilang. Tanggal tanpa jam memakai format `YYYY-MM-DD`.

| Kode error umum | Status |
|---|---|
| `VALIDATION_ERROR` | 400 |
| `BAD_REQUEST` | 400 (mis. JSON rusak) |
| `UNAUTHORIZED` | 401 |
| `NOT_FOUND` | 404 |
| `TOO_MANY_REQUESTS` | 429: semua `POST`/`PUT`/`PATCH`/`DELETE` dibatasi 300 per user per 15 menit (per IP kalau belum login); register/login 10 per IP dan upload CSV 20 per user punya batas sendiri. Header `RateLimit`/`RateLimit-Policy` menunjukkan sisa kuota |
| `INTERNAL_ERROR` | 500 |

---

## Health

| Method | Path | Keterangan |
|---|---|---|
| GET | `/health` | Liveness: server hidup |
| GET | `/health/ready` | Readiness: database bisa dihubungi (`503` kalau tidak) + kesegaran kurs. Dipakai healthcheck deploy |

```json
{
  "status": "ready",
  "database": "up",
  "exchangeRates": { "status": "fresh", "lastFetchedAt": "2026-12-01T16:59:03.120Z", "ageHours": 7.2, "staleAfterHours": 48 }
}
```

`exchangeRates.status`: `fresh`, `stale` (penarikan kurs terakhir lebih dari `staleAfterHours` lalu), atau `missing` (belum ada kurs). Selain `fresh`, `status` menjadi `degraded` tetapi HTTP tetap `200`.

Setiap response membawa header **`X-Request-Id`**. Kirim header yang sama di request untuk meneruskan id dari client (8–64 karakter huruf/angka/`-`/`_`). Sertakan id ini saat melaporkan error supaya log-nya mudah dicari.

---

## Auth (FR-01)

Access token dikirim di body (simpan di memori frontend). Refresh token disimpan di cookie `httpOnly` `refreshToken` dengan path `/api/v1/auth`, jadi frontend harus memanggil endpoint auth dengan `credentials: 'include'`.

### `POST /auth/register`

Body: `{ "name": "Budi", "email": "budi@contoh.com", "password": "rahasia123" }` — password minimal 8 karakter, wajib berisi huruf dan angka. Email dinormalkan ke huruf kecil.

- `201` → `{ "data": { "user": { "id", "name", "email", "createdAt" } } }`
- `409 EMAIL_TAKEN` · `429 TOO_MANY_REQUESTS` (rate limit per IP)

### `POST /auth/login`

Body: `{ "email", "password" }`

- `200` → `{ "data": { "user", "accessToken", "tokenType": "Bearer", "expiresIn": 900 } }` + cookie `refreshToken`
- `401 INVALID_CREDENTIALS` · `429 TOO_MANY_REQUESTS`

### `POST /auth/refresh`

Tanpa body, memakai cookie `refreshToken`. Refresh token dirotasi setiap kali dipanggil.

- `200` → bentuk sama dengan login · `401 UNAUTHORIZED`

### `POST /auth/logout`

Menghapus cookie refresh token → `204`.

### 🔒 `GET /auth/me`

- `200` → `{ "data": { "user" } }`

### 🔒 `DELETE /auth/me`

Menghapus akun sendiri **beserta seluruh datanya** (goal, transaksi, upload CSV, alert). Tidak bisa dibatalkan, jadi wajib konfirmasi password.

```json
{ "password": "rahasia123" }
```

- `204` → akun terhapus, cookie refresh token ikut dihapus; email bisa didaftarkan ulang
- `400 VALIDATION_ERROR` (password kosong) · `401 INVALID_CREDENTIALS` (password salah) · `401 UNAUTHORIZED` (tanpa token)

---

## Goals / Target Keberangkatan (FR-02) 🔒

Satu user boleh punya banyak goal. Objek goal:

```json
{
  "id": "6f0c...",
  "destinationCountry": "Australia",
  "targetCurrency": "AUD",
  "targetDate": "2027-07-01",
  "targetAmount": "25000.50",
  "status": "ACTIVE",
  "createdAt": "2026-10-04T08:00:00.000Z",
  "updatedAt": "2026-10-04T08:00:00.000Z"
}
```

| Field | Aturan |
|---|---|
| `destinationCountry` | Opsional, maks. 100 karakter, boleh `null` |
| `targetCurrency` | Wajib. Salah satu dari `USD`, `AUD`, `EUR`, `GBP`, `JPY`, `SGD` (tidak peka huruf besar/kecil) |
| `targetDate` | Wajib. `YYYY-MM-DD`, harus setelah hari ini (WIB) |
| `targetAmount` | Wajib. Nominal dalam mata uang tujuan, > 0, maks. 2 angka desimal, maks. 12 digit sebelum koma. String (disarankan) atau number |
| `status` | `ACTIVE` · `ACHIEVED` · `CANCELLED`. Tidak bisa diisi lewat body |

### `POST /goals`

Body: `{ destinationCountry?, targetCurrency, targetDate, targetAmount }`

- `201` → `{ "data": { "goal" } }` · `400 VALIDATION_ERROR`

### `GET /goals?status=ACTIVE`

Tanpa `status`, goal yang sudah dibatalkan **tidak** ditampilkan. Pakai `?status=CANCELLED` untuk melihatnya. Diurutkan dari `targetDate` terdekat.

- `200` → `{ "data": { "goals": [ ... ] } }` · `400` kalau `status` tidak dikenal

### `GET /goals/:id`

- `200` → `{ "data": { "goal" } }` · `404 NOT_FOUND`

### `PUT /goals/:id`

Update parsial: kirim hanya field yang berubah (minimal satu), dengan aturan validasi yang sama seperti `POST`.

- `200` → `{ "data": { "goal" } }` · `400` · `404` · `409 GOAL_CANCELLED` (goal yang sudah dibatalkan tidak bisa diubah)

### `DELETE /goals/:id`

Soft-delete: status menjadi `CANCELLED`, data tetap tersimpan karena riwayat kalkulasi & alert bergantung padanya. Idempotent.

- `204` · `404`

---

## Kategori (FR-12) 🔒

### `GET /categories`

Kategori standar global (sama untuk semua user), diisi otomatis oleh seed saat deploy (`prisma/seed.js`). Diurutkan `ESSENTIAL` dulu, lalu nama. Hanya kategori `NON_ESSENTIAL` yang nantinya direkomendasikan untuk dipangkas (FR-11).

- `200` → `{ "data": { "categories": [{ "id": "…", "name": "Hiburan", "type": "NON_ESSENTIAL" }] } }`

| Esensial | Non-esensial |
|---|---|
| Makanan Pokok, Transportasi, Sewa/Kos, Tagihan Utilitas, Pendidikan, Kesehatan | Hiburan, Makan di Luar, Langganan Digital, Belanja Pakaian, Kopi/Snack, Gadget |

---

## Transaksi (FR-03) 🔒

Objek transaksi:

```json
{
  "id": "b1a2...",
  "date": "2026-02-10",
  "amount": "35000.75",
  "type": "EXPENSE",
  "categoryId": "c3d4...",
  "category": { "id": "c3d4...", "name": "Kopi/Snack", "type": "NON_ESSENTIAL" },
  "description": "Kopi susu",
  "source": "MANUAL",
  "csvUploadId": null,
  "createdAt": "2026-02-10T08:00:00.000Z"
}
```

| Field | Aturan |
|---|---|
| `date` | Wajib. `YYYY-MM-DD`, tidak boleh di masa depan (WIB) |
| `amount` | Wajib. Nominal dalam **IDR**, > 0, maks. 2 angka desimal. String (disarankan) atau number |
| `type` | Wajib. `INCOME` atau `EXPENSE` (tidak peka huruf besar/kecil) |
| `categoryId` | Opsional, UUID dari `GET /categories`, boleh `null`. Kategori yang tidak ada → `400 UNKNOWN_CATEGORY` |
| `description` | Opsional, maks. 255 karakter, boleh `null` |
| `source` | `MANUAL` (dari endpoint ini) atau `CSV` (FR-04). Tidak bisa diisi lewat body |

### `POST /transactions`

Body: `{ date, amount, type, categoryId?, description? }`

- `201` → `{ "data": { "transaction" } }` · `400 VALIDATION_ERROR` · `400 UNKNOWN_CATEGORY`

### `GET /transactions?from=&to=&type=&categoryId=&page=&perPage=`

Semua filter opsional. `from`/`to` inklusif (`YYYY-MM-DD`), `page` mulai 1, `perPage` default 20 (maks. 100). Diurutkan dari tanggal terbaru.

- `200` → `{ "data": { "transactions": [ ... ] }, "meta": { "page": 1, "perPage": 20, "total": 42 } }` · `400` kalau query tidak valid (mis. `from` > `to`)

### `GET /transactions/:id`

- `200` → `{ "data": { "transaction" } }` · `404 NOT_FOUND`

### `PUT /transactions/:id`

Update parsial (minimal satu field), aturan validasi sama seperti `POST`. Transaksi dari mutasi CSV hanya boleh diubah `categoryId`/`description`.

- `200` → `{ "data": { "transaction" } }` · `400` · `404` · `409 CSV_TRANSACTION_LOCKED` (`details.lockedFields` berisi field yang ditolak)

### `DELETE /transactions/:id`

Hard delete.

- `204` · `404`

---

## Upload Mutasi Rekening CSV (FR-04) 🔒

### `POST /transactions/upload-csv`

`multipart/form-data` dengan **satu file di field `file`** (`.csv`, maks. 2 MB). File mentah tidak disimpan, hanya baris transaksi hasil parsing (`source: "CSV"`). Hasilnya langsung muncul di `GET /transactions` dan ikut dihitung di `GET /goals/:id/saving-calculation`.

```js
const form = new FormData();
form.append('file', fileInput.files[0]);
await fetch(`${API_URL}/transactions/upload-csv`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
// Jangan set Content-Type manual: browser yang menambahkan boundary multipart.
```

**Format yang dikenali:**

| Hal | Dukungan |
|---|---|
| Pemisah kolom | `,` `;` tab `\|` (dideteksi otomatis), boleh ada BOM |
| Header (tidak peka huruf besar/kecil, spasi, tanda baca, akhiran `Rp`/`IDR`) | Tanggal: `Tanggal`, `Tgl`, `Date`, `Tanggal Transaksi`, … · Deskripsi: `Keterangan`, `Deskripsi`, `Uraian`, `Description`, … · Nominal: kolom **`Debit` + `Kredit`** terpisah, **atau** satu kolom `Jumlah`/`Nominal`/`Amount` (+ opsional kolom jenis `DB/CR`, `Tipe`) |
| Tanggal | `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`, `DD.MM.YYYY`. Tidak boleh di masa depan (WIB) |
| Nominal | `1.500.000`, `1,500,000`, `1.500.000,50`, `1,500,000.50`, `Rp 25.000`, maks. 2 desimal |
| Jenis transaksi | Kolom debit → `EXPENSE`, kredit → `INCOME`. Untuk satu kolom nominal: kolom jenis (`CR`/`DB`, `kredit`/`debit`), akhiran `CR`/`DB` pada nominal, atau tanda (`-25000` / `(25.000)` = pengeluaran) |

**Auto-kategorisasi:** pengeluaran dikategorikan otomatis dari kata kunci di deskripsi (mis. `GOJEK` → Transportasi, `NETFLIX` → Langganan Digital, `INDOMARET` → Makanan Pokok). Yang tidak cocok dibiarkan `categoryId: null` untuk dikategorikan manual lewat `PUT /transactions/:id`. Pemasukan tidak dikategorikan.

**Baris rusak tidak menggagalkan file:** dilewati dan dilaporkan di `errors` (nomor baris di file, header = baris 1, maks. 100 entri).

**Duplikat:** transaksi yang sama persis (tanggal, nominal, jenis, deskripsi) dengan hasil upload sebelumnya dilewati, jadi mengunggah ulang file atau mutasi yang rentangnya tumpang tindih tidak menggandakan saldo. Transaksi kembar di dalam satu file tetap tersimpan semua.

```json
{
  "data": {
    "uploadId": "9f8e...",
    "fileName": "mutasi-februari.csv",
    "status": "COMPLETED",
    "inserted": 42,
    "categorized": 30,
    "uncategorized": 12,
    "skipped": 2,
    "errors": [
      { "row": 7, "reason": "Tanggal \"31/02/2026\" tidak dikenali (pakai YYYY-MM-DD atau DD/MM/YYYY)" },
      { "row": 15, "reason": "Duplikat: transaksi yang sama sudah tersimpan dari upload sebelumnya" }
    ]
  }
}
```

- `201` · `401`
- `400 FILE_REQUIRED` (tidak ada file di field `file`) · `400 INVALID_FILE_TYPE` (bukan `.csv`) · `400 INVALID_UPLOAD` (lebih dari satu file)
- `400 EMPTY_CSV` (file kosong / hanya header) · `400 INVALID_CSV_HEADER` (tidak ada kolom tanggal atau nominal; `details.headers` berisi header yang ditemukan)
- `413 FILE_TOO_LARGE` · `422 CSV_NO_NEW_TRANSACTIONS` (semua baris rusak/duplikat; `details.errors` berisi alasannya) · `429 TOO_MANY_REQUESTS` (maks. 20 upload per user per 15 menit)

### `GET /csv-uploads?page=&perPage=`

Riwayat upload milik user, terbaru dulu.

- `200` → `{ "data": { "uploads": [{ "id", "fileName", "status", "uploadedAt", "transactionCount" }] }, "meta": { "page", "perPage", "total" } }`

### `DELETE /csv-uploads/:id`

Menghapus upload **beserta seluruh transaksi CSV-nya**. Transaksi manual tidak tersentuh.

- `204` · `404`

---

## Kurs (FR-05)

| Method | Path | Keterangan |
|---|---|---|
| GET | `/exchange-rates/latest` | Kurs terbaru per pasangan mata uang dari tabel `exchange_rates` (diisi cron) |
| GET | `/exchange-rates/history?target=JPY&days=30` | Riwayat kurs satu mata uang untuk sparkline (publik). `days` 2–730, default 30 (hari kalender, WIB). Response `{ baseCurrency, currency, days, points: [{ date, rate, idrPerUnit }], changePercent }`. `idrPerUnit` = rupiah per 1 unit (number). `changePercent` dari titik pertama ke terakhir; positif = rupiah melemah, `null` kalau titik < 2. Kurs tidak terbit di akhir pekan/libur, jadi titik bisa lebih sedikit dari `days`. `400 UNKNOWN_CURRENCY` / `VALIDATION_ERROR` |
| POST | `/internal/cron/fetch-exchange-rate` | Trigger manual penarikan kurs. Bukan untuk frontend — butuh header `x-internal-cron-secret` kalau `INTERNAL_CRON_SECRET` diset (salah → `401 UNAUTHORIZED`). Di production tanpa secret, endpoint ditutup: `503 CRON_SECRET_NOT_CONFIGURED` |
| POST | `/internal/cron/backfill-exchange-rate` | Isi histori kurs (data forecast FR-06). Body opsional `{ "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" }`, default 2 tahun terakhir. Idempotent. Header secret sama seperti di atas |

---

## Prediksi Kurs (FR-06) 🔒

### `GET /exchange-rates/forecast?target=AUD&horizon=7&model=linear_regression&window=7`

Prediksi tren kurs `IDR → target` untuk beberapa hari ke depan. Backend mengambil histori dari tabel `exchange_rates` (maks. `FORECAST_HISTORY_DAYS` hari terakhir, default 180) lalu meneruskannya ke `ml-service`. Pakai `targetCurrency` milik goal sebagai `target`.

| Query | Wajib | Default | Keterangan |
|---|---|---|---|
| `target` | ya | — | Kode mata uang yang dipantau sistem (`USD`, `AUD`, `EUR`, `GBP`, `JPY`, `SGD`), tidak peka huruf besar/kecil |
| `horizon` | tidak | `7` | Jumlah hari prediksi, 1–30 |
| `model` | tidak | `linear_regression` | `linear_regression` atau `moving_average` |
| `window` | tidak | `7` | Lookback window, 2–60. Histori harus lebih panjang dari `window` |

```json
{
  "data": {
    "model": "linear_regression",
    "window": 7,
    "horizon": 7,
    "predictions": [{ "date": "2026-11-29", "predicted_rate": 0.0000921 }],
    "evaluation": { "mape": 0.41, "rmse": 0.0000004, "test_size": 14 }
  }
}
```

`evaluation` adalah hasil backtest internal; `mape`/`rmse` bernilai `null` kalau histori terlalu pendek untuk backtest. `predicted_rate` berupa angka (bukan string) karena ini hasil estimasi, bukan nominal uang.

- `200` · `400 VALIDATION_ERROR` (query tidak valid) · `400 UNKNOWN_CURRENCY` (mata uang tidak dipantau) · `401`
- `422 FORECAST_SERVICE_ERROR` — ml-service menolak data (mis. histori lebih pendek dari `window`)
- `503 FORECAST_SERVICE_UNAVAILABLE` — ml-service tidak bisa dihubungi; endpoint lain tetap jalan normal

---

## Target Tabungan Harian (FR-07) 🔒

### `GET /goals/:id/saving-calculation`

Menghitung ulang target tabungan harian goal **saat itu juga**, lalu menyimpannya ke tabel `saving_calculations` (satu baris per goal per hari, di-upsert). Kalkulasi yang sama juga dijalankan otomatis untuk semua goal `ACTIVE` setiap selesai cron penarikan kurs (`POST /internal/cron/fetch-exchange-rate` → field `recalculation` di response-nya).

```json
{
  "data": {
    "savingCalculation": {
      "id": "…",
      "goalId": "…",
      "date": "2026-12-01",
      "status": "AT_RISK",
      "reasons": ["RATE_WEAKENING"],
      "goalAchieved": false,
      "currency": "SGD",
      "dailyTarget": "1065822.79",
      "daysRemaining": 100,
      "requiredAmountIdr": "126582278.49",
      "collectedIdr": "20000000.00",
      "remainingIdr": "106582278.49",
      "savingCapacityPerDay": "6666666.66",
      "rate": {
        "latest": "0.00008",
        "latestDate": "2026-12-01",
        "predicted": "0.000079",
        "changePercent": 1.2658,
        "latestIdrPerUnit": "12500.00",
        "predictedIdrPerUnit": "12658.23"
      },
      "forecast": { "model": "linear_regression", "mape": 0.5, "fallback": false, "horizonDays": 7, "staleRateDays": 0 }
    }
  }
}
```

**Cara hitung** (semua nominal IDR, aritmatika Decimal, dibulatkan **ke atas** 2 desimal; logika di `backend/src/domain/sinkingFund.js`):

| Besaran | Rumus |
|---|---|
| `rate.predicted` | Kurs **terburuk** (rupiah paling lemah) antara kurs aktual terbaru dan prediksi 7 hari ml-service. Prediksi rupiah menguat tidak dipakai untuk menurunkan target |
| `requiredAmountIdr` | `targetAmount ÷ rate.predicted` (kurs disimpan sebagai "mata uang tujuan per 1 IDR") |
| `collectedIdr` | Σ INCOME − Σ EXPENSE seluruh transaksi user, minimal 0 |
| `daysRemaining` | `targetDate − hari ini (WIB)` |
| `dailyTarget` | `remainingIdr ÷ daysRemaining`; seluruh sisa kalau tenggat hari ini/terlewat; `0` kalau tercapai |
| `savingCapacityPerDay` | (income − expense) 90 hari terakhir ÷ jumlah hari sejak transaksi pertama di jendela itu. `null` kalau belum ada pemasukan |

**Status** (yang paling parah menang; semua alasan tetap ada di `reasons`):

| Status | Alasan (`reasons`) |
|---|---|
| `DEFICIT` | `DEADLINE_PASSED` (tenggat lewat, dana kurang) · `EXCEEDS_SAVING_CAPACITY` (`dailyTarget` > `savingCapacityPerDay`) |
| `AT_RISK` | `RATE_WEAKENING` (rupiah diprediksi melemah > 1%) · `DAILY_TARGET_JUMP` (`dailyTarget` > 120% rata-rata 30 kalkulasi sebelumnya) |
| `ON_TRACK` | Selain itu. `GOAL_ACHIEVED` → goal otomatis berstatus `ACHIEVED` |

Kalau ml-service tidak bisa dihubungi, kalkulasi tetap jalan memakai kurs terakhir sebagai prediksi datar (`forecast.fallback: true`), dan ml-service tidak dicoba lagi selama 60 detik supaya request tidak ikut melambat. Prediksi di-cache per mata uang per tanggal kurs terbaru.

- `200` · `401` · `404` · `409 GOAL_CANCELLED` · `503 RATES_UNAVAILABLE` (belum ada data kurs untuk mata uang goal)

---

## Dashboard Sinking Fund (FR-08) 🔒

### `GET /goals/:id/dashboard`

Semua data halaman dashboard dalam **satu request**. Target harian dihitung ulang saat itu juga (sama seperti `saving-calculation`), jadi transaksi yang baru dicatat langsung tercermin.

```json
{
  "data": {
    "dashboard": {
      "goal": { "id": "…", "destinationCountry": "Australia", "targetCurrency": "AUD", "targetDate": "2027-12-31", "targetAmount": "15000", "status": "ACTIVE", "createdAt": "…", "updatedAt": "…" },
      "status": "AT_RISK",
      "reasons": ["RATE_WEAKENING"],
      "progress": { "collectedIdr": "40000000.00", "targetIdr": "160000000.00", "remainingIdr": "120000000.00", "percentage": 25 },
      "dailyTarget": "303797.47",
      "daysRemaining": 395,
      "savingCapacityPerDay": "200000.00",
      "latestRate": { "currency": "AUD", "date": "2026-11-30", "rate": "0.000095", "idrPerUnit": "10526.32", "staleDays": 1 },
      "ratePrediction": { "rate": "0.000094", "idrPerUnit": "10638.30", "changePercent": 1.0638, "horizonDays": 7, "model": "linear_regression", "mape": 0.8, "fallback": false },
      "recentTransactions": [{ "id": "…", "date": "2026-11-30", "amount": "25000", "type": "EXPENSE", "category": { "name": "Transportasi" }, "description": "GOJEK", "source": "CSV" }],
      "activeAlerts": [{ "id": "…", "type": "RATE_WEAKENING", "message": "…", "date": "…", "isRead": false, "recommendations": [{ "categoryId": "…", "categoryName": "Hiburan", "cutAmount": "150000" }] }],
      "warnings": []
    }
  }
}
```

| Field | Keterangan |
|---|---|
| `progress.percentage` | `collectedIdr ÷ targetIdr × 100`, 2 desimal, dibatasi 0–100. Untuk progress bar |
| `status`, `reasons`, `dailyTarget`, `daysRemaining`, `savingCapacityPerDay` | Sama dengan `saving-calculation` (lihat tabel status di atas) |
| `latestRate.idrPerUnit` | Kurs dalam bentuk mudah dibaca: rupiah per 1 unit mata uang tujuan. `staleDays` = umur kurs terbaru dalam hari |
| `ratePrediction` | Kurs yang dipakai untuk kalkulasi (terburuk antara kurs aktual dan prediksi 7 hari). `fallback: true` = ml-service tidak tersedia, prediksi = kurs terakhir |
| `recentTransactions` | 5 transaksi terbaru milik user (bentuk sama dengan `GET /transactions`) |
| `activeAlerts` | Maks. 10 alert goal ini yang belum dibaca, terbaru dulu, beserta rekomendasi pemangkasan (FR-10/FR-11) |
| `warnings` | Kenapa bagian kalkulasi kosong. Dashboard tetap `200`, tapi `status`, `progress`, `dailyTarget`, `latestRate`, `ratePrediction` bernilai `null`: `GOAL_CANCELLED` (goal dibatalkan) atau `RATES_UNAVAILABLE` (belum ada data kurs) |

- `200` · `401` · `404` (goal tidak ada / milik user lain)

Performa: dengan 5.000 transaksi, p50 17 ms dan p95 46 ms di lokal (`npm run bench:dashboard`).

### `GET /goals/:id/burn-down-chart?range=30d|90d|all`

Data seri waktu untuk Burn-Down Forecasting Chart (FR-09). Bentuknya siap dipakai langsung oleh Recharts/Chart.js. `range` membatasi histori garis `actual` (default `90d`); proyeksi selalu sampai `targetDate`.

Semua nilai garis adalah **sisa kebutuhan dana dalam IDR**, berupa rupiah bulat (number).

```json
{
  "data": {
    "burnDownChart": {
      "series": [
        { "date": "2026-11-17", "ideal": 5000000, "actual": 5000000, "projected": null },
        { "date": "2026-12-02", "ideal": 4347826, "actual": 8500000, "projected": 8500000 },
        { "date": "2026-12-12", "ideal": 3913043, "actual": null, "projected": 6000000 }
      ],
      "meta": {
        "unit": "IDR", "currency": "USD", "targetAmount": "1000.00", "targetDate": "2027-03-12",
        "startDate": "2026-11-17", "today": "2026-12-02", "range": "90d",
        "status": "ON_TRACK", "savingCapacityPerDay": "250000.00",
        "projectedShortfallIdr": 0, "projectedCompletionDate": "2027-01-05", "projectedOnTime": true,
        "forecast": { "model": null, "fallback": true }
      }
    }
  }
}
```

| Garis | Rentang | Arti |
|---|---|---|
| `actual` | `startDate` … hari ini | Biaya target dalam rupiah pada kurs hari itu (kurs terakhir yang tersedia dipakai untuk akhir pekan/libur) dikurangi saldo kumulatif (pemasukan − pengeluaran, minimal 0). Nilai hari ini sama dengan `progress.remainingIdr` di dashboard. |
| `ideal` | `startDate` … `targetDate` | Garis lurus dari `actual` di `startDate` ke 0 di `targetDate`. |
| `projected` | hari ini … `targetDate` | Sisa hari ini dikurangi `savingCapacityPerDay` per hari. Kalau belum ada pemasukan atau lajunya ≤ 0, garisnya datar. |

- `startDate` adalah tanggal paling awal antara goal dibuat dan transaksi pertama, supaya histori dari CSV ikut terlihat.
- Di tanggal hari ini `actual` dan `projected` bernilai sama, jadi kedua garis menyambung. Di luar rentangnya, nilai garis `null`; di Recharts pakai `connectNulls={false}`.
- `projectedOnTime` dihitung murni dari garis proyeksi. `status` adalah status engine FR-07, yang tetap `ON_TRACK` kalau belum ada pemasukan tercatat.
- `200` · `400` (`range` tidak valid) · `401` · `404` · `409 GOAL_CANCELLED` · `503 RATES_UNAVAILABLE`

---

## Smart Alert & Rekomendasi Pemangkasan (FR-10, FR-11) 🔒

Alert dibuat **otomatis oleh pipeline harian** (cron 23:59 WIB, atau `POST /internal/cron/fetch-exchange-rate`) setelah target harian dihitung ulang, untuk goal yang statusnya `AT_RISK`/`DEFICIT`. Maksimal **satu alert per goal per jenis per hari**, jadi cron yang dijalankan ulang tidak membanjiri user. Alert juga tampil di `activeAlerts` pada `GET /goals/:id/dashboard`.

| `type` | Kapan | Rekomendasi |
|---|---|---|
| `DEFICIT_RISK` | Target harian melebihi kemampuan menabung, tenggat lewat, atau target harian melonjak > 20% | Pemangkasan untuk menutup kekurangan per bulan |
| `RATE_WEAKENING` | Rupiah diprediksi melemah > 1% dalam 7 hari | Sama seperti di atas |
| `OVERSPENDING` | Pengeluaran sebuah kategori non-esensial 30 hari terakhir naik > 20% (dan ≥ Rp50.000) dibanding 30 hari sebelumnya | Kembalikan kategori itu ke level sebelumnya |

**Cara hitung rekomendasi** (`backend/src/domain/spendingAnalysis.js`):
- Kekurangan per bulan = yang terbesar antara (target harian − kemampuan menabung) × 30 dan tambahan kebutuhan akibat kurs melemah yang dibagi rata ke sisa hari × 30.
- Pengeluaran per kategori 30 hari terakhir. Hanya kategori **NON_ESSENTIAL** yang dipangkas, dari yang terbesar, **maksimal 40% per kategori**, dibulatkan ke Rp1.000. Potongan di bawah Rp10.000 tidak disarankan.
- Berhenti begitu kekurangan tertutup. Kalau tidak tertutup, pesan alert menyarankan menambah pemasukan atau memundurkan tanggal target.
- Transaksi tanpa kategori tidak dianalisis, jadi kategorikan transaksi CSV yang `categoryId: null` supaya rekomendasi lebih akurat.

`cutAmount` = saran potongan **per bulan** (IDR).

**Pesan alert dengan LLM** (`backend/src/services/alertMessageWriter.js`, opsional): kalau `LLM_API_KEY` diset, `message` ditulis ulang oleh LLM supaya lebih personal. Default-nya **Gemini API** (`gemini-2.5-flash`, key dari Google AI Studio) lewat endpoint yang kompatibel OpenAI, dengan thinking dimatikan (`reasoning_effort: none`). Penyedia lain yang kompatibel OpenAI, mis. OpenRouter, bisa dipakai cukup dengan mengganti `LLM_BASE_URL` dan `LLM_MODEL`. Konteks yang dikirim: pesan template, negara tujuan, mata uang, sisa hari, persentase dana terkumpul, kekurangan dana, target harian, 5 kategori non-esensial terbesar 30 hari terakhir, dan rekomendasi pemangkasan. Tidak ada email, nama, atau transaksi mentah yang dikirim.
- LLM hanya mengubah kalimat. Angka dan `recommendations` tetap dari perhitungan di atas.
- Jawaban LLM ditolak dan **pesan template dipakai** kalau kosong, lebih dari 600 karakter, berisi tautan, atau menyebut nominal rupiah yang tidak ada di data. Template juga dipakai kalau API key kosong, terjadi timeout (15 detik), atau penyedia LLM membalas error (mis. kuota gratis Gemini habis).
- Setelah 2 kegagalan berturut-turut dalam satu run pipeline harian, alert sisanya pada run itu langsung memakai template.
- Bentuk response tidak berubah: klien tidak perlu membedakan pesan LLM dan template.

Objek alert:

```json
{
  "id": "…",
  "goalId": "…",
  "type": "RATE_WEAKENING",
  "message": "Rupiah diprediksi melemah 2,17% terhadap JPY dalam 7 hari ke depan. Target tabungan harianmu kini Rp284.077. Coba pangkas Makan di Luar Rp320.000, Hiburan Rp240.000 dan Langganan Digital Rp74.000 per bulan. …",
  "date": "2026-12-01T16:59:12.000Z",
  "isRead": false,
  "recommendations": [{ "id": "…", "categoryId": "…", "categoryName": "Makan di Luar", "categoryType": "NON_ESSENTIAL", "cutAmount": "320000" }]
}
```

### `GET /alerts?isRead=false&goalId=&page=&perPage=`

Alert milik user (dari semua goal-nya), terbaru dulu. `isRead` hanya menerima `true`/`false`.

- `200` → `{ "data": { "alerts": [ ... ] }, "meta": { "page": 1, "perPage": 20, "total": 3 } }` · `400 VALIDATION_ERROR`

### `PATCH /alerts/:id/read`

Tandai alert sudah dibaca (hilang dari `activeAlerts` dashboard).

- `200` → `{ "data": { "alert" } }` · `404`

### `GET /alerts/:id/recommendations`

- `200` → `{ "data": { "recommendations": [ ... ] } }` · `404`
