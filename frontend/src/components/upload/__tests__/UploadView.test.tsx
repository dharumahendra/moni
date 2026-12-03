import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UploadView } from "../UploadView";
import { tokenStore } from "@/lib/api";
import { errorBody, mockApi, sessionBody } from "@/test/mockAdapter";
import { renderWithProviders } from "@/test/renderWithProviders";
import type { InternalAxiosRequestConfig } from "axios";

jest.mock("next/navigation", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), prefetch: jest.fn() }) }));

const uploads = [
  { id: "u1", fileName: "mutasi_nov.csv", status: "COMPLETED", uploadedAt: "2026-11-28T03:00:00.000Z", transactionCount: 42 },
  { id: "u2", fileName: "mutasi_sep.csv", status: "FAILED", uploadedAt: "2026-10-02T03:00:00.000Z", transactionCount: 0 },
];

function serve(onUpload: (config: InternalAxiosRequestConfig) => { status: number; data?: unknown }) {
  return mockApi((config) => {
    if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
    if (config.url === "/csv-uploads") return { status: 200, data: { data: { uploads }, meta: { page: 1, perPage: 20, total: 2 } } };
    if (config.url === "/transactions/upload-csv") return onUpload(config);
    if (config.url?.startsWith("/csv-uploads/") && config.method === "delete") return { status: 204 };
    return { status: 404, data: errorBody("NOT_FOUND", "x") };
  });
}

const csv = (name = "mutasi.csv", size = 10) => new File(["x".repeat(size)], name, { type: "text/csv" });
const input = () => screen.getByLabelText("File CSV mutasi rekening");

beforeEach(() => tokenStore.set(null));

describe("UploadView", () => {
  it("riwayat unggahan dengan status", async () => {
    serve(() => ({ status: 500 }));
    renderWithProviders(<UploadView />);
    const history = within(await screen.findByRole("region", { name: "Riwayat unggahan" }));
    expect(await history.findByText("mutasi_nov.csv")).toBeInTheDocument();
    expect(history.getByText("Selesai")).toBeInTheDocument();
    expect(history.getByText("Gagal")).toBeInTheDocument();
    expect(history.getByText(/42 transaksi/)).toBeInTheDocument();
  });

  it("riwayat sedang dimuat → label memuat riwayat, bukan target", async () => {
    mockApi((config) => {
      if (config.url === "/auth/refresh") return { status: 200, data: sessionBody() };
      if (config.url === "/csv-uploads") return new Promise(() => {});
      return { status: 404, data: errorBody("NOT_FOUND", "x") };
    });
    renderWithProviders(<UploadView />);
    const history = within(await screen.findByRole("region", { name: "Riwayat unggahan" }));
    expect(history.getByRole("status")).toHaveTextContent("Memuat riwayat unggahan…");
  });

  it("menolak file bukan .csv sebelum dikirim", async () => {
    const calls = serve(() => ({ status: 500 }));
    renderWithProviders(<UploadView />);
    await userEvent.upload(input(), new File(["x"], "foto.png", { type: "image/png" }), { applyAccept: false });
    expect(screen.getByRole("alert")).toHaveTextContent("Pilih file berformat .csv.");
    expect(calls.some((c) => c.url === "/transactions/upload-csv")).toBe(false);
  });

  it("unggah lalu tampilkan ringkasan hasil dan baris yang gagal", async () => {
    const calls = serve(() => ({
      status: 201,
      data: {
        data: {
          uploadId: "u3",
          fileName: "mutasi.csv",
          status: "COMPLETED",
          inserted: 12,
          categorized: 10,
          uncategorized: 2,
          skipped: 3,
          errors: [{ row: 7, message: "Tanggal tidak valid" }],
        },
      },
    }));
    renderWithProviders(<UploadView />);
    await userEvent.upload(input(), csv());
    const selected = within(screen.getByRole("region", { name: "File terpilih" }));
    expect(selected.getByText("mutasi.csv")).toBeInTheDocument();
    await userEvent.click(selected.getByRole("button", { name: "Unggah" }));

    const result = within(await screen.findByRole("region", { name: "mutasi.csv berhasil diunggah" }));
    expect(result.getByText("12")).toBeInTheDocument();
    expect(result.getByText("1 baris tidak terbaca")).toBeInTheDocument();
    expect(result.getByText("Baris 7: Tanggal tidak valid")).toBeInTheDocument();
    const post = calls.find((c) => c.url === "/transactions/upload-csv")!;
    expect(post.data).toBeInstanceOf(FormData);
    expect((post.data as FormData).get("file")).toBeInstanceOf(File);
  });

  it("header tidak dikenali → tampilkan kolom yang terbaca", async () => {
    serve(() => ({
      status: 400,
      data: errorBody("INVALID_CSV_HEADER", "Header CSV tidak dikenali", { headers: ["foo", "bar"] }),
    }));
    renderWithProviders(<UploadView />);
    await userEvent.upload(input(), csv());
    await userEvent.click(screen.getByRole("button", { name: "Unggah" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Header CSV tidak dikenali");
    expect(alert).toHaveTextContent("Kolom yang terbaca: foo, bar");
  });

  it("hapus unggahan lewat dialog konfirmasi", async () => {
    const calls = serve(() => ({ status: 500 }));
    renderWithProviders(<UploadView />);
    await userEvent.click(await screen.findByRole("button", { name: "Hapus mutasi_nov.csv" }));
    await userEvent.click(screen.getByRole("button", { name: "Hapus file" }));
    await waitFor(() => expect(calls.some((c) => c.method === "delete" && c.url === "/csv-uploads/u1")).toBe(true));
  });
});
