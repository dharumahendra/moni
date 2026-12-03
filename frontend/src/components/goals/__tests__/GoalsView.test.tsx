import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GoalsView } from "../GoalsView";
import { tokenStore } from "@/lib/api";
import { errorBody, goalFixture, mockApi, ratesBody, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";
import type { InternalAxiosRequestConfig } from "axios";

jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), prefetch: jest.fn() }) }));

type Goals = ReturnType<typeof goalFixture>[];

function serve(open: Goals, cancelled: Goals = [], extra?: (config: InternalAxiosRequestConfig) => unknown) {
  return mockApi((config) => {
    const handled = extra?.(config);
    if (handled) return handled as { status: number };
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/exchange-rates/latest") return { status: 200, data: ratesBody() };
    if (config.url === "/goals") {
      const goals = config.params?.status === "CANCELLED" ? cancelled : open;
      return { status: 200, data: { data: { goals } } };
    }
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

beforeEach(() => tokenStore.set(null));

describe("GoalsView", () => {
  it("menampilkan goal sebagai tiket dengan perkiraan Rupiah", async () => {
    serve([goalFixture({ targetAmount: "2.5" })]);
    renderWithProviders(<GoalsView />);
    const card = await screen.findByRole("article", { name: "Australia" });
    expect(within(card).getByText("AUD 2,50")).toBeInTheDocument();
    expect(within(card).getByText(/1 Jul 2027/)).toBeInTheDocument();
    expect(await within(card).findByText("≈ Rp 25.000")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: /Ubah/ })).toHaveAttribute("href", "/goals/g1/edit");
  });

  it("target aktif menampilkan status dan progres dari dashboard", async () => {
    const goal = goalFixture({ targetAmount: "2.5" });
    serve([goal], [], (config) => {
      if (config.url !== "/goals/g1/dashboard") return undefined;
      const dashboard = {
        goal,
        status: "AT_RISK",
        reasons: [],
        progress: { collectedIdr: "10000", targetIdr: "25000", remainingIdr: "15000", percentage: 40 },
        dailyTarget: "1000",
        daysRemaining: 200,
        savingCapacityPerDay: "500",
        latestRate: null,
        ratePrediction: null,
        recentTransactions: [],
        activeAlerts: [],
        warnings: [],
      };
      return { status: 200, data: { data: { dashboard } } };
    });
    renderWithProviders(<GoalsView />);
    const card = await screen.findByRole("article", { name: "Australia" });
    expect(await within(card).findByText("Berisiko")).toBeInTheDocument();
    expect(within(card).getByRole("progressbar", { name: "Progres tabungan Australia" })).toHaveAttribute("aria-valuenow", "40");
    expect(within(card).getByText("Rp 10.000 terkumpul")).toBeInTheDocument();
  });

  it("progres masih dimuat → skeleton, bukan 0%", async () => {
    serve([goalFixture()], [], (config) => (config.url === "/goals/g1/dashboard" ? new Promise(() => {}) : undefined));
    renderWithProviders(<GoalsView />);
    const card = await screen.findByRole("article", { name: "Australia" });
    expect(within(card).getByRole("status")).toHaveTextContent("Memuat progres target…");
    expect(within(card).queryByRole("progressbar")).not.toBeInTheDocument();
    expect(within(card).queryByText("0%")).not.toBeInTheDocument();
  });

  it("goal tanpa negara memakai nama mata uang", async () => {
    serve([goalFixture({ destinationCountry: null, targetCurrency: "JPY", targetAmount: "900000" })]);
    renderWithProviders(<GoalsView />);
    expect(await screen.findByRole("article", { name: "Target JPY" })).toBeInTheDocument();
  });

  it("kosong → ajakan membuat target pertama", async () => {
    serve([]);
    renderWithProviders(<GoalsView />);
    expect(await screen.findByText("Belum ada target keberangkatan")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Buat target pertamamu" })).toHaveAttribute("href", "/goals/new");
  });

  it("filter Dibatalkan memuat goal CANCELLED tanpa tombol aksi", async () => {
    serve([], [goalFixture({ id: "g2", destinationCountry: "Jepang", status: "CANCELLED" })]);
    renderWithProviders(<GoalsView />);
    await screen.findByText("Belum ada target keberangkatan");
    await userEvent.click(screen.getByRole("tab", { name: "Dibatalkan" }));
    const card = await screen.findByRole("article", { name: "Jepang" });
    expect(within(card).getByText("Dibatalkan")).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: /Batalkan/ })).not.toBeInTheDocument();
  });

  it("batalkan goal lewat dialog konfirmasi → DELETE lalu daftar dimuat ulang", async () => {
    let open: Goals = [goalFixture()];
    const calls = serve([], [], (config) => {
      if (config.method === "delete" && config.url === "/goals/g1") {
        open = [];
        return { status: 204 };
      }
      if (config.url === "/goals" && !config.params) return { status: 200, data: { data: { goals: open } } };
      return undefined;
    });
    renderWithProviders(<GoalsView />);
    const card = await screen.findByRole("article", { name: "Australia" });
    await userEvent.click(within(card).getByRole("button", { name: /Batalkan/ }));
    const dialog = screen.getByRole("dialog", { name: "Batalkan target Australia?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Batalkan target" }));
    expect(await screen.findByText("Belum ada target keberangkatan")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "delete")).toBe(true);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("gagal memuat → pesan dan tombol coba lagi", async () => {
    serve([], [], (config) =>
      config.url === "/goals" ? { status: 500, data: errorBody("INTERNAL_ERROR", "Server bermasalah") } : undefined,
    );
    renderWithProviders(<GoalsView />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Target gagal dimuat. Server bermasalah");
    expect(screen.getByRole("button", { name: "Coba lagi" })).toBeInTheDocument();
  });
});
