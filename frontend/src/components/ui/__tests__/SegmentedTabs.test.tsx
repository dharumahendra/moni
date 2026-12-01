import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SegmentedTabs } from "../SegmentedTabs";

function Harness() {
  const [value, setValue] = useState<"masuk" | "daftar">("masuk");
  return (
    <SegmentedTabs
      label="Mode autentikasi"
      value={value}
      onChange={setValue}
      options={[
        { value: "masuk", label: "Masuk" },
        { value: "daftar", label: "Daftar" },
      ]}
    />
  );
}

describe("SegmentedTabs", () => {
  it("klik mengganti tab aktif", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("tab", { name: "Daftar" }));
    expect(screen.getByRole("tab", { name: "Daftar" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Masuk" })).toHaveAttribute("aria-selected", "false");
  });

  it("panah kanan pindah tab dan fokus", async () => {
    render(<Harness />);
    screen.getByRole("tab", { name: "Masuk" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    const daftar = screen.getByRole("tab", { name: "Daftar" });
    expect(daftar).toHaveAttribute("aria-selected", "true");
    expect(daftar).toHaveFocus();
  });
});
