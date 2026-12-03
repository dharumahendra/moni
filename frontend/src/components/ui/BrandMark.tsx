import { cn } from "@/lib/cn";

/** Garis "M naik" dan panah lime, sama dengan favicon (src/app/icon.svg). */
const M_PATH = "M28 90V42l28 28 30-34";
const ARROW_PATH = "M100 20 93 48 72 30Z";

/**
 * Logo MONI: M yang naik diakhiri panah lime (tabungan bertumbuh, siap terbang).
 * `default` = kotak biru (di atas latar terang); `inverse` = kotak putih (di atas foto/latar biru).
 * Ukuran diatur lewat `className` (mis. `size-9`). Dekoratif: sertakan nama "MONI" di teks di sebelahnya.
 */
export function BrandMark({ variant = "default", className }: { variant?: "default" | "inverse"; className?: string }) {
  const inverse = variant === "inverse";
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 overflow-hidden rounded-[28%]",
        inverse ? "bg-white" : "bg-linear-to-tl from-ticket-from to-primary",
        className,
      )}
    >
      <svg viewBox="0 0 120 120" className="size-full">
        <path
          d={M_PATH}
          fill="none"
          stroke={inverse ? "var(--color-primary)" : "#fff"}
          strokeWidth={15}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Di kotak putih, lime perlu garis tepi biru tua supaya tetap terlihat. */}
        <path
          d={ARROW_PATH}
          fill="var(--color-lime)"
          stroke={inverse ? "var(--color-primary-deep)" : undefined}
          strokeWidth={inverse ? 5 : undefined}
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
