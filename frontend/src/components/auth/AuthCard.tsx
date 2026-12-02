"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconPlane } from "@tabler/icons-react";
import { copy } from "@/lib/copy";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";

type Mode = "login" | "register";

const t = copy.auth.ticket;

function TicketHeader({ code }: { code: string }) {
  return (
    <div role="img" aria-label={t.label} className="flex flex-col gap-3.5 px-6 pt-6 pb-5 sm:px-8">
      <div className="flex items-center text-[11px]">
        <span className="flex-1 font-bold tracking-[0.15em] text-primary uppercase">{t.kicker}</span>
        <span className="font-semibold tracking-wider text-muted">{code}</span>
      </div>
      <div className="flex items-center gap-3.5">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-semibold tracking-wider text-muted uppercase">{t.from}</span>
          <span className="text-[28px] leading-none font-extrabold tracking-tight text-primary-deep">{t.origin}</span>
        </div>
        <div className="flex flex-1 items-center gap-2 pt-4 text-primary">
          <span className="h-0.5 flex-1 border-t-2 border-dashed border-[#a9c8ec]" />
          <IconPlane size={20} />
          <span className="h-0.5 flex-1 border-t-2 border-dashed border-[#a9c8ec]" />
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-[11px] font-semibold tracking-wider text-muted uppercase">{t.to}</span>
          <span className="text-[28px] leading-none font-extrabold tracking-tight text-primary-deep">{t.destination}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Kartu "boarding pass" Masuk/Daftar (moni-design.pen). Tautan pindah mode memakai `router.replace` supaya
 * `?next=` tetap terbawa.
 */
export function AuthCard({ mode }: { mode: Mode }) {
  const router = useRouter();
  const isLogin = mode === "login";
  const other: Mode = isLogin ? "register" : "login";

  function switchMode(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    router.replace(`/${other}${window.location.search}`);
  }

  return (
    <div className="w-full max-w-[420px] overflow-hidden rounded-3xl border border-white/80 bg-linear-to-b from-[#e8f4fd] to-surface to-32% shadow-[0_24px_60px_rgba(11,61,145,0.18)]">
      <TicketHeader code={isLogin ? t.loginCode : t.registerCode} />
      <div aria-hidden className="relative h-0.5">
        <span className="absolute inset-x-0 top-0 border-t-2 border-dashed border-line" />
      </div>
      <div className="flex flex-col gap-4 px-6 pt-6 pb-8 sm:px-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[24px] leading-tight font-extrabold tracking-tight text-ink">
            {isLogin ? copy.auth.loginTitle : copy.auth.registerTitle}
          </h1>
          <p className="text-body text-muted">{isLogin ? copy.auth.loginSubtitle : copy.auth.registerSubtitle}</p>
        </div>
        {isLogin ? <LoginForm /> : <RegisterForm />}
        <p className="text-center text-[13px] text-muted">
          {isLogin ? copy.auth.toRegisterText : copy.auth.toLoginText}{" "}
          <Link
            href={`/${other}`}
            onClick={switchMode}
            className="rounded font-bold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {isLogin ? copy.auth.toRegisterLink : copy.auth.toLoginLink}
          </Link>
        </p>
      </div>
    </div>
  );
}
