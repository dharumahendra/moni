import Papa from 'papaparse';
import { HttpError } from '../lib/errors.js';
import { todayInJakarta } from '../validators/common.js';

// FR-04: parser mutasi rekening CSV. Murni (tanpa database) supaya mudah diuji. Format mutasi
// antar bank berbeda-beda, jadi header dikenali lewat daftar alias, bukan nama kolom pasti.
// Baris rusak tidak menggagalkan seluruh file: dilewati dan dilaporkan di `errors`.

const HEADER_ALIASES = {
  date: ['tanggal', 'tgl', 'date', 'tanggal transaksi', 'transaction date', 'posting date', 'tgl transaksi'],
  description: ['keterangan', 'deskripsi', 'description', 'uraian', 'remarks', 'berita', 'narrative', 'detail', 'catatan'],
  debit: ['debit', 'debet', 'keluar', 'pengeluaran', 'withdrawal', 'mutasi keluar', 'uang keluar'],
  credit: ['kredit', 'credit', 'masuk', 'pemasukan', 'deposit', 'mutasi masuk', 'uang masuk'],
  amount: ['jumlah', 'nominal', 'amount', 'mutasi', 'nilai'],
  type: ['tipe', 'type', 'jenis', 'db cr', 'dbcr', 'd k', 'cr db'],
};

const MAX_DESCRIPTION = 255;
const AMOUNT_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;

const normalizeHeader = (header) =>
  header
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    // Satuan mata uang di header ("Jumlah (Rp)", "Amount IDR") tidak mengubah arti kolom.
    .replace(/\b(rp|idr)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function mapHeaders(headers) {
  const columns = {};
  for (const header of headers) {
    const normalized = normalizeHeader(header);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (!columns[field] && aliases.includes(normalized)) columns[field] = header;
    }
  }
  return columns;
}

// Tanggal → 'YYYY-MM-DD'. Menerima YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY
// (format bank Indonesia selalu hari dulu, bukan bulan dulu).
export function parseDate(raw) {
  const value = String(raw ?? '').trim();
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  let year;
  let month;
  let day;
  if (match) {
    [, year, month, day] = match;
  } else {
    match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
    if (!match) return null;
    [, day, month, year] = match;
  }

  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  // Tolak tanggal yang tidak ada (mis. 31/02/2026): Date akan menggesernya ke bulan berikutnya.
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

// Nominal → { amount: '1500000.50', negative, marker } atau null kalau tidak bisa dibaca.
// Menangani "Rp", pemisah ribuan titik/koma, tanda minus/kurung, dan akhiran CR/DB.
export function parseAmount(raw) {
  let value = String(raw ?? '').trim().toUpperCase();
  if (!value) return null;

  let marker = null;
  const suffix = /\s*(CR|DB|K|D)$/.exec(value);
  if (suffix && /\d/.test(value.slice(0, suffix.index))) {
    marker = suffix[1] === 'CR' || suffix[1] === 'K' ? 'CREDIT' : 'DEBIT';
    value = value.slice(0, suffix.index);
  }

  let negative = false;
  if (/^\(.*\)$/.test(value)) {
    negative = true;
    value = value.slice(1, -1);
  }
  value = value.replace(/^RP\.?/, '').replace(/\s+/g, '');
  if (value.startsWith('-')) {
    negative = true;
    value = value.slice(1);
  } else if (value.startsWith('+')) {
    value = value.slice(1);
  }
  value = value.replace(/^RP\.?/, '');
  if (!/^[\d.,]+$/.test(value) || !/\d/.test(value)) return null;

  const lastDot = value.lastIndexOf('.');
  const lastComma = value.lastIndexOf(',');
  let decimalSeparator = null;
  if (lastDot !== -1 && lastComma !== -1) {
    decimalSeparator = lastDot > lastComma ? '.' : ',';
  } else {
    const separator = lastDot !== -1 ? '.' : lastComma !== -1 ? ',' : null;
    if (separator) {
      const occurrences = value.split(separator).length - 1;
      const digitsAfter = value.length - value.lastIndexOf(separator) - 1;
      // "1.500" atau "1,500" = ribuan (lazim di mutasi rupiah); "1500.5" / "1500,50" = desimal.
      if (occurrences === 1 && digitsAfter !== 3) decimalSeparator = separator;
    }
  }

  const thousands = decimalSeparator === '.' ? ',' : decimalSeparator === ',' ? '.' : /[.,]/.exec(value)?.[0];
  if (decimalSeparator && value.split(decimalSeparator).length > 2) return null;
  const [intPart, decimalPart] = decimalSeparator ? value.split(decimalSeparator) : [value];

  // Pengelompokan ribuan harus rapi ("1.500.000"), supaya salah ketik seperti "1,5,0" tidak
  // diam-diam terbaca sebagai 150.
  if (thousands && intPart.includes(thousands)) {
    const groups = intPart.split(thousands);
    if (!/^\d{1,3}$/.test(groups[0]) || groups.slice(1).some((group) => !/^\d{3}$/.test(group))) return null;
  }
  if (/[.,]/.test(decimalPart ?? '')) return null;

  const integerDigits = thousands ? intPart.split(thousands).join('') : intPart;
  let normalized = decimalSeparator ? `${integerDigits || '0'}.${decimalPart}` : integerDigits;

  // Nol di depan dan nol desimal di belakang dibuang ("001500000.00" → "1500000",
  // "1500.50" → "1500.5"), nilainya sama persis di kolom Decimal(14, 2).
  normalized = normalized.replace(/^0+(?=\d)/, '');
  if (normalized.includes('.')) normalized = normalized.replace(/0+$/, '').replace(/\.$/, '');
  if (!AMOUNT_PATTERN.test(normalized)) return null;
  return { amount: normalized, negative, marker };
}

function parseTypeMarker(raw) {
  const value = normalizeHeader(String(raw ?? ''));
  if (['cr', 'k', 'kredit', 'credit', 'masuk', 'income', 'pemasukan'].includes(value)) return 'INCOME';
  if (['db', 'd', 'debit', 'debet', 'keluar', 'expense', 'pengeluaran'].includes(value)) return 'EXPENSE';
  return null;
}

const isBlank = (value) => String(value ?? '').trim() === '';
const isZero = (parsed) => parsed !== null && Number(parsed.amount) === 0;

function parseRow(record, columns) {
  const date = parseDate(record[columns.date]);
  if (!date) return { error: `Tanggal "${record[columns.date] ?? ''}" tidak dikenali (pakai YYYY-MM-DD atau DD/MM/YYYY)` };
  if (date > todayInJakarta()) return { error: `Tanggal ${date} ada di masa depan` };

  let amount;
  let type;

  if (columns.debit || columns.credit) {
    const debitRaw = columns.debit ? record[columns.debit] : '';
    const creditRaw = columns.credit ? record[columns.credit] : '';
    const debit = isBlank(debitRaw) ? null : parseAmount(debitRaw);
    const credit = isBlank(creditRaw) ? null : parseAmount(creditRaw);

    if ((!isBlank(debitRaw) && !debit) || (!isBlank(creditRaw) && !credit)) {
      return { error: `Nominal "${isBlank(debitRaw) ? creditRaw : debitRaw}" tidak valid` };
    }
    const hasDebit = debit && !isZero(debit);
    const hasCredit = credit && !isZero(credit);
    if (hasDebit === hasCredit) {
      return { error: hasDebit ? 'Kolom debit dan kredit sama-sama terisi' : 'Nominal debit/kredit kosong atau nol' };
    }
    ({ amount } = hasDebit ? debit : credit);
    type = hasDebit ? 'EXPENSE' : 'INCOME';
  } else {
    const parsed = parseAmount(record[columns.amount]);
    if (!parsed) return { error: `Nominal "${record[columns.amount] ?? ''}" tidak valid` };
    if (isZero(parsed)) return { error: 'Nominal nol' };

    const explicitType = columns.type ? parseTypeMarker(record[columns.type]) : null;
    if (columns.type && !isBlank(record[columns.type]) && !explicitType) {
      return { error: `Jenis transaksi "${record[columns.type]}" tidak dikenali (pakai CR/DB atau kredit/debit)` };
    }
    ({ amount } = parsed);
    if (explicitType) type = explicitType;
    else if (parsed.marker) type = parsed.marker === 'CREDIT' ? 'INCOME' : 'EXPENSE';
    else type = parsed.negative ? 'EXPENSE' : 'INCOME';
  }

  const description = columns.description ? String(record[columns.description] ?? '').trim() : '';
  return {
    row: { date, amount, type, description: description ? description.slice(0, MAX_DESCRIPTION) : null },
  };
}

// Mengembalikan { rows: [{ row, date, amount, type, description }], errors: [{ row, reason }] }.
// `row` = nomor baris di file (header = baris 1), supaya user bisa langsung mencarinya.
export function parseBankCsv(text) {
  const content = String(text ?? '').replace(/^\uFEFF/, '');
  if (!content.trim()) {
    throw new HttpError(400, 'EMPTY_CSV', 'File CSV kosong');
  }

  const parsed = Papa.parse(content, { header: true, skipEmptyLines: 'greedy', delimitersToGuess: [',', ';', '\t', '|'] });
  const headers = (parsed.meta.fields ?? []).filter((header) => !isBlank(header));
  const columns = mapHeaders(headers);

  if (!columns.date || !(columns.debit || columns.credit || columns.amount)) {
    throw new HttpError(
      400,
      'INVALID_CSV_HEADER',
      'Header CSV tidak dikenali: butuh kolom tanggal dan nominal (debit/kredit atau jumlah)',
      { headers, expected: { date: HEADER_ALIASES.date, amount: [...HEADER_ALIASES.debit, ...HEADER_ALIASES.credit, ...HEADER_ALIASES.amount] } },
    );
  }

  const rows = [];
  const errors = [];
  parsed.data.forEach((record, index) => {
    const rowNumber = index + 2;
    const { row, error } = parseRow(record, columns);
    if (error) errors.push({ row: rowNumber, reason: error });
    else rows.push({ row: rowNumber, ...row });
  });

  if (rows.length === 0 && errors.length === 0) {
    throw new HttpError(400, 'EMPTY_CSV', 'File CSV tidak berisi baris transaksi');
  }

  return { rows, errors };
}
