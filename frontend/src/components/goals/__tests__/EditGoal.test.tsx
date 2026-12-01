import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EditGoal } from "../EditGoal";
import { tokenStore } from "@/lib/api";
import { errorBody, goalFixture, mockApi, ratesBody, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";
import type { InternalAxiosRequestConfig } from "axios";

const push = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push, prefetch: jest.fn() }),
  useParams: () => ({ id: "g1" }),
}));

function serve(goalReply: { status: number; data?: unknown }, onPut?: (config: InternalAxiosRequestConfig) => { status: number; data?: unknown }) {
  return mockApi((config) => {
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/exchange-rates/latest") return { status: 200, data: ratesBody() };
    if (config.url === "/goals/g1" && config.method === "put" && onPut) return onPut(config);
    if (config.url === "/goals/g1") return goalReply;
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

const goalReply = (overrides = {}) => ({ status: 200, data: { data: { goal: goalFixture(overrides) } } });

beforeEach(() => {
  push.mockClear();
  tokenStore.set(null);
});

describe("EditGoal", () => {
  it("terisi dari data goal; hanya field yang berubah yang dikirim", async () => {
    const calls = serve(goalReply(), () => goalReply({ targetAmount: "30000" }));
    renderWithProviders(<EditGoal />);
    expect(await screen.findByLabelText("Negara tujuan (opsional)")).toHaveValue("Australia");

    // Mode ubah: bisa langsung lompat ke langkah 3.
    await userEvent.click(screen.getByRole("button", { name: "Buka langkah 3" }));
    const amount = await screen.findByLabelText("Dana yang dibutuhkan");
    expect(amount).toHaveValue("25.000,5");
    await userEvent.clear(amount);
    await userEvent.type(amount, "30000");
    await userEvent.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/goals"));
    const put = calls.find((c) => c.method === "put")!;
    expect(JSON.parse(put.data)).toEqual({ targetAmount: "30000" });
  });

  it("tanpa perubahan → tidak ada request PUT", async () => {
    const calls = serve(goalReply(), () => goalReply());
    renderWithProviders(<EditGoal />);
    await screen.findByLabelText("Negara tujuan (opsional)");
    await userEvent.click(screen.getByRole("button", { name: "Buka langkah 3" }));
    await userEvent.click(await screen.findByRole("button", { name: "Simpan perubahan" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/goals"));
    expect(calls.some((c) => c.method === "put")).toBe(false);
  });

  it("goal dibatalkan → tidak bisa diubah", async () => {
    serve(goalReply({ status: "CANCELLED" }));
    renderWithProviders(<EditGoal />);
    expect(await screen.findByRole("alert")).toHaveTextContent("sudah dibatalkan");
    expect(screen.getByRole("link", { name: "Kembali ke daftar target" })).toHaveAttribute("href", "/goals");
  });

  it("goal tidak ditemukan → pesan 404", async () => {
    serve({ status: 404, data: errorBody("NOT_FOUND", "Goal tidak ditemukan") });
    renderWithProviders(<EditGoal />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Target tidak ditemukan.");
  });

  it("409 GOAL_CANCELLED dari server tampil sebagai error form", async () => {
    serve(goalReply(), () => ({ status: 409, data: errorBody("GOAL_CANCELLED", "Goal sudah dibatalkan") }));
    renderWithProviders(<EditGoal />);
    await userEvent.clear(await screen.findByLabelText("Negara tujuan (opsional)"));
    await userEvent.type(screen.getByLabelText("Negara tujuan (opsional)"), "Selandia Baru");
    await userEvent.click(screen.getByRole("button", { name: "Buka langkah 3" }));
    await userEvent.click(await screen.findByRole("button", { name: "Simpan perubahan" }));
    expect(await screen.findByText("Goal sudah dibatalkan")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
