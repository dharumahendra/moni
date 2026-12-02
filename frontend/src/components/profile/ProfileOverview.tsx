"use client";

import { useState } from "react";
import Link from "next/link";
import { IconBell, IconChevronRight, IconLogout, IconUpload } from "@tabler/icons-react";
import { FormError } from "@/components/auth/FormError";
import { Avatar } from "@/components/shell/Avatar";
import { Button, Dialog, PasswordInput } from "@/components/ui";
import { CsvHistory } from "@/components/upload/CsvHistory";
import { toApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { formatDate } from "@/lib/format";

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/**
 * Profil (moni-design.pen): kartu akun + Keluar, riwayat unggahan CSV (desktop) / tautan menu (mobile), dan hapus akun.
 * Setelah keluar atau hapus akun, `RequireAuth` mengarahkan ke /login.
 */
export function ProfileOverview() {
  const { user, logout } = useAuth();
  const [pending, setPending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const t = copy.profile;

  if (!user) return null;

  async function handleLogout() {
    setPending(true);
    await logout();
  }

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <section aria-label={user.name} className="relative overflow-hidden rounded-2xl border border-line bg-surface">
        <div aria-hidden className="h-[72px] bg-linear-to-b from-ticket-from to-ticket-to md:h-24" />
        <Avatar
          name={user.name}
          size="lg"
          className="absolute top-9 left-1/2 size-[72px] -translate-x-1/2 border-4 border-surface text-[24px] font-extrabold md:top-14 md:size-20 md:text-[26px]"
        />
        <div className="flex flex-col items-center gap-1.5 px-5 pt-11 pb-5 text-center md:px-6 md:pt-[52px] md:pb-6">
          <p className="max-w-full truncate text-[18px] font-extrabold md:text-[20px]">{user.name}</p>
          <p className="max-w-full truncate text-caption font-medium text-muted md:text-[13px]">{user.email}</p>
          <span className="rounded-full bg-success-bg px-2 py-[3px] text-[11px] font-bold text-success-fg">
            {t.memberSince(formatDate(user.createdAt, { day: undefined }))}
          </span>
          <hr className="my-2.5 w-full border-line max-md:hidden" />
          <Button
            variant="dangerGhost"
            fullWidth
            loading={pending}
            onClick={handleLogout}
            className="mt-2.5 h-11 gap-2 rounded-xl border border-alert font-bold md:mt-0"
          >
            <IconLogout size={16} aria-hidden />
            {t.logout}
          </Button>
        </div>
      </section>

      <div className="flex min-w-0 flex-col gap-4 md:gap-5">
        <CsvHistory
          className="max-md:hidden"
          title={t.historyTitle}
          showSubtitle={false}
          action={
            <Link href="/transactions/upload" className={cn("rounded text-[13px] font-bold text-primary hover:underline", focusRing)}>
              {t.uploadNew}
            </Link>
          }
        />

        <nav aria-label={t.linksLabel} className="overflow-hidden rounded-[14px] border border-line bg-surface md:hidden">
          {[
            { href: "/transactions/upload", label: copy.nav.upload, Icon: IconUpload },
            { href: "/alerts", label: copy.nav.alerts, Icon: IconBell },
          ].map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn("flex items-center gap-3 px-4 py-3.5 text-body font-semibold not-last:border-b not-last:border-line hover:bg-page", focusRing)}
            >
              <Icon size={18} aria-hidden className="text-primary" />
              <span className="flex-1">{label}</span>
              <IconChevronRight size={16} aria-hidden className="text-muted" />
            </Link>
          ))}
        </nav>

        <section
          aria-labelledby="delete-account-title"
          className="flex flex-col gap-2.5 rounded-[14px] border border-alert bg-alert-bg p-5 text-alert-fg md:flex-row md:items-center md:gap-4 md:rounded-2xl md:p-6"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id="delete-account-title" className="text-[15px] font-bold md:text-[16px]">
              {t.deleteTitle}
            </h2>
            <p className="text-caption font-medium md:text-[13px]">
              <span className="md:hidden">{t.deleteBodyShort}</span>
              <span className="max-md:hidden">{t.deleteBody}</span>
            </p>
          </div>
          <Button variant="danger" onClick={() => setDeleting(true)} className="h-[42px] rounded-xl px-5 font-bold max-md:w-full">
            {t.deleteOpen}
          </Button>
        </section>
      </div>

      <Dialog open={deleting} onClose={() => setDeleting(false)} title={t.deleteDialogTitle} description={t.deleteDialogBody}>
        <DeleteAccountForm onCancel={() => setDeleting(false)} />
      </Dialog>
    </div>
  );
}

/** Isi dialog hapus akun; dirender ulang setiap dialog dibuka, jadi password selalu kosong. */
function DeleteAccountForm({ onCancel }: { onCancel: () => void }) {
  const { deleteAccount } = useAuth();
  const t = copy.profile;
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    if (!password) {
      setFieldError(t.passwordRequired);
      return;
    }
    setFieldError(undefined);
    setSubmitting(true);
    try {
      await deleteAccount(password);
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === "INVALID_CREDENTIALS") setFieldError(apiError.message);
      else setFormError(apiError.message);
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="mt-4 flex flex-col gap-4">
      <PasswordInput
        label={t.password}
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldError}
        autoFocus
      />
      <FormError message={formError} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>
          {t.deleteCancel}
        </Button>
        <Button type="submit" variant="danger" loading={submitting} loadingLabel={t.deleting}>
          {t.deleteConfirm}
        </Button>
      </div>
    </form>
  );
}
