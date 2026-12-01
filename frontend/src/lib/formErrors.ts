import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { toApiError } from "@/lib/api";

/**
 * Terapkan error dari API ke form: error per field (`details[].field`) dipasang ke field-nya,
 * `fieldCodes` memetakan kode error tertentu ke satu field (mis. EMAIL_TAKEN → email).
 * Mengembalikan pesan untuk ditampilkan di level form, atau undefined kalau sudah tertangani per field.
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
  fieldCodes: Partial<Record<string, Path<T>>> = {},
): string | undefined {
  const apiError = toApiError(error);

  const codeField = fieldCodes[apiError.code];
  if (codeField) {
    setError(codeField, { type: "server", message: apiError.message }, { shouldFocus: true });
    return undefined;
  }

  const known = apiError.fieldErrors.filter((d) => (fields as readonly string[]).includes(d.field));
  known.forEach((d, i) => setError(d.field as Path<T>, { type: "server", message: d.message }, { shouldFocus: i === 0 }));
  if (known.length > 0 && known.length === apiError.fieldErrors.length) return undefined;

  return apiError.message;
}
