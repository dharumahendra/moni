import { act, renderHook, waitFor } from "@testing-library/react";
import {
  transactionKeys,
  useCategories,
  useCreateTransaction,
  useDeleteTransaction,
  useTransactions,
  useUpdateTransaction,
} from "../useTransactions";
import { tokenStore } from "@/lib/api";
import { categoriesFixture, mockApi, transactionFixture, transactionPage } from "@/test/mockAdapter";
import { createQueryWrapper } from "@/test/queryWrapper";

beforeEach(() => tokenStore.set("token"));

describe("useTransactions", () => {
  it("mengirim filter + paginasi dan memuat halaman berikutnya", async () => {
    const calls = mockApi((config) => {
      const page = config.params.page as number;
      return {
        status: 200,
        data: transactionPage([transactionFixture({ id: `t${page}` })], { page, perPage: 1, total: 2 }),
      };
    });
    const { Wrapper } = createQueryWrapper();
    const filters = { from: "2026-12-01", to: "2026-12-31", type: "EXPENSE" as const };
    const { result } = renderHook(() => useTransactions(filters), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    await act(() => result.current.fetchNextPage());
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(result.current.hasNextPage).toBe(false);
    expect(calls[0].params).toEqual({ ...filters, page: 1, perPage: 20 });
    expect(calls[1].params.page).toBe(2);
  });

  it("kategori dari API", async () => {
    mockApi(() => ({ status: 200, data: { data: { categories: categoriesFixture() } } }));
    const { Wrapper } = createQueryWrapper();
    const { result } = renderHook(() => useCategories(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(4));
  });
});

describe("mutasi transaksi", () => {
  function seedList(queryClient: ReturnType<typeof createQueryWrapper>["queryClient"]) {
    queryClient.setQueryData(transactionKeys.list({}), {
      pages: [transactionPage([transactionFixture(), transactionFixture({ id: "t2", description: "Bus" })])],
      pageParams: [1],
    });
  }
  const listItems = (queryClient: ReturnType<typeof createQueryWrapper>["queryClient"]) =>
    (queryClient.getQueryData(transactionKeys.list({})) as { pages: { data: { transactions: { id: string; description: string }[] } }[] })
      .pages[0].data.transactions;

  it("ubah → item di daftar langsung diganti", async () => {
    mockApi(() => ({ status: 200, data: { data: { transaction: transactionFixture({ description: "Kopi hitam" }) } } }));
    const { Wrapper, queryClient } = createQueryWrapper();
    seedList(queryClient);
    const { result } = renderHook(() => useUpdateTransaction("t1"), { wrapper: Wrapper });
    await act(() => result.current.mutateAsync({ description: "Kopi hitam" }));
    expect(listItems(queryClient).map((t) => t.description)).toEqual(["Kopi hitam", "Bus"]);
  });

  it("hapus → item langsung hilang dari daftar", async () => {
    const calls = mockApi(() => ({ status: 204 }));
    const { Wrapper, queryClient } = createQueryWrapper();
    seedList(queryClient);
    const { result } = renderHook(() => useDeleteTransaction(), { wrapper: Wrapper });
    await act(() => result.current.mutateAsync("t1"));
    expect(calls[0]).toMatchObject({ method: "delete", url: "/transactions/t1" });
    expect(listItems(queryClient).map((t) => t.id)).toEqual(["t2"]);
    const page = (queryClient.getQueryData(transactionKeys.list({})) as { pages: { meta: { total: number } }[] }).pages[0];
    expect(page.meta.total).toBe(1);
  });

  it("buat → daftar (walau sedang tidak tampil) dimuat ulang sebelum selesai", async () => {
    const created = transactionFixture({ id: "t3", description: "Gaji" });
    let saved = false;
    const calls = mockApi((config) => {
      if (config.method === "post") {
        saved = true;
        return { status: 201, data: { data: { transaction: created } } };
      }
      return { status: 200, data: transactionPage(saved ? [created, transactionFixture()] : [transactionFixture()]) };
    });
    const { Wrapper, queryClient } = createQueryWrapper();
    // Halaman daftar pernah dibuka lalu ditinggalkan (query jadi tidak aktif).
    const list = renderHook(() => useTransactions({}), { wrapper: Wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    list.unmount();

    const { result } = renderHook(() => useCreateTransaction(), { wrapper: Wrapper });
    await act(() => result.current.mutateAsync({ date: "2026-12-01", amount: "5000000", type: "INCOME" }));
    expect(calls.map((c) => c.method)).toEqual(["get", "post", "get"]);
    expect(listItems(queryClient).map((t) => t.id)).toEqual(["t3", "t1"]);
  });
});
