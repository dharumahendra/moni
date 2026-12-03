"use client";

import { type InfiniteData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request, requestPage } from "@/lib/api";
import type { Category, PageMeta, Transaction, TransactionFilters, TransactionInput } from "@/types/api";

import { dashboardKeys } from "./queryKeys";

export const PER_PAGE = 20;

export const transactionKeys = {
  all: ["transactions"] as const,
  lists: ["transactions", "list"] as const,
  list: (filters: TransactionFilters) => ["transactions", "list", filters] as const,
  detail: (id: string) => ["transactions", "detail", id] as const,
};

type TransactionPage = { data: { transactions: Transaction[] }; meta: PageMeta };
type TransactionPages = InfiniteData<TransactionPage, number>;

/** Kategori standar (sama untuk semua user, jarang berubah). */
export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await request<{ categories: Category[] }>({ url: "/categories" })).categories,
    staleTime: 24 * 60 * 60 * 1000,
  });
}

/** Daftar transaksi per halaman (urut tanggal terbaru) dengan "muat lebih banyak". */
export function useTransactions(filters: TransactionFilters) {
  return useInfiniteQuery({
    queryKey: transactionKeys.list(filters),
    queryFn: ({ pageParam }) =>
      requestPage<{ transactions: Transaction[] }>({
        url: "/transactions",
        params: { ...filters, page: pageParam, perPage: PER_PAGE },
      }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page * last.meta.perPage < last.meta.total ? last.meta.page + 1 : undefined),
  });
}

export function useTransaction(id: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: transactionKeys.detail(id),
    enabled,
    queryFn: async () => (await request<{ transaction: Transaction }>({ url: `/transactions/${id}` })).transaction,
  });
}

/** Ubah isi semua daftar transaksi di cache; `meta.total` ikut disesuaikan kalau jumlah item berubah. */
function useEditCachedLists() {
  const queryClient = useQueryClient();
  return (edit: (items: Transaction[]) => Transaction[]) =>
    queryClient.setQueriesData<TransactionPages>({ queryKey: transactionKeys.lists }, (data) => {
      if (!data) return data;
      const pages = data.pages.map((page) => ({ ...page, data: { transactions: edit(page.data.transactions) } }));
      const removed = data.pages.reduce((n, page, i) => n + page.data.transactions.length - pages[i].data.transactions.length, 0);
      return {
        ...data,
        pages: pages.map((page) => ({ ...page, meta: { ...page.meta, total: page.meta.total - removed } })),
      };
    });
}

/**
 * Buat transaksi: posisinya di daftar bergantung pada tanggal dan filter, jadi daftar dimuat ulang (termasuk
 * yang sedang tidak tampil) sebelum mutasi dianggap selesai. Dengan begitu daftar sudah benar saat user kembali.
 */
export function useCreateTransaction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: TransactionInput) =>
      (await request<{ transaction: Transaction }>({ url: "/transactions", method: "POST", data: input })).transaction,
    onSuccess: (transaction) => {
      queryClient.setQueryData(transactionKeys.detail(transaction.id), transaction);
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      return queryClient.invalidateQueries({ queryKey: transactionKeys.lists, refetchType: "all" });
    },
  });
}

/** PUT parsial. Item di daftar langsung diganti dari respons, lalu daftar dimuat ulang di latar belakang. */
export function useUpdateTransaction(id: string) {
  const queryClient = useQueryClient();
  const editLists = useEditCachedLists();
  return useMutation({
    mutationFn: async (changes: Partial<TransactionInput>) =>
      (await request<{ transaction: Transaction }>({ url: `/transactions/${id}`, method: "PUT", data: changes }))
        .transaction,
    onSuccess: (transaction) => {
      queryClient.setQueryData(transactionKeys.detail(transaction.id), transaction);
      editLists((items) => items.map((item) => (item.id === transaction.id ? transaction : item)));
      void queryClient.invalidateQueries({ queryKey: transactionKeys.lists });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

/** Hapus permanen. Item langsung hilang dari daftar. */
export function useDeleteTransaction() {
  const queryClient = useQueryClient();
  const editLists = useEditCachedLists();
  return useMutation({
    mutationFn: (id: string) => request<void>({ url: `/transactions/${id}`, method: "DELETE" }),
    onSuccess: (_, id) => {
      editLists((items) => items.filter((item) => item.id !== id));
      queryClient.removeQueries({ queryKey: transactionKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: transactionKeys.lists });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
