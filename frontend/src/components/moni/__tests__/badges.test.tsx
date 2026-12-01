import { render, screen } from "@testing-library/react";
import { CategoryTypeBadge, RateChangeBadge, StatusBadge, rateTrend } from "../badges";

describe("badge MONI", () => {
  it("status memakai label Indonesia dan warna sesuai", () => {
    render(<StatusBadge status="AT_RISK" />);
    expect(screen.getByText("Berisiko")).toHaveClass("bg-warning-bg");
  });

  it("non-esensial berwarna abu-abu", () => {
    render(<CategoryTypeBadge type="NON_ESSENTIAL" />);
    expect(screen.getByText("Non-esensial")).toHaveClass("bg-neutral-bg");
  });

  it("tren kurs memakai ambang 1%", () => {
    expect(rateTrend(2.1)).toBe("weakening");
    expect(rateTrend(-1.5)).toBe("strengthening");
    expect(rateTrend(0.6)).toBe("stable");
  });

  it("badge kurs melemah", () => {
    render(<RateChangeBadge changePercent={2.1} />);
    expect(screen.getByText(/Kurs melemah 2,1%/)).toHaveClass("bg-alert-bg");
  });
});
