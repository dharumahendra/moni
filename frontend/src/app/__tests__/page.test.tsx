import { render, screen } from "@testing-library/react";
import Home from "../page";

describe("Home", () => {
  it("menampilkan nama aplikasi", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: "MONI" })).toBeInTheDocument();
  });
});
