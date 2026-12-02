/**
 * Helper format tampilan. Nominal dari API berupa string (mis. "25000.50"); jangan di-parseFloat untuk
 * aritmatika. Intl.NumberFormat menerima string secara langsung sehingga presisi tetap terjaga.
 */

export type Amount = string | number;

/** Intl memakai non-breaking space (U+00A0) di antara simbol dan angka. */
const NBSP = String.fromCharCode(0xa0);

const idr = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const plain = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

/** Format Rupiah tanpa desimal: "150000" → "Rp 150.000". Spasi biasa, bukan NBSP. */
export function formatIDR(amount: Amount): string {
  return idr.format(amount as Intl.StringNumericLiteral).replaceAll(NBSP, " ");
}

/** Format mata uang tujuan: ("25000.5", "AUD") → "AUD 25.000,50". JPY tanpa desimal. */
export function formatCurrency(amount: Amount, currency: string): string {
  const formatter = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    trailingZeroDisplay: "stripIfInteger",
  });
  return formatter.format(amount as Intl.StringNumericLiteral).replaceAll(NBSP, " ");
}

/** Angka biasa dengan pemisah ribuan Indonesia: 1234.5 → "1.234,5". */
export function formatNumber(value: Amount): string {
  return plain.format(value as Intl.StringNumericLiteral);
}

/** Persentase perubahan dengan tanda: 2.1 → "+2,1%", -0.8 → "−0,8%". */
export function formatPercent(value: number, fractionDigits = 1): string {
  const abs = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(Math.abs(value));
  if (value > 0) return `+${abs}%`;
  if (value < 0) return `−${abs}%`;
  return `${abs}%`;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse "YYYY-MM-DD" sebagai tanggal kalender (tanpa geser zona waktu). */
function parseDateOnly(value: string): Date {
  const m = DATE_ONLY.exec(value);
  if (!m) return new Date(value);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

/** "2026-12-01" → "1 Des 2026". Nilai ISO dengan jam ditampilkan dalam WIB. */
export function formatDate(value: string, options: Intl.DateTimeFormatOptions = {}): string {
  const dateOnly = DATE_ONLY.test(value);
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: dateOnly ? "UTC" : "Asia/Jakarta",
    ...options,
  }).format(parseDateOnly(value));
}

/** Tanggal hari ini di WIB dalam format "YYYY-MM-DD" (aturan validasi backend memakai WIB). */
export function todayWIB(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Selisih hari kalender antara dua tanggal "YYYY-MM-DD" (`to` - `from`). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDateOnly(to).getTime() - parseDateOnly(from).getTime()) / DAY_MS);
}

/** Tanggal "YYYY-MM-DD" ditambah n hari. */
export function addDays(date: string, days: number): string {
  return new Date(parseDateOnly(date).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** Bulan "YYYY-MM" → rentang tanggal inklusif { from, to }. */
export function monthRange(month: string): { from: string; to: string } {
  const [year, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** Geser bulan "YYYY-MM" sebanyak n (boleh negatif). */
export function shiftMonth(month: string, n: number): string {
  const [year, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(year, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** "2026-12" → "Desember 2026". */
export function formatMonth(month: string): string {
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    parseDateOnly(`${month}-01`),
  );
}

/** Label grup tanggal: "Hari ini", "Kemarin", atau "Senin, 30 Nov" (+ tahun kalau beda tahun). */
export function formatDayLabel(date: string, today: string = todayWIB()): string {
  const diff = daysBetween(date, today);
  if (diff === 0) return "Hari ini";
  if (diff === 1) return "Kemarin";
  return formatDate(date, {
    weekday: "long",
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  });
}

/** "2026-12" → "Des" (nama bulan singkat). */
export function monthShort(month: string): string {
  return new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(parseDateOnly(`${month}-01`));
}

const idrCompact = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Rupiah ringkas untuk ruang sempit: 4215000 → "Rp 4,2 jt". */
export function formatIDRCompact(amount: Amount): string {
  return idrCompact.format(amount as Intl.StringNumericLiteral).replaceAll(NBSP, " ");
}
