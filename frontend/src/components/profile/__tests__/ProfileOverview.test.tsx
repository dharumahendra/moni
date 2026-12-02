import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileOverview } from "../ProfileOverview";
import { tokenStore } from "@/lib/api";
import { errorBody, mockApi, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";
import type { InternalAxiosRequestConfig } from "axios";

jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), prefetch: jest.fn() }) }));

const uploads = [
  { id: "u1", fileName: "mutasi_nov.csv", status: "COMPLETED", uploadedAt: "2026-11-28T03:00:00.000Z", transactionCount: 42 },
];

function serve(extra: (config: InternalAxiosRequestConfig) => { status: number; data?: unknown } | undefined = () => undefined) {
  return mockApi((config) => {
    const handled = extra(config);
    if (handled) return handled;
    if (config.url === "/csv-uploads") return { status: 200, data: { data: { uploads }, meta: { page: 1, perPage: 20, total: 1 } } };
    return { status: 200, data: sessionBody() };
  });
}

beforeEach(() => tokenStore.set(null));

describe("ProfileOverview", () => {
  it("menampilkan nama, email, inisial, tanggal bergabung, dan riwayat CSV", async () => {
    serve();
    renderWithProviders(<ProfileOverview />);
    expect(await screen.findByText("Budi")).toBeInTheDocument();
    expect(screen.getByText("budi@contoh.com")).toBeInTheDocument();
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.getByText("Anggota sejak Des 2026")).toBeInTheDocument();
    const history = within(screen.getByRole("region", { name: "Riwayat unggahan CSV" }));
    expect(await history.findByText("mutasi_nov.csv")).toBeInTheDocument();
    expect(history.getByRole("link", { name: "Unggah baru" })).toHaveAttribute("href", "/transactions/upload");
  });

  it("Keluar memanggil /auth/logout dan menghapus sesi", async () => {
    const calls = serve((config) => (config.url === "/auth/logout" ? { status: 204 } : undefined));
    renderWithProviders(<ProfileOverview />);
    await userEvent.click(await screen.findByRole("button", { name: "Keluar" }));
    await waitFor(() => expect(calls.some((c) => c.url === "/auth/logout")).toBe(true));
    await waitFor(() => expect(tokenStore.get()).toBeNull());
  });

  it("hapus akun: password wajib, password salah ditampilkan, lalu DELETE /auth/me dan keluar", async () => {
    let attempts = 0;
    const calls = serve((config) => {
      if (config.url !== "/auth/me" || config.method !== "delete") return undefined;
      attempts += 1;
      return attempts === 1 ? { status: 401, data: errorBody("INVALID_CREDENTIALS", "Password salah") } : { status: 204 };
    });
    renderWithProviders(<ProfileOverview />);
    await userEvent.click(await screen.findByRole("button", { name: "Hapus akun" }));
    const dialog = within(screen.getByRole("dialog", { name: "Hapus akun secara permanen?" }));
    const confirm = dialog.getByRole("button", { name: "Hapus akun permanen" });

    await userEvent.click(confirm);
    expect(dialog.getByText("Password wajib diisi untuk menghapus akun")).toBeInTheDocument();

    await userEvent.type(dialog.getByLabelText("Password"), "salah");
    await userEvent.click(confirm);
    expect(await dialog.findByText("Password salah")).toBeInTheDocument();

    await userEvent.clear(dialog.getByLabelText("Password"));
    await userEvent.type(dialog.getByLabelText("Password"), "benar123");
    await userEvent.click(confirm);
    await waitFor(() => expect(tokenStore.get()).toBeNull());
    const deletes = calls.filter((c) => c.url === "/auth/me" && c.method === "delete");
    expect(JSON.parse(deletes[1].data)).toEqual({ password: "benar123" });
  });
});
