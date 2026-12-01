"use client";

import { useRouter } from "next/navigation";
import { SegmentedTabs } from "@/components/ui";
import { copy } from "@/lib/copy";
import { LoginForm } from "./LoginForm";
import { RegisterForm } from "./RegisterForm";

type Mode = "login" | "register";

/** Kartu auth dengan tab Masuk/Daftar (Issue 3). Pindah tab = pindah route, `?next=` tetap dibawa. */
export function AuthCard({ mode }: { mode: Mode }) {
  const router = useRouter();
  const isLogin = mode === "login";

  function switchTo(next: Mode) {
    if (next === mode) return;
    router.replace(`/${next}${window.location.search}`);
  }

  return (
    <div className="w-full max-w-[380px] rounded-[14px] border border-line bg-surface p-6 sm:p-7">
      <SegmentedTabs
        label={copy.auth.tabsLabel}
        value={mode}
        onChange={switchTo}
        options={[
          { value: "login", label: copy.auth.loginTab },
          { value: "register", label: copy.auth.registerTab },
        ]}
      />
      <div className="mt-6 mb-5">
        <h1 className="text-h1 text-ink">{isLogin ? copy.auth.loginTitle : copy.auth.registerTitle}</h1>
        <p className="mt-1 text-muted">{isLogin ? copy.auth.loginSubtitle : copy.auth.registerSubtitle}</p>
      </div>
      {isLogin ? <LoginForm /> : <RegisterForm />}
    </div>
  );
}
