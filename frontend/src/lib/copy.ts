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
  auth: {
    tabsLabel: "Masuk atau daftar",
    loginTab: "Masuk",
    registerTab: "Daftar",
    loginTitle: "Selamat datang kembali",
    loginSubtitle: "Masuk buat lanjut pantau target tabunganmu",
    registerTitle: "Buat akun baru",
    registerSubtitle: "Mulai siapin dana keberangkatanmu",
    name: "Nama lengkap",
    namePlaceholder: "Nama kamu",
    email: "Email",
    emailPlaceholder: "nama@email.com",
    password: "Password",
    passwordPlaceholderRegister: "minimal 8 karakter",
    passwordHint: "Kombinasi huruf dan angka, minimal 8 karakter",
    loginSubmit: "Masuk",
    registerSubmit: "Daftar",
    submitting: "Memproses…",
    tagline: "Tabungan keberangkatan yang ikut menyesuaikan kurs",
  },
  nav: {
    dashboard: "Dashboard",
    transactions: "Transaksi",
    goals: "Target",
    profile: "Profil",
    mainLabel: "Navigasi utama",
    skipToContent: "Lewati ke konten",
    avatarLabel: (name: string) => `Profil ${name}`,
  },
  home: {
    greeting: (name: string) => `Halo, ${name}`,
    placeholder: "Dashboard sedang disiapkan.",
    logout: "Keluar",
  },
  comingSoon: "Halaman ini sedang disiapkan.",
  profile: {
    logout: "Keluar",
  },
  rate: {
    weakening: "Kurs melemah",
    strengthening: "Kurs menguat",
    stable: "Kurs stabil",
  },
} as const;
