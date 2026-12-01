import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "dangerGhost";
type Size = "md" | "sm";

export type ButtonProps = React.ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  /** Sudut penuh (mis. tombol "Potong biaya" di kartu target harian). */
  pill?: boolean;
  fullWidth?: boolean;
  /** Menonaktifkan tombol dan mengganti label dengan `loadingLabel`. */
  loading?: boolean;
  loadingLabel?: React.ReactNode;
};

const variants: Record<Variant, string> = {
  primary: "bg-primary border-primary text-white hover:bg-primary/90",
  secondary: "bg-surface border-primary text-primary hover:bg-page",
  danger: "bg-alert border-alert text-white hover:bg-alert/90",
  ghost: "bg-transparent border-transparent text-secondary hover:bg-page",
  /** Aksi berisiko tanpa latar, mis. "Keluar" di Profil. */
  dangerGhost: "bg-transparent border-transparent text-alert hover:bg-alert-bg",
};

const sizes: Record<Size, string> = {
  md: "h-10 px-4 text-body",
  sm: "h-8 px-3 text-caption",
};

export function Button({
  variant = "primary",
  size = "md",
  pill = false,
  fullWidth = false,
  loading = false,
  loadingLabel = "Memproses…",
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass({ variant, size, pill, fullWidth, className })}
      {...props}
    >
      {loading ? loadingLabel : children}
    </button>
  );
}

type ButtonStyle = Pick<ButtonProps, "variant" | "size" | "pill" | "fullWidth" | "className">;

/** Kelas tombol, juga untuk `<Link>` yang tampil seperti tombol. */
export function buttonClass({ variant = "primary", size = "md", pill = false, fullWidth = false, className }: ButtonStyle = {}) {
  return cn(
    "inline-flex items-center justify-center gap-2 border font-semibold whitespace-nowrap transition-colors",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary",
    "disabled:cursor-not-allowed disabled:border-disabled-bg disabled:bg-disabled-bg disabled:text-disabled-fg",
    pill ? "rounded-full" : "rounded-lg",
    fullWidth && "w-full",
    variants[variant],
    sizes[size],
    className,
  );
}
