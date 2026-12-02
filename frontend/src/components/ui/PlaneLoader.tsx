import { PLANE_BODY, PLANE_COCKPIT } from "@/components/auth/sceneShapes";
import { cn } from "@/lib/cn";

/**
 * Indikator memuat: pesawat (bentuk yang sama dengan halaman Masuk/Daftar) terbang dari kiri ke kanan sambil
 * mengisi bar sampai penuh, lalu mengulang. Animasi di globals.css (`plane-loader-*`); saat prefers-reduced-motion
 * pesawat dan bar diam di tengah.
 */
export function PlaneLoader({ label = "Memuat…", className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col items-center gap-4 text-muted", className)}>
      <div aria-hidden className="relative h-7 w-60 max-w-full">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-primary-bg">
          <div className="plane-loader-fill h-full origin-left scale-x-60 rounded-full bg-linear-to-r from-primary-soft via-primary to-primary-deep" />
        </div>
        <div className="plane-loader-plane absolute top-1/2 left-[60%] size-7 -translate-x-1/2 -translate-y-1/2">
          {/* Bentuk asli menghadap ke atas; diputar 90° supaya menghadap ke kanan. */}
          <svg viewBox="18 9 94 94" className="size-full rotate-90 drop-shadow-[0_2px_3px_rgb(31_78_140/0.35)]">
            <path d={PLANE_BODY} fill="var(--color-primary-deep)" />
            <path d={PLANE_COCKPIT} fill="var(--color-primary-soft)" />
          </svg>
        </div>
      </div>
      <p className="text-caption font-semibold">{label}</p>
    </div>
  );
}
