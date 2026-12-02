import { screen, within } from "@testing-library/react";
import { AppShell } from "../AppShell";
import { tokenStore } from "@/lib/api";
import { mockApi, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";

let pathname = "/dashboard";
jest.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), prefetch: jest.fn() }),
}));

beforeEach(() => {
  tokenStore.set(null);
  mockApi(() => ({ status: 200, data: sessionBody() }));
});

async function renderShell(path: string) {
  pathname = path;
  renderWithProviders(<AppShell>isi halaman</AppShell>);
  // Tunggu sesi dipulihkan (avatar memakai nama user).
  await screen.findAllByRole("link", { name: /^Profil .+/ });
}

describe("AppShell", () => {
  it("sidebar punya 6 menu berkelompok, bottom nav 4 menu", async () => {
    await renderShell("/dashboard");
    const navs = screen.getAllByRole("navigation", { name: "Navigasi utama" });
    expect(navs).toHaveLength(2);
    const [sidebar, bottom] = navs;
    expect(within(sidebar).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Dashboard",
      "Transaksi",
      "Target",
      "Unggah CSV",
      "Peringatan",
      "Profil",
    ]);
    expect(within(bottom).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Dashboard",
      "Transaksi",
      "Target",
      "Profil",
    ]);
  });

  it("menandai menu aktif yang paling spesifik dan memberi judul halaman", async () => {
    await renderShell("/transactions/upload");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Unggah CSV");
    const [sidebar, bottom] = screen.getAllByRole("navigation", { name: "Navigasi utama" });
    expect(within(sidebar).getByRole("link", { current: "page" })).toHaveTextContent("Unggah CSV");
    expect(within(sidebar).getByRole("link", { name: "Transaksi" })).not.toHaveAttribute("aria-current");
    expect(within(bottom).getByRole("link", { current: "page" })).toHaveTextContent("Transaksi");
  });

  it("dashboard menyapa dengan nama depan", async () => {
    await renderShell("/dashboard");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Selamat datang kembali, \S+!$/);
  });

  it("profil di header menuju Profil dan menampilkan inisial", async () => {
    await renderShell("/goals");
    const [profile] = screen.getAllByRole("link", { name: /^Profil .+/ });
    expect(profile).toHaveAttribute("href", "/profile");
    expect(profile).toHaveTextContent(/^[A-Z?]{1,2}/);
  });

  it("lonceng menuju Peringatan", async () => {
    await renderShell("/alerts");
    const bell = screen.getByRole("link", { name: "Lihat peringatan" });
    expect(bell).toHaveAttribute("href", "/alerts");
  });

  it("menyediakan tautan lewati ke konten", async () => {
    await renderShell("/dashboard");
    expect(screen.getByRole("link", { name: "Lewati ke konten" })).toHaveAttribute("href", "#konten");
    expect(screen.getByRole("main")).toHaveTextContent("isi halaman");
  });
});
