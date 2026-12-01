import { screen, waitFor } from "@testing-library/react";
import { GuestOnly, RequireAuth } from "../guards";
import { tokenStore } from "@/lib/api";
import { errorBody, mockApi, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";

const replace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: jest.fn() }) }));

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

  it("form langsung tampil selama sesi dicek, tetap tampil kalau belum login", async () => {
    mockApi(() => ({ status: 401, data: errorBody("UNAUTHORIZED", "x") }));
    renderWithProviders(<GuestOnly>form</GuestOnly>);
    expect(screen.getByText("form")).toBeInTheDocument();
    await waitFor(() => expect(replace).not.toHaveBeenCalled());
    expect(screen.getByText("form")).toBeInTheDocument();
  });
});
