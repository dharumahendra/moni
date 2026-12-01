/**
 * Input nominal bergaya Indonesia: titik = pemisah ribuan, koma = desimal.
 * Nilai yang dikirim ke API memakai format backend: "25000.50" (titik desimal, maks. 2 desimal).
 */

/** Teks yang diketik user → tampilan rapi: "25000,5" → "25.000,5". Karakter lain dibuang. */
export function formatAmountInput(text: string): string {
  const cleaned = text.replace(/[^\d,]/g, "");
  const commaAt = cleaned.indexOf(",");
  const intRaw = commaAt === -1 ? cleaned : cleaned.slice(0, commaAt);
  const decimals = commaAt === -1 ? null : cleaned.slice(commaAt + 1).replace(/,/g, "").slice(0, 2);
  const intPart = intRaw.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (decimals === null) return intPart;
  return `${intPart || "0"},${decimals}`;
}

/** Tampilan input → string API: "25.000,50" → "25000.50", "" → "". */
export function amountInputToApi(display: string): string {
  const [intPart = "", decimals] = display.replace(/\./g, "").split(",");
  if (!intPart && !decimals) return "";
  return decimals ? `${intPart || "0"}.${decimals}` : intPart;
}

/** String API → tampilan input: "25000.50" → "25.000,50", "25000.00" → "25.000". */
export function apiToAmountInput(value: string): string {
  const [intPart, decimals = ""] = value.split(".");
  const trimmed = decimals.replace(/0+$/, "");
  return formatAmountInput(trimmed ? `${intPart},${trimmed}` : intPart);
}

/** Aturan nominal backend: angka positif, maks. 12 digit sebelum koma dan 2 desimal. */
export const API_AMOUNT_PATTERN = /^\d{1,12}(\.\d{1,2})?$/;
