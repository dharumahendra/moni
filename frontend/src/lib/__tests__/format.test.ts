import {
  addDays,
  daysBetween,
  formatDayLabel,
  formatMonth,
  monthRange,
  shiftMonth,
  formatCurrency,
  formatDate,
  formatIDR,
  formatNumber,
  formatPercent,
  todayWIB,
} from "../format";

describe("formatIDR", () => {
  it("memakai titik ribuan dan prefix Rp", () => {
    expect(formatIDR("150000")).toBe("Rp 150.000");
    expect(formatIDR(1500000)).toBe("Rp 1.500.000");
  });

  it("membulatkan desimal untuk tampilan", () => {
    expect(formatIDR("303797.47")).toBe("Rp 303.797");
  });

  it("menjaga presisi angka besar dari string", () => {
    expect(formatIDR("123456789012345678")).toBe("Rp 123.456.789.012.345.678");
  });
});

describe("formatCurrency", () => {
  it("memakai kode mata uang tujuan", () => {
    expect(formatCurrency("25000.50", "AUD")).toBe("AUD 25.000,50");
    expect(formatCurrency("4000", "AUD")).toBe("AUD 4.000");
  });

  it("JPY tanpa desimal", () => {
    expect(formatCurrency("900000", "JPY")).toBe("JPY 900.000");
  });
});

describe("formatNumber & formatPercent", () => {
  it("format angka biasa", () => {
    expect(formatNumber("10526.32")).toBe("10.526,32");
  });

  it("menyertakan tanda", () => {
    expect(formatPercent(2.1)).toBe("+2,1%");
    expect(formatPercent(-0.8)).toBe("−0,8%");
    expect(formatPercent(0)).toBe("0,0%");
  });
});

describe("formatDate", () => {
  it("tanggal tanpa jam tidak bergeser hari", () => {
    expect(formatDate("2026-12-01")).toBe("1 Des 2026");
  });

  it("timestamp ditampilkan dalam WIB", () => {
    // 2026-12-01 18:00 UTC = 2 Des 01:00 WIB
    expect(formatDate("2026-12-01T18:00:00.000Z")).toBe("2 Des 2026");
  });
});

describe("todayWIB", () => {
  it("memakai zona waktu Asia/Jakarta", () => {
    expect(todayWIB(new Date("2026-12-01T16:59:00.000Z"))).toBe("2026-12-01");
    expect(todayWIB(new Date("2026-12-01T17:00:00.000Z"))).toBe("2026-12-02");
  });
});

describe("daysBetween & addDays", () => {
  it("menghitung hari kalender", () => {
    expect(daysBetween("2026-12-01", "2027-07-01")).toBe(212);
    expect(daysBetween("2026-12-01", "2026-12-01")).toBe(0);
    expect(daysBetween("2026-12-02", "2026-12-01")).toBe(-1);
  });

  it("menambah hari melewati bulan/tahun", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("bulan & label hari", () => {
  it("rentang bulan termasuk Februari kabisat", () => {
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  it("geser bulan melewati tahun", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(formatMonth("2026-12")).toBe("Desember 2026");
  });

  it("label hari relatif terhadap hari ini", () => {
    expect(formatDayLabel("2026-12-01", "2026-12-01")).toBe("Hari ini");
    expect(formatDayLabel("2026-11-30", "2026-12-01")).toBe("Kemarin");
    expect(formatDayLabel("2026-11-27", "2026-12-01")).toBe("Jumat, 27 Nov");
    expect(formatDayLabel("2025-11-27", "2026-12-01")).toBe("Kamis, 27 Nov 2025");
  });
});
