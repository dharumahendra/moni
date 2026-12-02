import { PLANE_BODY, PLANE_COCKPIT, PLANE_WINDOWS } from "@/components/auth/sceneShapes";
import { cn } from "@/lib/cn";

/**
 * Indikator memuat: pesawat putih (sama dengan halaman Masuk/Daftar) terbang dari kiri ke kanan sambil mengisi bar
 * sampai penuh, lalu memudar dan mengulang. Animasi di globals.css (`plane-loader-*`); saat prefers-reduced-motion
 * pesawat dan bar diam di tengah. Label hanya untuk pembaca layar.
 */
export function PlaneLoader({ label = "Memuat…", className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn("relative h-10 w-64 max-w-full", className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-primary-bg">
        <div className="plane-loader-fill h-full origin-left scale-x-60 rounded-full bg-primary" />
      </div>
      <div aria-hidden className="plane-loader-plane absolute top-1/2 left-[60%] size-10 -translate-x-1/2 -translate-y-1/2">
        {/* Bentuk asli menghadap ke atas; diputar 90° supaya menghadap ke kanan. */}
        <svg viewBox="18 9 94 94" className="size-full rotate-90 [filter:drop-shadow(0_0_0.6px_rgb(31_78_140/0.7))_drop-shadow(0_3px_4px_rgb(31_78_140/0.45))]">
          <path d={PLANE_BODY} fill="#fff" />
          <g fill="#22324a">
            <path d={PLANE_COCKPIT} />
            {PLANE_WINDOWS.map(([cx, cy]) => (
              <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={0.87} />
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}
