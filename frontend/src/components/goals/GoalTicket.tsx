import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { formatCurrency, formatDate, formatIDR } from "@/lib/format";
import type { CurrencyCode } from "@/types/api";

type GoalTicketProps = {
  country: string;
  currency: CurrencyCode | "";
  date: string;
  /** Nominal format API ("25000.50"), kosong kalau belum valid. */
  amount: string;
  /** Perkiraan Rupiah, null kalau kurs/nominal belum ada. */
  estimateIdr: number | null;
  className?: string;
};

const keyClass = "text-[9px] font-bold tracking-widest text-primary-soft uppercase md:text-[10px]";

function Detail({ label, short, value, children }: { label: string; short?: string; value: string | null; children?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className={keyClass}>
        {short ? (
          <>
            <span className="md:hidden">{short}</span>
            <span className="max-md:hidden">{label}</span>
          </>
        ) : (
          label
        )}
      </dt>
      <dd className={cn("text-[15px] font-bold break-words md:text-[18px]", !value && "text-primary-soft")}>{value ?? "—"}</dd>
      {children}
    </div>
  );
}

/**
 * Pratinjau "tiket" yang ikut berubah saat form diisi (moni-design.pen, Target Baru).
 * Desktop: kolom kiri kartu wizard. Mobile: kartu terpisah di atas form, rincian 3 kolom.
 */
export function GoalTicket({ country, currency, date, amount, estimateIdr, className }: GoalTicketProps) {
  const t = copy.goalForm;
  return (
    <section
      aria-label={t.ticketLabel}
      aria-live="polite"
      className={cn(
        "relative overflow-hidden rounded-2xl bg-linear-to-b from-ticket-from to-ticket-to text-white md:overflow-visible md:rounded-none md:p-8",
        className,
      )}
    >
      <div className="flex flex-col gap-1 px-5 pt-5 pb-3 md:gap-2 md:p-0">
        <p className="text-[10px] font-bold tracking-widest text-primary-soft uppercase md:text-[11px]">{t.ticketKicker}</p>
        <p className={cn("text-[28px] leading-tight font-extrabold break-words md:text-[34px]", !country && "text-primary-soft")}>
          {country || t.ticketEmpty}
        </p>
      </div>

      {/* Sobekan tiket. Mobile: lubang di kiri-kanan; desktop: lubangnya di sambungan dengan form. */}
      <div aria-hidden className="relative h-4 md:my-4 md:h-0.5">
        <span className="absolute inset-x-8 top-1/2 border-t-2 border-dashed border-white/35 md:inset-x-0 md:top-0" />
        <span className="absolute top-0 -left-2 size-4 rounded-full bg-page md:hidden" />
        <span className="absolute top-0 -right-2 size-4 rounded-full bg-page md:hidden" />
      </div>

      <dl className="grid grid-cols-3 gap-3 px-5 pt-3 pb-5 md:grid-cols-1 md:gap-3 md:p-0">
        <Detail label={t.ticketCurrency} value={currency || null} />
        <Detail label={t.ticketDate} short={t.ticketDateShort} value={date ? formatDate(date) : null} />
        <Detail label={t.ticketAmount} value={amount && currency ? formatCurrency(amount, currency) : null}>
          {estimateIdr !== null && (
            <dd className="mt-0.5 text-caption font-medium text-primary-soft max-md:hidden">≈ {formatIDR(estimateIdr)}</dd>
          )}
        </Detail>
      </dl>
    </section>
  );
}
