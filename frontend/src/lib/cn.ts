import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * Gabung class + selesaikan bentrok Tailwind: `className` dari pemanggil menang atas class bawaan komponen
 * (mis. `cn("border-transparent", "border-alert")` → `border-alert`). Tanpa ini, yang menang ditentukan urutan CSS.
 * Ukuran teks kustom dari globals.css didaftarkan supaya `text-caption` tidak dianggap warna (dan `text-muted` terbuang).
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["h1", "h3", "body", "caption", "badge", "amount"],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
