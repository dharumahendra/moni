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

function Value({ children, empty }: { children: React.ReactNode; empty: boolean }) {
  return <dd className={cn("font-semibold", empty && "text-primary-soft")}>{children}</dd>;
}

/**
 * Pratinjau "tiket" yang ikut berubah saat form diisi (handoff §6.4 alternatif B).
 * Desktop: kolom kiri. Mobile: di atas form dan lebih ringkas.
 */
export function GoalTicket({ country, currency, date, amount, estimateIdr, className }: GoalTicketProps) {
  const empty = copy.goalForm.ticketEmpty;
  return (
    <section
      aria-label={copy.goalForm.ticketLabel}
      aria-live="polite"
      className={cn("relative bg-linear-to-b from-ticket-from to-ticket-to px-5 py-5 text-white md:px-6 md:py-7", className)}
    >
      <p className="text-badge text-primary-soft">{copy.goals.ticketLabel}</p>
      <p className={cn("text-[22px] leading-tight font-extrabold break-words md:text-[26px]", !country && "text-primary-soft")}>
        {country || empty}
      </p>

      {/* Sobekan tiket: garis putus-putus dengan lubang setengah lingkaran di kedua sisi. */}
      <div aria-hidden className="relative -mx-5 my-4 border-t-2 border-dashed border-white/35 md:-mx-6 md:my-5">
        <span className="absolute -top-[9px] -left-2 size-4 rounded-full bg-page" />
        <span className="absolute -top-[9px] -right-2 size-4 rounded-full bg-page" />
      </div>

      <dl className="grid grid-cols-3 gap-3 text-caption md:grid-cols-1 md:gap-4 md:text-body">
        <div>
          <dt className="text-badge text-primary-soft">{copy.goalForm.ticketCurrency}</dt>
          <Value empty={!currency}>{currency || "—"}</Value>
        </div>
        <div>
          <dt className="text-badge text-primary-soft">{copy.goalForm.ticketDate}</dt>
          <Value empty={!date}>{date ? formatDate(date) : "—"}</Value>
        </div>
        <div>
          <dt className="text-badge text-primary-soft">{copy.goalForm.ticketAmount}</dt>
          <Value empty={!amount || !currency}>{amount && currency ? formatCurrency(amount, currency) : "—"}</Value>
          {estimateIdr !== null && (
            <dd className="mt-0.5 hidden text-caption text-primary-soft md:block">≈ {formatIDR(estimateIdr)}</dd>
          )}
        </div>
      </dl>
    </section>
  );
}
