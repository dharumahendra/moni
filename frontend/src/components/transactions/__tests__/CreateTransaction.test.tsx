import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateTransaction } from "../CreateTransaction";
import { tokenStore } from "@/lib/api";
import { addDays, todayWIB } from "@/lib/format";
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

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push, prefetch: jest.fn() }) }));

function serve(onCreate: (config: InternalAxiosRequestConfig) => { status: number; data?: unknown }) {
  return mockApi((config) => {
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/categories") return { status: 200, data: { data: { categories: categoriesFixture() } } };
    if (config.url === "/transactions" && config.method === "post") return onCreate(config);
    if (config.url === "/transactions") return { status: 200, data: transactionPage([]) };
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

const created = () => ({ status: 201, data: { data: { transaction: transactionFixture() } } });
const postBody = (calls: InternalAxiosRequestConfig[]) =>
  JSON.parse(calls.find((c) => c.method === "post" && c.url === "/transactions")!.data);

beforeEach(() => {
  push.mockClear();
  tokenStore.set(null);
});

describe("CreateTransaction (slider + grid kategori)", () => {
  it("pengeluaran dengan kategori: badge tipe tampil, body sesuai API", async () => {
    const calls = serve(created);
    renderWithProviders(<CreateTransaction />);

    expect(screen.getByRole("radio", { name: "Pengeluaran" })).toBeChecked();
    expect(screen.getByLabelText("Tanggal")).toHaveValue(todayWIB());

    const amount = screen.getByLabelText("Nominal");
    await userEvent.type(amount, "45000");
    expect(amount).toHaveValue("45.000");

    await userEvent.click(await screen.findByRole("radio", { name: "Kopi/Snack" }));
    const form = screen.getByRole("button", { name: "Simpan transaksi" }).closest("form")!;
    expect(within(form).getByText("Non-esensial")).toBeInTheDocument();
    expect(within(screen.getByRole("complementary", { name: "Pratinjau" })).getByText("Non-esensial")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Deskripsi (opsional)"), "Kopi susu");
    await userEvent.click(screen.getByRole("button", { name: "Simpan transaksi" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/transactions"));
    expect(postBody(calls)).toEqual({
      type: "EXPENSE",
      amount: "45000",
      date: todayWIB(),
      categoryId: "c-kopi",
      description: "Kopi susu",
    });

    // Next menyimpan halaman (Activity): form harus kosong lagi saat "Catat transaksi" dibuka berikutnya.
    expect(screen.getByLabelText("Nominal")).toHaveValue("");
    expect(screen.getByLabelText("Deskripsi (opsional)")).toHaveValue("");
    expect(screen.getByRole("radio", { name: "Tanpa kategori" })).toBeChecked();
  });

  it("pemasukan: grid kategori disembunyikan dan kategori tidak dikirim", async () => {
    const calls = serve(created);
    renderWithProviders(<CreateTransaction />);
    await userEvent.click(await screen.findByRole("radio", { name: "Kopi/Snack" }));
    await userEvent.click(screen.getByRole("radio", { name: "Pemasukan" }));
    expect(screen.queryByRole("group", { name: "Kategori" })).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Nominal"), "5000000");
    await userEvent.click(screen.getByRole("button", { name: "Simpan transaksi" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(postBody(calls)).toEqual({ type: "INCOME", amount: "5000000", date: todayWIB() });
  });

  it("validasi: nominal wajib, tanggal tidak boleh di masa depan", async () => {
    serve(created);
    renderWithProviders(<CreateTransaction />);
    fireEvent.change(screen.getByLabelText("Tanggal"), { target: { value: addDays(todayWIB(), 1) } });
    await userEvent.click(screen.getByRole("button", { name: "Simpan transaksi" }));
    expect(await screen.findByText("Nominal wajib diisi")).toBeInTheDocument();
    expect(screen.getByText("Tanggal tidak boleh di masa depan")).toBeInTheDocument();
    expect(screen.getByLabelText("Nominal")).toHaveAttribute("aria-invalid", "true");
    expect(push).not.toHaveBeenCalled();
  });

  it("UNKNOWN_CATEGORY dari server tampil di bagian kategori", async () => {
    serve(() => ({ status: 400, data: errorBody("UNKNOWN_CATEGORY", "Kategori tidak ditemukan") }));
    renderWithProviders(<CreateTransaction />);
    await userEvent.type(screen.getByLabelText("Nominal"), "10000");
    await userEvent.click(await screen.findByRole("radio", { name: "Hiburan" }));
    await userEvent.click(screen.getByRole("button", { name: "Simpan transaksi" }));
    expect(await screen.findByText("Kategori tidak ditemukan")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
