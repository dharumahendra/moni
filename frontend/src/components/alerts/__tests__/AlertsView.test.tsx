import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AlertsView, formatAlertTime } from "../AlertsView";
import { tokenStore } from "@/lib/api";
import { errorBody, mockApi, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";

jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), prefetch: jest.fn() }) }));

const alerts = [
  {
    id: "a1",
    goalId: "g1",
    type: "DEFICIT_RISK",
    message: "Tabunganmu tertinggal dari rencana.",
    date: "2026-11-20T01:00:00.000Z",
    isRead: false,
    recommendations: [
      { id: "r1", categoryId: "c1", categoryName: "Hiburan", categoryType: "NON_ESSENTIAL", cutAmount: "150000.00" },
      { id: "r2", categoryId: "c2", categoryName: "Langganan", categoryType: "NON_ESSENTIAL", cutAmount: "50000.00" },
    ],
  },
  {
    id: "a2",
    goalId: "g1",
    type: "RATE_WEAKENING",
    message: "Rupiah melemah terhadap AUD.",
    date: "2026-11-19T01:00:00.000Z",
    isRead: true,
    recommendations: [],
  },
];

function serve() {
  return mockApi((config) => {
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/alerts") {
      const list = config.params?.isRead === false ? alerts.filter((a) => !a.isRead) : alerts;
      return { status: 200, data: { data: { alerts: list }, meta: { page: 1, perPage: 100, total: list.length } } };
    }
    if (config.url === "/alerts/a1/read") return { status: 200, data: { data: { alert: { ...alerts[0], isRead: true } } } };
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

beforeEach(() => tokenStore.set(null));

describe("AlertsView", () => {
  it("judul dari tipe, pesan server apa adanya, tanda belum dibaca", async () => {
    serve();
    renderWithProviders(<AlertsView />);
    const risk = within(await screen.findByRole("article", { name: /Target berisiko/ }));
    expect(risk.getByText("Tabunganmu tertinggal dari rencana.")).toBeInTheDocument();
    expect(risk.getByText("(Belum dibaca)")).toBeInTheDocument();
    const rate = within(screen.getByRole("article", { name: /Rupiah melemah/ }));
    expect(rate.getByRole("link", { name: "Lihat target" })).toHaveAttribute("href", "/goals");
    expect(rate.queryByRole("button", { name: /dibaca/ })).not.toBeInTheDocument();
  });

  it("Potong biaya membuka rekomendasi dan totalnya", async () => {
    serve();
    renderWithProviders(<AlertsView />);
    const risk = within(await screen.findByRole("article", { name: /Target berisiko/ }));
    const toggle = risk.getByRole("button", { name: "Potong biaya" });
    expect(risk.getByText("Hiburan")).not.toBeVisible();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(risk.getByText("Hiburan")).toBeVisible();
    expect(risk.getByText("Rp 200.000/bulan")).toBeInTheDocument();
  });

  it("filter belum dibaca dan tandai dibaca", async () => {
    const calls = serve();
    renderWithProviders(<AlertsView />);
    await screen.findByRole("article", { name: /Rupiah melemah/ });
    await userEvent.click(screen.getByRole("tab", { name: "Belum dibaca" }));
    await waitFor(() => expect(screen.queryByRole("article", { name: /Rupiah melemah/ })).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: 'Tandai "Target berisiko" sudah dibaca' }));
    await waitFor(() => expect(calls.some((c) => c.method === "patch" && c.url === "/alerts/a1/read")).toBe(true));
  });

  it("format waktu: hari ini, kemarin, atau tanggal (WIB)", () => {
    expect(formatAlertTime("2026-12-02T01:10:00.000Z", "2026-12-02")).toBe("Hari ini, 08.10");
    expect(formatAlertTime("2026-12-01T13:30:00.000Z", "2026-12-02")).toBe("Kemarin, 20.30");
    expect(formatAlertTime("2026-11-20T01:00:00.000Z", "2026-12-02")).toBe("20 Nov 2026");
  });
});
