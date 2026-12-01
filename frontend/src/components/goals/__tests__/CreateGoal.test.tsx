import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateGoal } from "../CreateGoal";
import { tokenStore } from "@/lib/api";
import { addDays, todayWIB } from "@/lib/format";
import { errorBody, goalFixture, mockApi, ratesBody, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";
import type { InternalAxiosRequestConfig } from "axios";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push, prefetch: jest.fn() }) }));

const future = addDays(todayWIB(), 60);

function serve(onCreate: (config: InternalAxiosRequestConfig) => { status: number; data?: unknown }) {
  return mockApi((config) => {
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/exchange-rates/latest") return { status: 200, data: ratesBody() };
    if (config.url === "/goals" && config.method === "post") return onCreate(config);
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

const ticket = () => within(screen.getByRole("region", { name: "Pratinjau tiket target" }));
const next = () => userEvent.click(screen.getByRole("button", { name: "Lanjut" }));

async function fillStep1(country = "Australia") {
  if (country) await userEvent.type(screen.getByLabelText("Negara tujuan (opsional)"), country);
  await userEvent.selectOptions(screen.getByLabelText("Mata uang tujuan"), "AUD");
  await next();
  await screen.findByRole("heading", { name: "Kapan kamu berangkat?" });
}

async function fillStep2(date = future) {
  fireEvent.change(screen.getByLabelText("Tanggal keberangkatan"), { target: { value: date } });
  await next();
}

beforeEach(() => {
  push.mockClear();
  tokenStore.set(null);
});

describe("CreateGoal (tiket + wizard)", () => {
  it("alur 3 langkah: tiket ikut berubah lalu POST dengan format API", async () => {
    const calls = serve(() => ({ status: 201, data: { data: { goal: goalFixture() } } }));
    renderWithProviders(<CreateGoal />);

    expect(screen.getByRole("heading", { name: "Mau berangkat ke mana?" })).toBeInTheDocument();
    expect(screen.getByText("langkah 1 dari 3", { selector: "p" })).toBeInTheDocument();
    await fillStep1();
    expect(ticket().getByText("Australia")).toBeInTheDocument();
    expect(ticket().getByText("AUD")).toBeInTheDocument();

    await fillStep2();
    await screen.findByRole("heading", { name: "Berapa dana yang dibutuhkan?" });
    const amount = screen.getByLabelText("Dana yang dibutuhkan");
    await userEvent.type(amount, "25000,5");
    expect(amount).toHaveValue("25.000,5");
    expect(ticket().getByText("AUD 25.000,50")).toBeInTheDocument();
    expect(await screen.findByText("≈ Rp 250.005.000 dengan kurs terbaru")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Simpan target" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/goals"));
    // Form direset (halaman disimpan Next lewat Activity): kembali ke langkah 1 dan kosong.
    expect(screen.getByRole("heading", { name: "Mau berangkat ke mana?" })).toBeInTheDocument();
    expect(screen.getByLabelText("Negara tujuan (opsional)")).toHaveValue("");
    const post = calls.find((c) => c.method === "post" && c.url === "/goals")!;
    expect(JSON.parse(post.data)).toEqual({
      destinationCountry: "Australia",
      targetCurrency: "AUD",
      targetDate: future,
      targetAmount: "25000.5",
    });
  });

  it("validasi per langkah: mata uang wajib, tanggal harus setelah hari ini", async () => {
    serve(() => ({ status: 201 }));
    renderWithProviders(<CreateGoal />);
    await next();
    expect(await screen.findByText("Pilih mata uang tujuan")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Mau berangkat ke mana?" })).toBeInTheDocument();

    await fillStep1();
    await fillStep2(todayWIB());
    expect(await screen.findByText("Tanggal keberangkatan harus setelah hari ini")).toBeInTheDocument();
  });

  it("Kembali dan titik langkah menyimpan isian sebelumnya", async () => {
    serve(() => ({ status: 201 }));
    renderWithProviders(<CreateGoal />);
    await fillStep1("Jepang");
    await fillStep2();
    await screen.findByRole("heading", { name: "Berapa dana yang dibutuhkan?" });

    await userEvent.click(screen.getByRole("button", { name: "Kembali" }));
    expect(await screen.findByLabelText("Tanggal keberangkatan")).toHaveValue(future);
    await userEvent.click(screen.getByRole("button", { name: "Buka langkah 1" }));
    expect(await screen.findByLabelText("Negara tujuan (opsional)")).toHaveValue("Jepang");
  });

  it("negara kosong tidak dikirim", async () => {
    const calls = serve(() => ({ status: 201, data: { data: { goal: goalFixture() } } }));
    renderWithProviders(<CreateGoal />);
    await fillStep1("");
    expect(ticket().getByText("Belum diisi")).toBeInTheDocument();
    await fillStep2();
    await userEvent.type(await screen.findByLabelText("Dana yang dibutuhkan"), "4000");
    await userEvent.click(screen.getByRole("button", { name: "Simpan target" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(JSON.parse(calls.find((c) => c.method === "post" && c.url === "/goals")!.data)).not.toHaveProperty("destinationCountry");
  });

  it("error validasi server untuk tanggal → kembali ke langkah 2 dengan pesannya", async () => {
    serve(() => ({
      status: 400,
      data: errorBody("VALIDATION_ERROR", "Data yang dikirim tidak valid", [
        { field: "targetDate", message: "Tanggal target harus di masa depan" },
      ]),
    }));
    renderWithProviders(<CreateGoal />);
    await fillStep1();
    await fillStep2();
    await userEvent.type(await screen.findByLabelText("Dana yang dibutuhkan"), "4000");
    await userEvent.click(screen.getByRole("button", { name: "Simpan target" }));
    expect(await screen.findByRole("heading", { name: "Kapan kamu berangkat?" })).toBeInTheDocument();
    expect(screen.getByText("Tanggal target harus di masa depan")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});
