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
  it("menampilkan 4 menu di sidebar dan bottom nav", async () => {
    await renderShell("/dashboard");
    const navs = screen.getAllByRole("navigation", { name: "Navigasi utama" });
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      const labels = within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent);
      expect(labels).toEqual(["Dashboard", "Transaksi", "Target", "Profil"]);
    }
  });

  it("menandai menu aktif (termasuk sub-halaman) dan memberi judul halaman", async () => {
    await renderShell("/transactions/upload");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Transaksi");
    for (const nav of screen.getAllByRole("navigation", { name: "Navigasi utama" })) {
      expect(within(nav).getByRole("link", { current: "page" })).toHaveTextContent("Transaksi");
      expect(within(nav).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
    }
  });

  it("avatar berisi inisial dan menuju Profil", async () => {
    await renderShell("/goals");
    const [avatar] = screen.getAllByRole("link", { name: /^Profil .+/ });
    expect(avatar).toHaveAttribute("href", "/profile");
    expect(avatar).toHaveTextContent(/^[A-Z?]{1,2}$/);
  });

  it("menyediakan tautan lewati ke konten", async () => {
    await renderShell("/dashboard");
    expect(screen.getByRole("link", { name: "Lewati ke konten" })).toHaveAttribute("href", "#konten");
    expect(screen.getByRole("main")).toHaveTextContent("isi halaman");
  });
});
