import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EditTransaction } from "../EditTransaction";
import { tokenStore } from "@/lib/api";
import { categoriesFixture, errorBody, mockApi, sessionBody, transactionFixture, transactionPage } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";
import type { InternalAxiosRequestConfig } from "axios";

const push = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push, prefetch: jest.fn() }),
  useParams: () => ({ id: "t1" }),
}));

type Reply = { status: number; data?: unknown };

function serve(detail: Reply, write?: (config: InternalAxiosRequestConfig) => Reply) {
  return mockApi((config) => {
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/categories") return { status: 200, data: { data: { categories: categoriesFixture() } } };
    if (config.url === "/transactions") return { status: 200, data: transactionPage([]) };
    if (config.url === "/transactions/t1" && config.method !== "get" && write) return write(config);
    if (config.url === "/transactions/t1") return detail;
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

const detail = (overrides = {}) => ({ status: 200, data: { data: { transaction: transactionFixture(overrides) } } });

beforeEach(() => {
  push.mockClear();
  tokenStore.set(null);
});

describe("EditTransaction", () => {
  it("terisi dari data; hanya field yang berubah yang dikirim", async () => {
    const calls = serve(detail(), () => detail({ categoryId: "c-hibur" }));
    renderWithProviders(<EditTransaction />);
    expect(await screen.findByLabelText("Nominal")).toHaveValue("35.000");
    expect(await screen.findByRole("radio", { name: "Kopi/Snack" })).toBeChecked();

    await userEvent.click(screen.getByRole("radio", { name: "Hiburan" }));
    await userEvent.click(screen.getByRole("button", { name: "Simpan perubahan" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/transactions"));
    const put = calls.find((c) => c.method === "put")!;
    expect(JSON.parse(put.data)).toEqual({ categoryId: "c-hibur" });
  });

  it("transaksi CSV: jenis, nominal, tanggal dikunci", async () => {
    serve(detail({ source: "CSV", categoryId: null, category: null }));
    renderWithProviders(<EditTransaction />);
    expect(await screen.findByText(/hanya kategori dan deskripsi yang bisa diubah/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Pemasukan" })).toBeDisabled();
    expect(screen.getByLabelText("Nominal")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("Tanggal")).toHaveAttribute("readonly");
    expect(await screen.findByRole("radio", { name: "Hiburan" })).toBeEnabled();
  });

  it("hapus lewat dialog konfirmasi → DELETE lalu ke daftar", async () => {
    const calls = serve(detail(), () => ({ status: 204 }));
    renderWithProviders(<EditTransaction />);
    await userEvent.click(await screen.findByRole("button", { name: "Hapus transaksi" }));
    const dialog = screen.getByRole("dialog", { name: "Hapus transaksi ini?" });
    expect(dialog).toHaveAccessibleDescription(/"Kopi susu" \(−Rp 35\.000\) akan dihapus permanen/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Hapus" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/transactions"));
    expect(calls.some((c) => c.method === "delete")).toBe(true);
    // Halaman tetap ter-mount setelah push (Activity): detail yang sudah dihapus tidak diambil lagi (404).
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls.filter((c) => c.url === "/transactions/t1" && c.method === "get")).toHaveLength(1);
  });

  it("tidak ditemukan → pesan 404", async () => {
    serve({ status: 404, data: errorBody("NOT_FOUND", "Transaksi tidak ditemukan") });
    renderWithProviders(<EditTransaction />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Transaksi tidak ditemukan.");
  });
});
