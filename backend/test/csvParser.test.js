import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { suggestCategory } from '../src/lib/csvCategorizer.js';
import { STANDARD_CATEGORIES } from '../src/lib/categories.js';
import { parseAmount, parseBankCsv, parseDate } from '../src/services/csvParser.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/csv/${name}`, import.meta.url), 'utf8');
const simplify = ({ rows }) => rows.map(({ date, amount, type, description }) => ({ date, amount, type, description }));

describe('parseBankCsv', () => {
  test('CSV normal: kolom debit/kredit terpisah, tanggal DD/MM/YYYY, ribuan titik', () => {
    const result = parseBankCsv(fixture('normal.csv'));

    assert.deepEqual(result.errors, []);
    assert.deepEqual(simplify(result), [
      { date: '2026-02-01', amount: '4500000', type: 'INCOME', description: 'GAJI BULANAN PT MAJU' },
      { date: '2026-02-03', amount: '25000', type: 'EXPENSE', description: 'GOJEK GORIDE' },
      { date: '2026-02-05', amount: '186000', type: 'EXPENSE', description: 'NETFLIX.COM' },
      { date: '2026-02-07', amount: '150000', type: 'EXPENSE', description: 'TRANSFER KE BUDI' },
      { date: '2026-02-10', amount: '57500.5', type: 'EXPENSE', description: 'STARBUCKS GRAND INDONESIA' },
    ]);
    assert.deepEqual(result.rows.map((r) => r.row), [2, 3, 4, 5, 6]);
  });

  test('header aneh: BOM, titik koma, spasi, huruf besar, "(Rp)", kolom DB/CR', () => {
    const result = parseBankCsv(fixture('weird-header.csv'));

    assert.deepEqual(result.errors, []);
    assert.deepEqual(simplify(result), [
      { date: '2026-02-01', amount: '1000000', type: 'INCOME', description: 'Transfer masuk dari Ayah' },
      { date: '2026-02-02', amount: '85250', type: 'EXPENSE', description: 'INDOMARET SUDIRMAN' },
    ]);
  });

  test('baris rusak dilewati dengan nomor baris & alasan, baris valid tetap terbaca', () => {
    const result = parseBankCsv(fixture('broken-rows.csv'));

    assert.deepEqual(simplify(result), [
      { date: '2026-02-01', amount: '1500000.5', type: 'INCOME', description: 'Salary' },
      { date: '2026-02-05', amount: '200000', type: 'EXPENSE', description: 'PLN TOKEN LISTRIK' },
      { date: '2026-02-06', amount: '28000', type: 'EXPENSE', description: 'Kopi Kenangan' },
    ]);
    assert.deepEqual(result.errors.map((e) => e.row), [3, 4, 5, 7, 9]);
    assert.match(result.errors[0].reason, /Tanggal "31\/02\/2026" tidak dikenali/);
    assert.match(result.errors[1].reason, /Nominal "abc" tidak valid/);
    assert.match(result.errors[2].reason, /Nominal nol/);
    assert.match(result.errors[4].reason, /masa depan/);
  });

  test('file kosong ditolak EMPTY_CSV', () => {
    assert.throws(() => parseBankCsv(fixture('empty.csv')), { status: 400, code: 'EMPTY_CSV' });
    assert.throws(() => parseBankCsv(''), { code: 'EMPTY_CSV' });
  });

  test('header saja tanpa baris transaksi ditolak EMPTY_CSV', () => {
    assert.throws(() => parseBankCsv(fixture('header-only.csv')), { status: 400, code: 'EMPTY_CSV' });
  });

  test('bukan mutasi (tanpa kolom tanggal/nominal) ditolak INVALID_CSV_HEADER beserta header yang ditemukan', () => {
    assert.throws(
      () => parseBankCsv(fixture('not-a-csv.csv')),
      (err) => err.status === 400 && err.code === 'INVALID_CSV_HEADER' && Array.isArray(err.details.headers),
    );
  });

  test('debit dan kredit sama-sama terisi atau sama-sama kosong ditolak per baris', () => {
    const result = parseBankCsv('Tanggal,Keterangan,Debit,Kredit\n01/02/2026,A,1000,2000\n02/02/2026,B,,\n03/02/2026,C,0,500\n');

    assert.deepEqual(result.errors.map((e) => e.row), [2, 3]);
    assert.match(result.errors[0].reason, /sama-sama terisi/);
    assert.deepEqual(simplify(result), [{ date: '2026-02-03', amount: '500', type: 'INCOME', description: 'C' }]);
  });

  test('kolom jumlah bertanda: akhiran CR/DB menentukan jenis, deskripsi kosong jadi null', () => {
    const result = parseBankCsv('Tanggal\tJumlah\tKeterangan\n2026-02-01\t1,250,000.00 CR\t\n2026-02-02\t75,000.00 DB\tBioskop CGV\n');

    assert.deepEqual(simplify(result), [
      { date: '2026-02-01', amount: '1250000', type: 'INCOME', description: null },
      { date: '2026-02-02', amount: '75000', type: 'EXPENSE', description: 'Bioskop CGV' },
    ]);
  });

  test('jenis transaksi yang tidak dikenali ditolak per baris', () => {
    const result = parseBankCsv('Tanggal,Jumlah,Tipe\n2026-02-01,1000,XX\n');
    assert.match(result.errors[0].reason, /Jenis transaksi "XX" tidak dikenali/);
  });

  test('deskripsi lebih dari 255 karakter dipotong', () => {
    const result = parseBankCsv(`Tanggal,Jumlah,Keterangan\n2026-02-01,-1000,${'x'.repeat(300)}\n`);
    assert.equal(result.rows[0].description.length, 255);
  });
});

describe('parseDate', () => {
  test('menerima format bank Indonesia dan menolak tanggal yang tidak ada', () => {
    assert.equal(parseDate('2026-02-01'), '2026-02-01');
    assert.equal(parseDate('1/2/2026'), '2026-02-01');
    assert.equal(parseDate('01-02-2026'), '2026-02-01');
    assert.equal(parseDate('01.02.2026'), '2026-02-01');
    assert.equal(parseDate('29/02/2028'), '2028-02-29');
    assert.equal(parseDate('29/02/2026'), null);
    assert.equal(parseDate('2026/02/01'), null);
    assert.equal(parseDate('02-01-26'), null);
    assert.equal(parseDate(''), null);
  });
});

describe('parseAmount', () => {
  const amount = (raw) => parseAmount(raw)?.amount ?? null;

  test('pemisah ribuan & desimal gaya Indonesia dan internasional', () => {
    assert.equal(amount('1.500.000'), '1500000');
    assert.equal(amount('1,500,000'), '1500000');
    assert.equal(amount('1.500.000,50'), '1500000.5');
    assert.equal(amount('1,500,000.75'), '1500000.75');
    assert.equal(amount('1.500'), '1500');
    assert.equal(amount('1500,5'), '1500.5');
    assert.equal(amount('1500.25'), '1500.25');
    assert.equal(amount('Rp 25.000'), '25000');
    assert.equal(amount('Rp. 25.000,00'), '25000');
    assert.equal(amount('0001500'), '1500');
  });

  test('tanda negatif, kurung, dan akhiran CR/DB', () => {
    assert.deepEqual(parseAmount('-25.000'), { amount: '25000', negative: true, marker: null });
    assert.deepEqual(parseAmount('(25,000)'), { amount: '25000', negative: true, marker: null });
    assert.deepEqual(parseAmount('25,000.00 DB'), { amount: '25000', negative: false, marker: 'DEBIT' });
    assert.deepEqual(parseAmount('25.000 CR'), { amount: '25000', negative: false, marker: 'CREDIT' });
  });

  test('menolak teks, lebih dari 2 desimal, dan pemisah yang tidak konsisten', () => {
    assert.equal(amount('abc'), null);
    assert.equal(amount(''), null);
    assert.equal(amount('12.345,678'), null);
    assert.equal(amount('1,5,0'), null);
    assert.equal(amount('1.2.3,4,5'), null);
    assert.equal(amount('1234567890123'), null);
  });
});

describe('suggestCategory', () => {
  test('mencocokkan kata kunci ke kategori standar', () => {
    assert.equal(suggestCategory('GOJEK GORIDE 123', 'EXPENSE'), 'Transportasi');
    assert.equal(suggestCategory('GOJEK GOFOOD MCD', 'EXPENSE'), 'Makan di Luar');
    assert.equal(suggestCategory('NETFLIX.COM', 'EXPENSE'), 'Langganan Digital');
    assert.equal(suggestCategory('STARBUCKS GI', 'EXPENSE'), 'Kopi/Snack');
    assert.equal(suggestCategory('INDOMARET SUDIRMAN', 'EXPENSE'), 'Makanan Pokok');
    assert.equal(suggestCategory('PLN TOKEN LISTRIK', 'EXPENSE'), 'Tagihan Utilitas');
    assert.equal(suggestCategory('Bayar kos bulan Feb', 'EXPENSE'), 'Sewa/Kos');
    assert.equal(suggestCategory('APOTEK K24', 'EXPENSE'), 'Kesehatan');
  });

  test('kata kunci dicocokkan per kata utuh, bukan potongan kata', () => {
    assert.equal(suggestCategory('Beli kosmetik', 'EXPENSE'), null);
    assert.equal(suggestCategory('Donasi toleransi', 'EXPENSE'), null);
    assert.equal(suggestCategory('TRANSFER KE BUDI', 'EXPENSE'), null);
  });

  test('pemasukan dan deskripsi kosong tidak dikategorikan', () => {
    assert.equal(suggestCategory('GOJEK refund', 'INCOME'), null);
    assert.equal(suggestCategory(null, 'EXPENSE'), null);
  });

  test('semua kategori di aturan ada di STANDARD_CATEGORIES', async () => {
    const { CATEGORY_RULES } = await import('../src/lib/csvCategorizer.js');
    const names = new Set(STANDARD_CATEGORIES.map((c) => c.name));
    for (const [category] of CATEGORY_RULES) assert.ok(names.has(category), category);
  });
});
