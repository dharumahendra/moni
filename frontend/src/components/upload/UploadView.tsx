"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { IconCloudUpload, IconFileSpreadsheet, IconX } from "@tabler/icons-react";
import { Button, buttonClass } from "@/components/ui";
import { MAX_CSV_BYTES, useUploadCsv } from "@/hooks/useCsvUploads";
import { toApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { copy } from "@/lib/copy";
import { formatNumber } from "@/lib/format";
import type { CsvUploadResult } from "@/types/api";
import { CsvHistory } from "./CsvHistory";

const MAX_LABEL = `${MAX_CSV_BYTES / 1024 / 1024} MB`;

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${formatNumber(Math.max(1, Math.round(bytes / 1024)))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

/** Validasi di browser sebelum dikirim; backend tetap memvalidasi ulang. */
function checkFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith(".csv")) return copy.upload.notCsv;
  if (file.size > MAX_CSV_BYTES) return copy.upload.tooLarge(MAX_LABEL);
  return null;
}

/** Pesan error unggah: teks lokal untuk kode yang dikenal, selain itu pesan server (sudah berbahasa Indonesia). */
function uploadErrorMessage(error: unknown): { message: string; headers?: string } {
  const apiError = toApiError(error);
  const message = copy.upload.errors[apiError.code] ?? apiError.message;
  const details = apiError.details as { headers?: unknown } | undefined;
  const headers = apiError.code === "INVALID_CSV_HEADER" && Array.isArray(details?.headers) ? details.headers.join(", ") : undefined;
  return { message, headers };
}

/** Halaman Unggah CSV (FR-4): pilih/tarik file, unggah, ringkasan hasil, dan riwayat unggahan. */
export function UploadView() {
  const t = copy.upload;
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [result, setResult] = useState<CsvUploadResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const upload = useUploadCsv();

  function choose(next: File | undefined) {
    if (!next) return;
    upload.reset();
    setResult(null);
    const problem = checkFile(next);
    setClientError(problem);
    setFile(problem ? null : next);
  }

  function clear() {
    setFile(null);
    setClientError(null);
    upload.reset();
    if (inputRef.current) inputRef.current.value = "";
  }

  function submit() {
    if (!file) return;
    upload.mutate(file, {
      onSuccess: (data) => {
        setResult(data);
        setFile(null);
        if (inputRef.current) inputRef.current.value = "";
      },
    });
  }

  const serverError = upload.error ? uploadErrorMessage(upload.error) : null;

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex min-w-0 flex-col gap-4 md:gap-5">
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            choose(event.dataTransfer.files[0]);
          }}
          className={cn(
            "flex h-[220px] flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-primary bg-surface px-5 text-center transition-colors md:h-[300px] md:gap-3",
            dragging && "bg-primary-bg",
          )}
        >
          <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-primary-bg text-primary md:size-16">
            <IconCloudUpload size={28} />
          </span>
          <p className="text-[16px] font-extrabold md:text-[18px]">
            <span className="md:hidden">{t.dropTitleMobile}</span>
            <span className="max-md:hidden">{t.dropTitle}</span>
          </p>
          <p className="text-caption font-medium text-muted md:text-[13px]">
            <span className="md:hidden">{t.dropHintMobile(MAX_LABEL)}</span>
            <span className="max-md:hidden">{t.dropHint(MAX_LABEL)}</span>
          </p>
          <label htmlFor={inputId} className="sr-only">
            {t.inputLabel}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => choose(event.target.files?.[0])}
          />
          <Button className="h-10 rounded-xl px-5 font-bold md:h-[42px]" onClick={() => inputRef.current?.click()}>
            {t.pick}
          </Button>
        </div>

        {clientError && (
          <p role="alert" className="rounded-xl border border-alert bg-alert-bg px-4 py-3 text-caption font-medium text-alert-fg">
            {clientError}
          </p>
        )}

        {file && (
          <section aria-label={t.selectedLabel} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span aria-hidden className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-primary-bg text-primary">
                <IconFileSpreadsheet size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold">{file.name}</p>
                <p className="text-[11px] font-medium text-muted">{formatSize(file.size)}</p>
              </div>
              <button
                type="button"
                onClick={clear}
                disabled={upload.isPending}
                aria-label={t.remove(file.name)}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-page focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
              >
                <IconX size={16} aria-hidden />
              </button>
            </div>
            <Button onClick={submit} loading={upload.isPending} loadingLabel={t.uploading} className="h-[42px] rounded-xl px-6 font-bold">
              {t.submit}
            </Button>
          </section>
        )}

        {serverError && (
          <div role="alert" className="rounded-xl border border-alert bg-alert-bg px-4 py-3 text-caption font-medium text-alert-fg">
            <p>{serverError.message}</p>
            {serverError.headers && <p className="mt-1 font-normal">{t.headersRead(serverError.headers)}</p>}
          </div>
        )}

        <div aria-live="polite" className="empty:hidden">
          {result && <UploadResult result={result} onAgain={() => setResult(null)} />}
        </div>

        <ol aria-label={t.stepsLabel} className="grid gap-3 max-md:hidden md:grid-cols-3 md:gap-4">
          {t.steps.map((step, index) => (
            <li key={step.title} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-5">
              <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-primary text-[13px] font-extrabold text-white">
                {index + 1}
              </span>
              <p className="text-body font-bold">{step.title}</p>
              <p className="text-caption font-medium text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
        <p className="text-caption text-muted">{t.formatHelp}</p>
      </div>

      <CsvHistory />
    </div>
  );
}

function UploadResult({ result, onAgain }: { result: CsvUploadResult; onAgain: () => void }) {
  const t = copy.upload;
  const stats = [
    { label: t.result.inserted, value: result.inserted },
    { label: t.result.categorized, value: result.categorized },
    { label: t.result.uncategorized, value: result.uncategorized },
    { label: t.result.skipped, value: result.skipped },
  ];
  return (
    <section aria-labelledby="csv-result-title" className="flex flex-col gap-4 rounded-2xl border border-success bg-surface p-5">
      <h2 id="csv-result-title" className="text-body font-bold break-words">
        {t.resultTitle(result.fileName)}
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-xl bg-page px-3 py-2.5">
            <dt className="text-[11px] font-semibold text-muted">{stat.label}</dt>
            <dd className="text-[20px] font-extrabold">{formatNumber(stat.value)}</dd>
          </div>
        ))}
      </dl>
      {result.errors.length > 0 && (
        <details className="rounded-xl bg-warning-bg px-4 py-3 text-caption text-warning-fg">
          <summary className="cursor-pointer font-bold">{t.rowErrorsTitle(result.errors.length)}</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-4">
            {result.errors.map((error, index) => (
              <li key={index}>{t.rowError(error.row ?? error.line, error.message)}</li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href="/transactions" className={buttonClass({ className: "h-[42px] rounded-xl font-bold" })}>
          {t.viewTransactions}
        </Link>
        <Button variant="ghost" onClick={onAgain} className="h-[42px] rounded-xl font-bold">
          {t.uploadAnother}
        </Button>
      </div>
    </section>
  );
}
