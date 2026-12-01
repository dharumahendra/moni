import { amountInputToApi, apiToAmountInput, formatAmountInput } from "../amount";

describe("formatAmountInput", () => {
  it("memberi titik ribuan dan membuang karakter lain", () => {
    expect(formatAmountInput("25000")).toBe("25.000");
    expect(formatAmountInput("Rp 1.500.000")).toBe("1.500.000");
    expect(formatAmountInput("abc")).toBe("");
  });

  it("koma sebagai desimal, maksimal 2 angka", () => {
    expect(formatAmountInput("25000,5")).toBe("25.000,5");
    expect(formatAmountInput("25000,567")).toBe("25.000,56");
    expect(formatAmountInput(",5")).toBe("0,5");
    expect(formatAmountInput("12,3,4")).toBe("12,34");
  });

  it("membuang nol di depan", () => {
    expect(formatAmountInput("007")).toBe("7");
    expect(formatAmountInput("0")).toBe("0");
  });
});

describe("konversi ke/dari API", () => {
  it("tampilan → API", () => {
    expect(amountInputToApi("25.000,50")).toBe("25000.50");
    expect(amountInputToApi("25.000")).toBe("25000");
    expect(amountInputToApi("0,5")).toBe("0.5");
    expect(amountInputToApi("")).toBe("");
  });

  it("API → tampilan", () => {
    expect(apiToAmountInput("25000.50")).toBe("25.000,5");
    expect(apiToAmountInput("25000.00")).toBe("25.000");
    expect(apiToAmountInput("4000")).toBe("4.000");
  });
});
