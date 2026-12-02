import { cn } from "../cn";

describe("cn", () => {
  it("class pemanggil menang atas class bawaan yang bentrok", () => {
    expect(cn("border border-transparent text-alert", "border-alert")).toBe("border text-alert border-alert");
    expect(cn("h-10 rounded-lg", "h-[46px] rounded-xl")).toBe("h-[46px] rounded-xl");
  });

  it("ukuran teks kustom tidak bentrok dengan warna teks", () => {
    expect(cn("text-caption text-muted")).toBe("text-caption text-muted");
    expect(cn("text-body font-bold", "text-caption")).toBe("font-bold text-caption");
    expect(cn("text-h3 text-ink", "text-primary")).toBe("text-h3 text-primary");
  });
});
