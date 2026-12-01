import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TransactionsView } from "../TransactionsView";
import { tokenStore } from "@/lib/api";
import { addDays, formatMonth, shiftMonth, todayWIB } from "@/lib/format";
import {
  categoriesFixture,
  errorBody,
  mockApi,
  sessionBody,
  transactionFixture,
  transactionPage,
} from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";
import type { InternalAxiosRequestConfig } from "axios";

jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), prefetch: jest.fn() }) }));

const today = todayWIB();
const yesterday = addDays(today, -1);

function serve(list: (config: InternalAxiosRequestConfig) => { status: number; data?: unknown }) {
  return mockApi((config) => {
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/categories") return { status: 200, data: { data: { categories: categoriesFixture() } } };
    if (config.url === "/transactions") return list(config);
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

const listCalls = (calls: InternalAxiosRequestConfig[]) => calls.filter((c) => c.url === "/transactions");

beforeEach(() => tokenStore.set(null));

describe("TransactionsView", () => {
  it("bulan ini, dikelompokkan per tanggal dengan nominal bertanda", async () => {
    const calls = serve(() => ({
      status: 200,
      data: transactionPage([
        transactionFixture({ date: today }),
        transactionFixture({
          id: "t2",
          date: yesterday,
          type: "INCOME",
          amount: "5000000",
          description: "Gaji",
          categoryId: null,
          category: null,
        }),
      ]),
    }));
    renderWithProviders(<TransactionsView />);

    const todayGroup = await screen.findByRole("region", { name: "Hari ini" });
    const row = within(todayGroup).getByRole("link", { name: /Kopi susu/ });
    expect(row).toHaveAttribute("href", "/transactions/t1/edit");
    expect(within(row).getByText("−Rp 35.000")).toBeInTheDocument();
    expect(within(row).getByText("Non-esensial")).toBeInTheDocument();

    const yesterdayGroup = screen.getByRole("region", { name: "Kemarin" });
    expect(within(yesterdayGroup).getByText("+Rp 5.000.000")).toBeInTheDocument();

    const month = today.slice(0, 7);
    expect(screen.getByText(formatMonth(month))).toBeInTheDocument();
    expect(listCalls(calls)[0].params).toMatchObject({ from: `${month}-01`, page: 1, perPage: 20 });
    expect(screen.getByRole("button", { name: "Bulan berikutnya" })).toBeDisabled();
  });

  it("CSV tanpa kategori ditandai belum dikategorikan", async () => {
    serve(() => ({
      status: 200,
      data: transactionPage([transactionFixture({ categoryId: null, category: null, source: "CSV", description: "TRF QRIS" })]),
    }));
    renderWithProviders(<TransactionsView />);
    const row = await screen.findByRole("link", { name: /TRF QRIS/ });
    expect(within(row).getByText("Belum dikategorikan")).toBeInTheDocument();
    expect(within(row).getByText("CSV")).toBeInTheDocument();
  });

  it("ganti bulan, jenis, dan kategori → filter dikirim ke API", async () => {
    const calls = serve(() => ({ status: 200, data: transactionPage([]) }));
    renderWithProviders(<TransactionsView />);
    await screen.findByText(/Belum ada transaksi di/);

    await userEvent.click(screen.getByRole("button", { name: "Bulan sebelumnya" }));
    const prev = shiftMonth(today.slice(0, 7), -1);
    await screen.findByText(`Belum ada transaksi di ${formatMonth(prev)}.`);

    await userEvent.click(screen.getByRole("tab", { name: "Pengeluaran" }));
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Kategori" }), "c-kopi");
    await waitFor(() =>
      expect(listCalls(calls).at(-1)?.params).toMatchObject({ from: `${prev}-01`, type: "EXPENSE", categoryId: "c-kopi" }),
    );
    expect(await screen.findByText("Tidak ada transaksi yang cocok dengan filter ini.")).toBeInTheDocument();

    // Pemasukan tidak punya kategori: filter kategori disembunyikan dan tidak dikirim.
    await userEvent.click(screen.getByRole("tab", { name: "Pemasukan" }));
    await waitFor(() => expect(listCalls(calls).at(-1)?.params.type).toBe("INCOME"));
    expect(listCalls(calls).at(-1)?.params).not.toHaveProperty("categoryId");
    expect(screen.queryByRole("combobox", { name: "Kategori" })).not.toBeInTheDocument();
  });

  it("muat lebih banyak", async () => {
    serve((config) => {
      const page = config.params.page as number;
      return {
        status: 200,
        data: transactionPage([transactionFixture({ id: `t${page}`, description: `Belanja ${page}`, date: today })], {
          page,
          perPage: 1,
          total: 2,
        }),
      };
    });
    renderWithProviders(<TransactionsView />);
    await screen.findByText("Belanja 1");
    expect(screen.getByText("1 dari 2 transaksi")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Muat lebih banyak" }));
    expect(await screen.findByText("Belanja 2")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Muat lebih banyak" })).not.toBeInTheDocument();
  });

  it("gagal memuat → pesan dan coba lagi", async () => {
    serve(() => ({ status: 500, data: errorBody("INTERNAL_ERROR", "Server bermasalah") }));
    renderWithProviders(<TransactionsView />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Transaksi gagal dimuat. Server bermasalah");
  });
});
