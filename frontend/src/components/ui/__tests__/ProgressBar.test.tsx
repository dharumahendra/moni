import { render, screen } from "@testing-library/react";
import { ProgressBar } from "../ProgressBar";

describe("ProgressBar", () => {
  it("membatasi nilai 0–100", () => {
    const { rerender } = render(<ProgressBar value={140} label="Progres tabungan" />);
    expect(screen.getByRole("progressbar", { name: "Progres tabungan" })).toHaveAttribute("aria-valuenow", "100");
    rerender(<ProgressBar value={-5} label="Progres tabungan" />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
});
