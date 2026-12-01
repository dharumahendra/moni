import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../Button";

describe("Button", () => {
  it("default type=button supaya tidak submit form tanpa sengaja", () => {
    render(<Button>Simpan target</Button>);
    expect(screen.getByRole("button", { name: "Simpan target" })).toHaveAttribute("type", "button");
  });

  it("loading menonaktifkan tombol dan mengganti label", async () => {
    const onClick = jest.fn();
    render(
      <Button loading loadingLabel="Terkirim…" onClick={onClick}>
        Kirim
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Terkirim…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
