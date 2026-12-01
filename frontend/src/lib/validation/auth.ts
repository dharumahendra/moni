/** Skema form auth. Aturan dan pesan disamakan dengan backend/src/validators/auth.js. */

import { z } from "zod";

const email = z
  .string()
  .trim()
  .min(1, "Email wajib diisi")
  .pipe(z.email("Format email tidak valid"));

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password wajib diisi"),
});

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi").max(100, "Nama maksimal 100 karakter"),
  email,
  password: z
    .string()
    .min(8, "Password minimal 8 karakter")
    .max(128, "Password maksimal 128 karakter")
    .regex(/[A-Za-z]/, "Password harus mengandung huruf")
    .regex(/\d/, "Password harus mengandung angka"),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;
