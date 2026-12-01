import { GuestOnly } from "@/components/auth/guards";
import { copy } from "@/lib/copy";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="text-center">
        <p className="text-[28px] leading-none font-extrabold tracking-tight text-primary">{copy.appName}</p>
        <p className="mt-2 text-caption text-muted">{copy.auth.tagline}</p>
      </div>
      <GuestOnly>{children}</GuestOnly>
    </main>
  );
}
