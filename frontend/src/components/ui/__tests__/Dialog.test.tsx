import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "../Dialog";

function setup(props: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  const utils = render(
    <ConfirmDialog
      open
      title="Batalkan target?"
      description="Tidak bisa diubah lagi."
      confirmLabel="Batalkan target"
      cancelLabel="Kembali"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onConfirm, onCancel, ...utils };
}

describe("ConfirmDialog", () => {
  it("terbuka dengan judul dan deskripsi yang terhubung", () => {
    setup();
    const dialog = screen.getByRole("dialog", { name: "Batalkan target?" });
    expect(dialog).toHaveAttribute("open");
    expect(dialog).toHaveAccessibleDescription("Tidak bisa diubah lagi.");
  });

  it("tombol konfirmasi dan kembali memanggil handler", async () => {
    const { onConfirm, onCancel } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Batalkan target" }));
    await userEvent.click(screen.getByRole("button", { name: "Kembali" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("Esc menutup, kecuali saat loading", () => {
    const { onCancel, rerender } = setup();
    fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    rerender(
      <ConfirmDialog
        open
        loading
        title="Batalkan target?"
        confirmLabel="Batalkan target"
        cancelLabel="Kembali"
        onConfirm={jest.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("menampilkan error server", () => {
    setup({ error: "Target tidak ditemukan" });
    expect(screen.getByRole("alert")).toHaveTextContent("Target tidak ditemukan");
  });

  it("tertutup → isi tidak dirender", () => {
    setup({ open: false });
    expect(screen.queryByText("Batalkan target?")).not.toBeInTheDocument();
  });
});
