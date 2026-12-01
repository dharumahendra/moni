"use client";

import { useEffect, useId, useRef } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

type DialogProps = {
  open: boolean;
  /** Dipanggil saat Esc, klik latar, atau tombol tutup. */
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
};

/**
 * Dialog modal memakai `<dialog>` bawaan browser (fokus terkunci di dalam dialog dan Esc ditangani
 * browser). Isi hanya dirender saat terbuka supaya state di dalamnya selalu mulai dari awal.
 */
export function Dialog({ open, onClose, title, description, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "m-auto w-[calc(100%-32px)] max-w-sm rounded-[14px] border border-line bg-surface p-0 text-ink backdrop:bg-ink/40",
        className,
      )}
    >
      {open && (
        <div className="p-6">
          <h2 id={titleId} className="text-h3 font-bold">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="mt-2 text-muted">
              {description}
            </p>
          )}
          {children}
        </div>
      )}
    </dialog>
  );
}

type ConfirmDialogProps = Omit<DialogProps, "onClose" | "children"> & {
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Saat request berjalan: tombol konfirmasi loading dan dialog tidak bisa ditutup. */
  loading?: boolean;
  loadingLabel?: string;
  /** Pesan error dari server, tampil di atas tombol. */
  error?: string | null;
  tone?: "primary" | "danger";
};

/** Dialog konfirmasi dua tombol, mis. "Batalkan target?". */
export function ConfirmDialog({
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  loading = false,
  loadingLabel,
  error,
  tone = "primary",
  ...dialog
}: ConfirmDialogProps) {
  return (
    <Dialog {...dialog} onClose={() => !loading && onCancel()}>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-alert-bg px-3 py-2 text-caption text-alert-fg">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button variant={tone} onClick={onConfirm} loading={loading} loadingLabel={loadingLabel}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
