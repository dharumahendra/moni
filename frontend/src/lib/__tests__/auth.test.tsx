import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { request, tokenStore } from "../api";
import { safeNextPath, useAuth } from "../auth";
import { errorBody, mockApi, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";

function Probe() {
  const { status, user, loggedOut, login, register, logout } = useAuth();
  return (
    <div>
      <p>status:{status}</p>
      <p>user:{user?.name ?? "-"}</p>
      <p>loggedOut:{String(loggedOut)}</p>
      <button onClick={() => login({ email: "budi@contoh.com", password: "rahasia123" }).catch(() => {})}>login</button>
      <button onClick={() => register({ name: "Budi", email: "budi@contoh.com", password: "rahasia123" })}>register</button>
      <button onClick={() => logout()}>logout</button>
    </div>
  );
}

beforeEach(() => tokenStore.set(null));

describe("AuthProvider", () => {
  it("memulihkan sesi dari cookie saat dibuka", async () => {
    mockApi(() => ({ status: 200, data: sessionBody("dari-cookie") }));
    renderWithProviders(<Probe />);
    expect(screen.getByText("status:loading")).toBeInTheDocument();
    expect(await screen.findByText("status:authenticated")).toBeInTheDocument();
    expect(screen.getByText("user:Budi")).toBeInTheDocument();
    expect(tokenStore.get()).toBe("dari-cookie");
  });

  it("tanpa cookie valid → unauthenticated", async () => {
    mockApi(() => ({ status: 401, data: errorBody("UNAUTHORIZED", "Sesi tidak valid") }));
    renderWithProviders(<Probe />);
    expect(await screen.findByText("status:unauthenticated")).toBeInTheDocument();
  });

  it("login menyimpan token dan user", async () => {
    const calls = mockApi((config) =>
      config.url === "/auth/login"
        ? { status: 200, data: sessionBody("hasil-login") }
        : { status: 401, data: errorBody("UNAUTHORIZED", "x") },
    );
    renderWithProviders(<Probe />);
    await screen.findByText("status:unauthenticated");
    await userEvent.click(screen.getByText("login"));
    expect(await screen.findByText("status:authenticated")).toBeInTheDocument();
    expect(tokenStore.get()).toBe("hasil-login");
    expect(JSON.parse(calls.at(-1)!.data)).toEqual({ email: "budi@contoh.com", password: "rahasia123" });
  });

  it("register lalu otomatis login", async () => {
    const calls = mockApi((config) => {
      if (config.url === "/auth/register") return { status: 201, data: { data: { user: sessionBody().data.user } } };
      if (config.url === "/auth/login") return { status: 200, data: sessionBody() };
      return { status: 401, data: errorBody("UNAUTHORIZED", "x") };
    });
    renderWithProviders(<Probe />);
    await screen.findByText("status:unauthenticated");
    await userEvent.click(screen.getByText("register"));
    expect(await screen.findByText("status:authenticated")).toBeInTheDocument();
    expect(calls.map((c) => c.url)).toEqual(["/auth/refresh", "/auth/register", "/auth/login"]);
  });

  it("logout menghapus token dan state", async () => {
    mockApi((config) =>
      config.url === "/auth/logout" ? { status: 204 } : { status: 200, data: sessionBody() },
    );
    renderWithProviders(<Probe />);
    await screen.findByText("status:authenticated");
    await userEvent.click(screen.getByText("logout"));
    expect(await screen.findByText("status:unauthenticated")).toBeInTheDocument();
    expect(screen.getByText("loggedOut:true")).toBeInTheDocument();
    expect(tokenStore.get()).toBeNull();
  });

  it("sesi habis di tengah pemakaian → unauthenticated", async () => {
    let refreshOk = true;
    mockApi((config) => {
      if (config.url === "/auth/refresh") {
        return refreshOk ? { status: 200, data: sessionBody() } : { status: 401, data: errorBody("UNAUTHORIZED", "x") };
      }
      return { status: 401, data: errorBody("UNAUTHORIZED", "Token kedaluwarsa") };
    });
    renderWithProviders(<Probe />);
    await screen.findByText("status:authenticated");
    refreshOk = false;
    await act(async () => {
      await request({ url: "/goals" }).catch(() => {});
    });
    await waitFor(() => expect(screen.getByText("status:unauthenticated")).toBeInTheDocument());
    expect(screen.getByText("loggedOut:false")).toBeInTheDocument();
  });
});

describe("safeNextPath", () => {
  it("hanya menerima path internal", () => {
    expect(safeNextPath("/goals?x=1")).toBe("/goals?x=1");
    expect(safeNextPath("https://jahat.com")).toBe("/dashboard");
    expect(safeNextPath("//jahat.com")).toBe("/dashboard");
    expect(safeNextPath("/\\jahat.com")).toBe("/dashboard");
    expect(safeNextPath(null)).toBe("/dashboard");
  });
});
