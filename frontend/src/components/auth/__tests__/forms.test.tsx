import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthCard } from "../AuthCard";
import { tokenStore } from "@/lib/api";
import { errorBody, mockApi, sessionBody, type MockHandler } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";

const replace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: jest.fn() }) }));

/** Belum login (refresh 401), lalu handler khusus untuk endpoint lain. */
function backend(handler: MockHandler) {
  return mockApi((config) =>
    config.url === "/auth/refresh" ? { status: 401, data: errorBody("UNAUTHORIZED", "x") } : handler(config),
  );
}

beforeEach(() => {
  replace.mockClear();
  tokenStore.set(null);
});

describe("form Masuk", () => {
  it("validasi di client sebelum kirim", async () => {
    const calls = backend(() => ({ status: 200, data: sessionBody() }));
    renderWithProviders(<AuthCard mode="login" />);
    await userEvent.type(screen.getByLabelText("Email"), "bukan-email");
    await userEvent.click(screen.getByRole("button", { name: "Masuk" }));
    expect(await screen.findByText("Format email tidak valid")).toBeInTheDocument();
    expect(screen.getByText("Password wajib diisi")).toBeInTheDocument();
    expect(calls.filter((c) => c.url === "/auth/login")).toHaveLength(0);
  });

  it("email/password salah → pesan dari server", async () => {
    backend(() => ({ status: 401, data: errorBody("INVALID_CREDENTIALS", "Email atau password salah") }));
    renderWithProviders(<AuthCard mode="login" />);
    await userEvent.type(screen.getByLabelText("Email"), "budi@contoh.com");
    await userEvent.type(screen.getByLabelText("Password"), "salah1234");
    await userEvent.click(screen.getByRole("button", { name: "Masuk" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email atau password salah");
  });

  it("berhasil → mengirim email yang di-trim", async () => {
    const calls = backend(() => ({ status: 200, data: sessionBody() }));
    renderWithProviders(<AuthCard mode="login" />);
    await userEvent.type(screen.getByLabelText("Email"), "  budi@contoh.com ");
    await userEvent.type(screen.getByLabelText("Password"), "rahasia123");
    await userEvent.click(screen.getByRole("button", { name: "Masuk" }));
    await waitFor(() => expect(tokenStore.get()).toBe("token-baru"));
    const login = calls.find((c) => c.url === "/auth/login")!;
    expect(JSON.parse(login.data)).toEqual({ email: "budi@contoh.com", password: "rahasia123" });
  });

  it("tombol lihat password", async () => {
    backend(() => ({ status: 200, data: sessionBody() }));
    renderWithProviders(<AuthCard mode="login" />);
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByRole("button", { name: "Tampilkan password" }));
    expect(password).toHaveAttribute("type", "text");
  });

  it("tautan Daftar pindah route dengan query tetap", async () => {
    window.history.replaceState(null, "", "/login?next=%2Fgoals");
    backend(() => ({ status: 200, data: sessionBody() }));
    renderWithProviders(<AuthCard mode="login" />);
    await userEvent.click(screen.getByRole("link", { name: "Daftar" }));
    expect(replace).toHaveBeenCalledWith("/register?next=%2Fgoals");
  });
});

describe("form Daftar", () => {
  it("aturan password sama dengan backend", async () => {
    backend(() => ({ status: 201 }));
    renderWithProviders(<AuthCard mode="register" />);
    await userEvent.type(screen.getByLabelText("Nama lengkap"), "Budi");
    await userEvent.type(screen.getByLabelText("Email"), "budi@contoh.com");
    await userEvent.type(screen.getByLabelText("Password"), "hanyahuruf");
    await userEvent.click(screen.getByRole("button", { name: "Daftar" }));
    expect(await screen.findByText("Password harus mengandung angka")).toBeInTheDocument();
  });

  it("EMAIL_TAKEN ditampilkan di field email", async () => {
    backend(() => ({ status: 409, data: errorBody("EMAIL_TAKEN", "Email sudah terdaftar") }));
    renderWithProviders(<AuthCard mode="register" />);
    await userEvent.type(screen.getByLabelText("Nama lengkap"), "Budi");
    await userEvent.type(screen.getByLabelText("Email"), "budi@contoh.com");
    await userEvent.type(screen.getByLabelText("Password"), "rahasia123");
    await userEvent.click(screen.getByRole("button", { name: "Daftar" }));
    const email = screen.getByLabelText("Email");
    await waitFor(() => expect(email).toHaveAccessibleDescription("Email sudah terdaftar"));
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("rate limit → pesan level form", async () => {
    backend(() => ({ status: 429, data: errorBody("TOO_MANY_REQUESTS", "Terlalu banyak percobaan, coba lagi nanti") }));
    renderWithProviders(<AuthCard mode="register" />);
    await userEvent.type(screen.getByLabelText("Nama lengkap"), "Budi");
    await userEvent.type(screen.getByLabelText("Email"), "budi@contoh.com");
    await userEvent.type(screen.getByLabelText("Password"), "rahasia123");
    await userEvent.click(screen.getByRole("button", { name: "Daftar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Terlalu banyak percobaan");
  });

  it("berhasil → register lalu login", async () => {
    const calls = backend((config) =>
      config.url === "/auth/register"
        ? { status: 201, data: { data: { user: sessionBody().data.user } } }
        : { status: 200, data: sessionBody() },
    );
    renderWithProviders(<AuthCard mode="register" />);
    await userEvent.type(screen.getByLabelText("Nama lengkap"), "Budi");
    await userEvent.type(screen.getByLabelText("Email"), "budi@contoh.com");
    await userEvent.type(screen.getByLabelText("Password"), "rahasia123");
    await userEvent.click(screen.getByRole("button", { name: "Daftar" }));
    await waitFor(() => expect(tokenStore.get()).toBe("token-baru"));
    expect(calls.map((c) => c.url)).toEqual(["/auth/refresh", "/auth/register", "/auth/login"]);
  });
});
