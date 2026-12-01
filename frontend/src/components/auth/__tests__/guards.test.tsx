import { screen, waitFor } from "@testing-library/react";
import { GuestOnly, RequireAuth } from "../guards";
import userEvent from "@testing-library/user-event";
import { tokenStore } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorBody, mockApi, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";

const replace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: jest.fn() }) }));

function LogoutButton() {
  const { logout } = useAuth();
  return <button onClick={() => logout()}>keluar</button>;
}

beforeEach(() => {
  replace.mockClear();
  tokenStore.set(null);
  window.history.replaceState(null, "", "/");
});

describe("RequireAuth", () => {
  it("belum login → ke /login dengan next", async () => {
    window.history.replaceState(null, "", "/goals?status=ACTIVE");
    mockApi(() => ({ status: 401, data: errorBody("UNAUTHORIZED", "x") }));
    renderWithProviders(<RequireAuth>rahasia</RequireAuth>);
    expect(screen.getByRole("status")).toHaveTextContent("Memuat");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login?next=%2Fgoals%3Fstatus%3DACTIVE"));
    expect(screen.queryByText("rahasia")).not.toBeInTheDocument();
  });

  it("dari / atau /dashboard → /login tanpa next", async () => {
    window.history.replaceState(null, "", "/dashboard");
    mockApi(() => ({ status: 401, data: errorBody("UNAUTHORIZED", "x") }));
    renderWithProviders(<RequireAuth>rahasia</RequireAuth>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it("setelah Keluar → /login tanpa next", async () => {
    window.history.replaceState(null, "", "/profile");
    mockApi((config) => (config.url === "/auth/logout" ? { status: 204 } : { status: 200, data: sessionBody() }));
    renderWithProviders(<RequireAuth><LogoutButton /></RequireAuth>);
    await userEvent.click(await screen.findByRole("button", { name: "keluar" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(replace).not.toHaveBeenCalledWith(expect.stringContaining("next="));
  });

  it("sudah login → tampilkan konten", async () => {
    mockApi(() => ({ status: 200, data: sessionBody() }));
    renderWithProviders(<RequireAuth>rahasia</RequireAuth>);
    expect(await screen.findByText("rahasia")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("GuestOnly", () => {
  it("sudah login → ke next yang aman", async () => {
    window.history.replaceState(null, "", "/login?next=%2Ftransactions");
    mockApi(() => ({ status: 200, data: sessionBody() }));
    renderWithProviders(<GuestOnly>form</GuestOnly>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/transactions"));
  });

  it("sudah login tanpa next → ke /dashboard", async () => {
    window.history.replaceState(null, "", "/login");
    mockApi(() => ({ status: 200, data: sessionBody() }));
    renderWithProviders(<GuestOnly>form</GuestOnly>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  });

  it("form langsung tampil selama sesi dicek, tetap tampil kalau belum login", async () => {
    mockApi(() => ({ status: 401, data: errorBody("UNAUTHORIZED", "x") }));
    renderWithProviders(<GuestOnly>form</GuestOnly>);
    expect(screen.getByText("form")).toBeInTheDocument();
    await waitFor(() => expect(replace).not.toHaveBeenCalled());
    expect(screen.getByText("form")).toBeInTheDocument();
  });
});
