import { goalFormSchema } from "../goal";
import { addDays, todayWIB } from "@/lib/format";

const valid = {
  destinationCountry: " Australia ",
  targetCurrency: "AUD",
  targetDate: addDays(todayWIB(), 30),
  targetAmount: "25.000,50",
};

function errorsOf(input: Record<string, unknown>) {
  const result = goalFormSchema.safeParse(input);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

describe("goalFormSchema", () => {
  it("nilai valid diubah ke format API", () => {
    expect(goalFormSchema.parse(valid)).toEqual({
      destinationCountry: "Australia",
      targetCurrency: "AUD",
      targetDate: valid.targetDate,
      targetAmount: "25000.50",
    });
  });

  it("negara boleh kosong, maksimal 100 karakter", () => {
    expect(errorsOf({ ...valid, destinationCountry: "" })).toEqual({});
    expect(errorsOf({ ...valid, destinationCountry: "a".repeat(101) })).toEqual({
      destinationCountry: "Negara tujuan maksimal 100 karakter",
    });
  });

  it("mata uang wajib dan harus didukung", () => {
    expect(errorsOf({ ...valid, targetCurrency: "" })).toEqual({ targetCurrency: "Pilih mata uang tujuan" });
    expect(errorsOf({ ...valid, targetCurrency: "IDR" })).toEqual({ targetCurrency: "Pilih mata uang tujuan" });
  });

  it("tanggal harus setelah hari ini (WIB)", () => {
    expect(errorsOf({ ...valid, targetDate: todayWIB() })).toEqual({
      targetDate: "Tanggal keberangkatan harus setelah hari ini",
    });
    expect(errorsOf({ ...valid, targetDate: "" })).toEqual({ targetDate: "Tanggal keberangkatan wajib diisi" });
  });

  it("nominal wajib, > 0, maks. 12 digit", () => {
    expect(errorsOf({ ...valid, targetAmount: "" })).toEqual({ targetAmount: "Dana yang dibutuhkan wajib diisi" });
    expect(errorsOf({ ...valid, targetAmount: "0" })).toEqual({
      targetAmount: "Dana yang dibutuhkan harus lebih dari 0",
    });
    expect(errorsOf({ ...valid, targetAmount: "1.000.000.000.000" })).toEqual({
      targetAmount: "Dana maksimal 12 digit dengan 2 angka desimal",
    });
  });
});
