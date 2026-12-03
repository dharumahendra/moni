import { AuthScene } from "@/components/auth/AuthScene";
import { GuestOnly } from "@/components/auth/guards";
import { BrandMark } from "@/components/ui";
import { copy } from "@/lib/copy";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-1 flex-col">
      <AuthScene />
      <header className="px-5 pt-11 md:px-12 md:pt-9">
        <p className="flex items-center gap-2.5">
          <BrandMark variant="inverse" className="size-8 md:size-9" />
          <span className="text-[18px] font-extrabold tracking-wide text-white md:text-[22px]">{copy.appName}</span>
        </p>
      </header>
      <main className="flex flex-1 flex-col items-center px-4 pt-30 pb-10 md:justify-center md:pt-6 md:pb-16">
        <GuestOnly>{children}</GuestOnly>
      </main>
    </div>
  );
}
