"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request, requestPage } from "@/lib/api";
import type { CsvUpload, CsvUploadResult } from "@/types/api";
import { csvKeys, dashboardKeys } from "./queryKeys";
import { transactionKeys } from "./useTransactions";

/** Batas ukuran file di backend (CSV_UPLOAD_MAX_BYTES, default 2 MB). */
export const MAX_CSV_BYTES = 2 * 1024 * 1024;

export function useCsvUploads() {
  return useQuery({
    queryKey: csvKeys.all,
    queryFn: async () => (await requestPage<{ uploads: CsvUpload[] }>({ url: "/csv-uploads", params: { perPage: 20 } })).data.uploads,
  });
}

/** Transaksi, saldo, dan dashboard berubah setelah unggah atau hapus. */
function useRefreshAfterCsv() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: csvKeys.all }),
      queryClient.invalidateQueries({ queryKey: transactionKeys.all, refetchType: "all" }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
    ]);
}

export function useUploadCsv() {
  const refresh = useRefreshAfterCsv();
  return useMutation({
    mutationFn: (file: File) => {
      const data = new FormData();
      data.append("file", file);
      return request<CsvUploadResult>({ url: "/transactions/upload-csv", method: "POST", data });
    },
    onSuccess: refresh,
  });
}

export function useDeleteCsvUpload() {
  const refresh = useRefreshAfterCsv();
  return useMutation({
    mutationFn: (id: string) => request<void>({ url: `/csv-uploads/${id}`, method: "DELETE" }),
    onSuccess: refresh,
  });
}
