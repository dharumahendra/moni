import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileOverview } from "../ProfileOverview";
import { tokenStore } from "@/lib/api";
import { mockApi, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";

beforeEach(() => tokenStore.set(null));

describe("ProfileOverview", () => {
  it("menampilkan nama, email, dan inisial", async () => {
    mockApi(() => ({ status: 200, data: sessionBody() }));
    renderWithProviders(<ProfileOverview />);
    expect(await screen.findByText("Budi")).toBeInTheDocument();
    expect(screen.getByText("budi@contoh.com")).toBeInTheDocument();
    expect(screen.getByText("B")).toBeInTheDocument();
  });

  it("Keluar memanggil /auth/logout dan menghapus sesi", async () => {
    const urls: string[] = [];
    mockApi((config) => {
      urls.push(config.url ?? "");
      return config.url === "/auth/logout" ? { status: 204 } : { status: 200, data: sessionBody() };
    });
    renderWithProviders(<ProfileOverview />);
    await userEvent.click(await screen.findByRole("button", { name: "Keluar" }));
    await waitFor(() => expect(urls).toContain("/auth/logout"));
    await waitFor(() => expect(tokenStore.get()).toBeNull());
  });
});
