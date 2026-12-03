import { screen, within } from "@testing-library/react";
import { DashboardView } from "../DashboardView";
import { tokenStore } from "@/lib/api";
import { errorBody, goalFixture, mockApi, sessionBody, transactionPage } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";

jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), prefetch: jest.fn() }) }));

const goal = goalFixture();

const dashboard = (overrides: Record<string, unknown> = {}) => ({
  goal,
  status: "ON_TRACK",
  reasons: [],
  progress: { collectedIdr: "5000000.00", targetIdr: "250005000.00", remainingIdr: "245005000.00", percentage: 2 },
  dailyTarget: "1200000.00",
  daysRemaining: 211,
  savingCapacityPerDay: "150000.00",
  latestRate: { currency: "AUD", date: "2026-11-30", rate: "0.0001", idrPerUnit: "10000", staleDays: 0 },
  ratePrediction: { rate: "0.0001", idrPerUnit: "10100", changePercent: 1, horizonDays: 7, model: "prophet", mape: 1.2, fallback: false },
  recentTransactions: [],
  activeAlerts: [],
  warnings: [],
  ...overrides,
});

type Reply = { status: number; data?: unknown };

const burnDownChart = (meta: Record<string, unknown> = {}) => ({
  series: [
    { date: "2026-11-15", ideal: 30000000, actual: 30000000, projected: null },
    { date: "2026-11-30", ideal: 28000000, actual: 27000000, projected: null },
    { date: "2026-12-02", ideal: 27700000, actual: 26500000, projected: 26500000 },
    { date: "2027-01-31", ideal: 19000000, actual: null, projected: 18000000 },
  ],
  meta: {
    unit: "IDR", currency: "AUD", targetAmount: "25000.50", targetDate: "2027-07-01", startDate: "2026-11-15",
    today: "2026-12-02", range: "all", status: "ON_TRACK", savingCapacityPerDay: "150000.00",
    projectedShortfallIdr: 0, projectedCompletionDate: "2027-06-10", projectedOnTime: true,
    forecast: { model: null, fallback: true }, ...meta,
  },
});

const chartOk: Reply = { status: 200, data: { data: { burnDownChart: burnDownChart() } } };

const rateHistory = {
  baseCurrency: "IDR",
  currency: "AUD",
  days: 30,
  points: [
    { date: "2026-11-03", rate: "0.0000965", idrPerUnit: 10360.5 },
    { date: "2026-11-17", rate: "0.0000980", idrPerUnit: 10204.1 },
    { date: "2026-11-30", rate: "0.0001", idrPerUnit: 10000 },
  ],
  changePercent: -3.48,
};

function serve(
  dashboardResponse: Reply,
  goals: unknown[] = [goal],
  burnDownResponse: Reply = chartOk,
  historyResponse: Reply = { status: 404, data: errorBody("NOT_FOUND", "x") },
) {
  return mockApi((config) => {
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/goals") return { status: 200, data: { data: { goals }, meta: { page: 1, perPage: 100, total: goals.length } } };
    if (config.url === "/goals/g1/dashboard") return dashboardResponse;
    if (config.url === "/goals/g1/burn-down-chart") return burnDownResponse;
    if (config.url === "/exchange-rates/history") return historyResponse;
    if (config.url === "/transactions") return { status: 200, data: transactionPage([]) };
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

const hero = () => within(screen.getByRole("region", { name: "Target utama: Australia" }));

beforeEach(() => tokenStore.set(null));

describe("DashboardView (state §6.9)", () => {
  it("normal: progres, kemampuan menabung, tanpa catatan kurs", async () => {
    serve({ status: 200, data: { data: { dashboard: dashboard() } } });
    renderWithProviders(<DashboardView />);
    expect(await screen.findByRole("region", { name: "Target utama: Australia" })).toBeInTheDocument();
    expect(hero().getByRole("progressbar")).toBeInTheDocument();
    expect(screen.getByText("Kemampuan menabungmu Rp 150.000/hari")).toBeInTheDocument();
    expect(screen.queryByText(/Prediksi belum tersedia/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Kurs terakhir diperbarui/)).not.toBeInTheDocument();
  });

  it("kurs belum tersedia: tidak menampilkan 0% atau 'sudah terkumpul'", async () => {
    serve({
      status: 200,
      data: {
        data: {
          dashboard: dashboard({
            status: null,
            progress: null,
            dailyTarget: null,
            latestRate: null,
            ratePrediction: null,
            warnings: [{ code: "RATES_UNAVAILABLE", message: "x" }],
          }),
        },
      },
    });
    renderWithProviders(<DashboardView />);
    await screen.findByRole("region", { name: "Target utama: Australia" });
    expect(hero().getByText("Progres dalam Rupiah muncul setelah data kurs tersedia.")).toBeInTheDocument();
    expect(hero().queryByText("Dana sudah terkumpul")).not.toBeInTheDocument();
    expect(hero().queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByText("Kurs belum tersedia.")).toBeInTheDocument();
    expect(screen.getByText("Target harian muncul setelah kurs dan target tersedia.")).toBeInTheDocument();
  });

  it("prediksi fallback, kurs lama, dan belum ada pemasukan", async () => {
    serve({
      status: 200,
      data: {
        data: {
          dashboard: dashboard({
            savingCapacityPerDay: null,
            latestRate: { currency: "AUD", date: "2026-11-27", rate: "0.0001", idrPerUnit: "10000", staleDays: 3 },
            ratePrediction: { rate: "0.0001", idrPerUnit: "10000", changePercent: 0, horizonDays: 7, model: null, mape: null, fallback: true },
          }),
        },
      },
    });
    renderWithProviders(<DashboardView />);
    expect(await screen.findByText("Prediksi belum tersedia, memakai kurs terbaru.")).toBeInTheDocument();
    expect(screen.getByText("Kurs terakhir diperbarui 3 hari lalu")).toBeInTheDocument();
    expect(screen.getByText("Catat pemasukan untuk melihat kemampuan menabungmu.")).toBeInTheDocument();
  });

  it("burn-down dari endpoint: batang per bulan, tabel aksesibel, perkiraan selesai", async () => {
    const calls = serve({ status: 200, data: { data: { dashboard: dashboard() } } });
    renderWithProviders(<DashboardView />);
    expect(await screen.findByRole("img", { name: "Grafik sisa dana target Australia per bulan" })).toBeInTheDocument();
    const rows = screen.getAllByRole("row").slice(1).map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringMatching(/^November 2026.*27\.000\.000.*28\.000\.000$/),
      expect.stringMatching(/^Desember 2026.*26\.500\.000.*27\.700\.000$/),
      expect.stringMatching(/^Januari 2027.*18\.000\.000 \(proyeksi\).*19\.000\.000$/),
    ]);
    expect(screen.getByText("Dengan laju sekarang, dana terkumpul 10 Jun 2027.")).toBeInTheDocument();
    expect(calls.find((c) => c.url === "/goals/g1/burn-down-chart")?.params).toEqual({ range: "all" });
  });

  it("burn-down: kurang dana saat berangkat dan kurs belum tersedia", async () => {
    serve(
      { status: 200, data: { data: { dashboard: dashboard() } } },
      [goal],
      { status: 200, data: { data: { burnDownChart: burnDownChart({ projectedOnTime: false, projectedShortfallIdr: 4200000, projectedCompletionDate: null }) } } },
    );
    const { unmount } = renderWithProviders(<DashboardView />);
    expect(await screen.findByText("Dengan laju sekarang, masih kurang Rp 4.200.000 saat berangkat.")).toBeInTheDocument();
    unmount();

    serve({ status: 200, data: { data: { dashboard: dashboard() } } }, [goal], {
      status: 503,
      data: errorBody("RATES_UNAVAILABLE", "x"),
    });
    renderWithProviders(<DashboardView />);
    expect(await screen.findByText("Grafik muncul setelah data kurs tersedia.")).toBeInTheDocument();
  });

  it("kartu Kurs: sparkline riwayat 30 hari + prediksi", async () => {
    const calls = serve({ status: 200, data: { data: { dashboard: dashboard() } } }, [goal], chartOk, {
      status: 200,
      data: { data: rateHistory },
    });
    renderWithProviders(<DashboardView />);
    expect(
      await screen.findByRole("img", {
        name: "Kurs AUD 30 hari terakhir, dari Rp 10.361 ke Rp 10.000, prediksi 7 hari Rp 10.100",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("30 hari terakhir −3,5%")).toHaveClass("text-success-fg");
    expect(calls.find((c) => c.url === "/exchange-rates/history")?.params).toEqual({ target: "AUD", days: 30 });
  });

  it("kartu Kurs tanpa riwayat → batang hari ini vs prediksi", async () => {
    serve({ status: 200, data: { data: { dashboard: dashboard() } } });
    renderWithProviders(<DashboardView />);
    expect(await screen.findByText("Hari ini · Rp 10.000")).toBeInTheDocument();
    expect(screen.getByText("+7 hari · Rp 10.100")).toBeInTheDocument();
  });

  it("dashboard target gagal dimuat → pesan + coba lagi", async () => {
    serve({ status: 500, data: errorBody("INTERNAL_ERROR", "x") });
    renderWithProviders(<DashboardView />);
    expect(await screen.findByText("Data target utama gagal dimuat.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Coba lagi" })).toBeInTheDocument();
  });

  it("belum punya target → ajakan buat target", async () => {
    serve({ status: 404 }, []);
    renderWithProviders(<DashboardView />);
    expect(await screen.findByRole("link", { name: "Buat target" })).toHaveAttribute("href", "/goals/new");
  });
});
