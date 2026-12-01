import { IconAlertCircle } from "@tabler/icons-react";

/** Pesan error level form (mis. email/password salah, rate limit, server tidak terjangkau). */
export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-lg bg-alert-bg px-3 py-2 text-body text-alert-fg">
      <IconAlertCircle size={18} aria-hidden className="mt-px shrink-0 text-alert" />
      {message}
    </p>
  );
}
