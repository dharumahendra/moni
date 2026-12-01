/** Tipe data dari kontrak API backend (docs/API.md). Dilengkapi bertahap per fitur. */

export type SavingStatus = "ON_TRACK" | "AT_RISK" | "DEFICIT";
export type CategoryType = "ESSENTIAL" | "NON_ESSENTIAL";

/** Response sukses selalu dibungkus `{ data }`; list juga membawa `meta`. */
export type ApiEnvelope<T> = { data: T };
export type PageMeta = { page: number; perPage: number; total: number };

/** Bentuk error standar backend. `details` berisi error per field untuk VALIDATION_ERROR. */
export type ApiErrorBody = {
  error: { code: string; message: string; details?: unknown };
};

export type FieldErrorDetail = { field: string; message: string };

// Auth (FR-01)
export type User = { id: string; name: string; email: string; createdAt: string };

export type Session = {
  user: User;
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
};

export type RegisterInput = { name: string; email: string; password: string };
export type LoginInput = { email: string; password: string };

// Goals / Target keberangkatan (FR-02)
export const SUPPORTED_CURRENCIES = ["USD", "AUD", "EUR", "GBP", "JPY", "SGD"] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];
export type GoalStatus = "ACTIVE" | "ACHIEVED" | "CANCELLED";

export type Goal = {
  id: string;
  destinationCountry: string | null;
  targetCurrency: CurrencyCode;
  /** YYYY-MM-DD */
  targetDate: string;
  /** Nominal dalam mata uang tujuan, string desimal (mis. "25000.50"). */
  targetAmount: string;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
};

export type GoalInput = {
  destinationCountry?: string | null;
  targetCurrency: CurrencyCode;
  targetDate: string;
  targetAmount: string;
};

// Kurs (FR-05). `rate` = mata uang tujuan per 1 IDR (mis. AUD 0.000082), jangan ditampilkan mentah.
export type ExchangeRate = {
  id: string;
  baseCurrency: string;
  targetCurrency: string;
  rate: string;
  date: string;
  source: string;
};

// Kategori (FR-12) & Transaksi (FR-03). Semua nominal transaksi dalam IDR.
export type Category = { id: string; name: string; type: CategoryType };
export type TransactionType = "INCOME" | "EXPENSE";
export type TransactionSource = "MANUAL" | "CSV";

export type Transaction = {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  amount: string;
  type: TransactionType;
  categoryId: string | null;
  category: Category | null;
  description: string | null;
  source: TransactionSource;
  csvUploadId: string | null;
  createdAt: string;
};

export type TransactionInput = {
  date: string;
  amount: string;
  type: TransactionType;
  categoryId?: string | null;
  description?: string | null;
};

/** Filter GET /transactions (semua opsional). */
export type TransactionFilters = {
  from?: string;
  to?: string;
  type?: TransactionType;
  categoryId?: string;
};
