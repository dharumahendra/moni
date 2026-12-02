import Link from "next/link";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { initials } from "./nav";

type AvatarProps = { name: string; size?: "sm" | "lg"; className?: string };

/** Lingkaran inisial nama. */
export function Avatar({ name, size = "sm", className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-secondary font-bold text-white",
        size === "sm" ? "size-9 text-caption" : "size-14 text-h3",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

/** Avatar di header, menuju halaman Profil. */
export function AvatarLink({ name }: { name: string }) {
  return (
    <Link
      href="/profile"
      aria-label={copy.nav.avatarLabel(name)}
      className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
    >
      <Avatar name={name} />
    </Link>
  );
}
