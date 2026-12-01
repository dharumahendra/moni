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
