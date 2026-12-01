/** Semua string UI terpusat di sini supaya mudah diganti (bahasa UI: Indonesia). */

import type { CategoryType, SavingStatus } from "@/types/api";

export const copy = {
  appName: "MONI",
  status: {
    ON_TRACK: "Sesuai target",
    AT_RISK: "Berisiko",
    DEFICIT: "Defisit",
  } satisfies Record<SavingStatus, string>,
  categoryType: {
    ESSENTIAL: "Esensial",
    NON_ESSENTIAL: "Non-esensial",
  } satisfies Record<CategoryType, string>,
  rate: {
    weakening: "Kurs melemah",
    strengthening: "Kurs menguat",
    stable: "Kurs stabil",
  },
} as const;
