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
/** `GET /exchange-rates/history`: kurs harian (hari kerja) untuk sparkline. */
export type RateHistory = {
  baseCurrency: "IDR";
  currency: string;
  days: number;
  /** `idrPerUnit` = rupiah per 1 unit mata uang tujuan. */
  points: { date: string; rate: string; idrPerUnit: number }[];
  /** Dari titik pertama ke terakhir; positif = rupiah melemah. null kalau titik < 2. */
  changePercent: number | null;
};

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

// Dashboard (FR-08), Smart Alert (FR-10/11), Upload CSV (FR-04).
export type AlertType = "DEFICIT_RISK" | "RATE_WEAKENING" | "OVERSPENDING";

export type AlertRecommendation = {
  id: string;
  categoryId: string;
  categoryName: string | null;
  categoryType: CategoryType | null;
  /** Potongan per bulan (IDR), string desimal. */
  cutAmount: string;
};

export type Alert = {
  id: string;
  goalId: string;
  type: AlertType;
  message: string;
  /** ISO datetime */
  date: string;
  isRead: boolean;
  recommendations: AlertRecommendation[];
};

export type GoalDashboard = {
  goal: Goal;
  /** null kalau kalkulasi tidak tersedia (target dibatalkan, kurs belum ada); lihat `warnings`. */
  status: SavingStatus | null;
  reasons: string[];
  progress: { collectedIdr: string; targetIdr: string; remainingIdr: string; percentage: number } | null;
  dailyTarget: string | null;
  daysRemaining: number | null;
  savingCapacityPerDay: string | null;
  latestRate: { currency: string; date: string; rate: string; idrPerUnit: string | number; staleDays: number } | null;
  ratePrediction: {
    rate: string;
    idrPerUnit: string | number;
    changePercent: number;
    horizonDays: number;
    model: string | null;
    mape: number | null;
    fallback: boolean;
  } | null;
  recentTransactions: Transaction[];
  activeAlerts: Alert[];
  warnings: { code: string; message: string }[];
};

/** Satu titik harian burn-down. Nilai = sisa kebutuhan dana (IDR, rupiah bulat); null di luar rentang garisnya. */
export type BurnDownPoint = { date: string; ideal: number | null; actual: number | null; projected: number | null };

export type BurnDownChart = {
  series: BurnDownPoint[];
  meta: {
    unit: "IDR";
    currency: string;
    targetAmount: string;
    targetDate: string;
    startDate: string;
    today: string;
    range: "30d" | "90d" | "all";
    status: SavingStatus;
    /** null kalau belum ada pemasukan tercatat. */
    savingCapacityPerDay: string | null;
    projectedShortfallIdr: number;
    projectedCompletionDate: string | null;
    projectedOnTime: boolean;
    forecast: { model: string | null; fallback: boolean };
  };
};

export type CsvUploadStatus = "PROCESSING" | "COMPLETED" | "FAILED";

export type CsvUpload = {
  id: string;
  fileName: string;
  status: CsvUploadStatus;
  uploadedAt: string;
  transactionCount: number;
};

export type CsvUploadResult = {
  uploadId: string;
  fileName: string;
  status: CsvUploadStatus;
  inserted: number;
  categorized: number;
  uncategorized: number;
  skipped: number;
  errors: { row?: number; line?: number; message: string }[];
};
