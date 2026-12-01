import { render, screen } from "@testing-library/react";
import { Input } from "../Input";

describe("Input", () => {
  it("label terhubung ke input", () => {
    render(<Input label="Email" placeholder="nama@email.com" />);
    expect(screen.getByLabelText("Email")).toHaveAttribute("placeholder", "nama@email.com");
  });

  it("state error: aria-invalid dan pesan terbaca", () => {
    render(<Input label="Email" error="Format email tidak valid." hint="Pakai email aktif" />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Format email tidak valid.");
    expect(screen.queryByText("Pakai email aktif")).not.toBeInTheDocument();
  });

  it("menampilkan prefix mata uang", () => {
    render(<Input label="Dana dibutuhkan" prefix="AUD" />);
    expect(screen.getByText("AUD")).toBeInTheDocument();
  });
});
