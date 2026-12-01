import { estimateIdr, idrPerUnit } from "../rates";
import type { ExchangeRate } from "@/types/api";

const aud = { rate: "0.0001" } as ExchangeRate;

describe("rates", () => {
  it("idrPerUnit = 1 / rate", () => {
    expect(idrPerUnit(aud)).toBeCloseTo(10000);
    expect(idrPerUnit(undefined)).toBeNull();
    expect(idrPerUnit({ rate: "0" } as ExchangeRate)).toBeNull();
  });

  it("perkiraan Rupiah hanya untuk nominal valid", () => {
    expect(estimateIdr("2.5", aud)).toBeCloseTo(25000);
    expect(estimateIdr("", aud)).toBeNull();
    expect(estimateIdr("abc", aud)).toBeNull();
    expect(estimateIdr("100", undefined)).toBeNull();
  });
});
