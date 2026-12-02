"use client";

import { useState } from "react";
import { IconFileSpreadsheet, IconTrash } from "@tabler/icons-react";
import { Badge, Button, ConfirmDialog, type BadgeTone } from "@/components/ui";
import { useCsvUploads, useDeleteCsvUpload } from "@/hooks/useCsvUploads";
import { toApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { formatDate } from "@/lib/format";
import type { CsvUpload, CsvUploadStatus } from "@/types/api";

const statusTone: Record<CsvUploadStatus, BadgeTone> = {
  PROCESSING: "warning",
  COMPLETED: "success",
  FAILED: "alert",
};

/** Riwayat unggahan CSV + hapus file beserta transaksinya (`DELETE /csv-uploads/:id`). */
export function CsvHistory({
  className,
  title = copy.upload.historyTitle,
  action,
  showSubtitle = true,
}: {
  className?: string;
  title?: string;
  /** Tautan di kanan judul, mis. "Unggah baru" di Profil. */
  action?: React.ReactNode;
  showSubtitle?: boolean;
}) {
  const t = copy.upload;
  const uploads = useCsvUploads();
  const deleteUpload = useDeleteCsvUpload();
  const [toDelete, setToDelete] = useState<CsvUpload | null>(null);

  function close() {
    setToDelete(null);
    deleteUpload.reset();
  }

  return (
    <section aria-labelledby="csv-history-title" className={cn("rounded-2xl border border-line bg-surface p-5 md:p-6", className)}>
      <div className="flex items-center gap-3">
        <h2 id="csv-history-title" className="flex-1 text-[15px] font-bold md:text-[16px]">
          {title}
        </h2>
        {action}
      </div>
      {showSubtitle && <p className="mt-0.5 text-caption font-medium text-muted max-md:hidden">{t.historySubtitle}</p>}

      <div className="mt-3 border-t border-line">
        {uploads.isPending ? (
          <div role="status" className="flex flex-col gap-3 py-3">
            <span className="sr-only">{copy.goals.loading}</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-xl bg-neutral-bg" />
            ))}
          </div>
        ) : uploads.isError ? (
          <div className="flex items-center gap-3 py-4">
            <p role="alert" className="flex-1 text-caption text-alert-fg">
              {t.historyError}
            </p>
            <Button variant="secondary" size="sm" onClick={() => uploads.refetch()}>
              {copy.retry}
            </Button>
          </div>
        ) : uploads.data.length === 0 ? (
          <p className="py-4 text-caption text-muted">{t.historyEmpty}</p>
        ) : (
          <ul className="divide-y divide-line">
            {uploads.data.map((upload) => (
              <li key={upload.id} className="flex items-center gap-3 py-2.5">
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-bg text-primary md:size-[38px]">
                  <IconFileSpreadsheet size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-bold md:text-[13px]" title={upload.fileName}>
                    {upload.fileName}
                  </p>
                  <p className="truncate text-[11px] font-medium text-muted">
                    {t.historyMeta(formatDate(upload.uploadedAt), upload.transactionCount)}
                  </p>
                </div>
                <Badge tone={statusTone[upload.status]} className="text-[11px] font-bold">
                  {t.status[upload.status]}
                </Badge>
                <button
                  type="button"
                  onClick={() => setToDelete(upload)}
                  aria-label={t.deleteLabel(upload.fileName)}
                  className="-mr-1.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-alert-bg hover:text-alert focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <IconTrash size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title={toDelete ? t.deleteTitle(toDelete.fileName) : ""}
        description={t.deleteDescription}
        confirmLabel={t.deleteConfirm}
        cancelLabel={t.deleteBack}
        loading={deleteUpload.isPending}
        loadingLabel={t.deleting}
        error={deleteUpload.error ? toApiError(deleteUpload.error).message : null}
        tone="danger"
        onConfirm={() => toDelete && deleteUpload.mutate(toDelete.id, { onSuccess: close })}
        onCancel={close}
      />
    </section>
  );
}
