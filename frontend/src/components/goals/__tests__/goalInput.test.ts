import { toCreateInput, toUpdateInput } from "../goalInput";
import { goalFixture } from "@/test/mockAdapter";
import type { Goal } from "@/types/api";

const goal = goalFixture() as Goal;
const same = { destinationCountry: "Australia", targetCurrency: "AUD" as const, targetDate: "2027-07-01", targetAmount: "25000.5" };

describe("goalInput", () => {
  it("create: negara kosong dihapus", () => {
    expect(toCreateInput({ ...same, destinationCountry: "" })).toEqual({
      targetCurrency: "AUD",
      targetDate: "2027-07-01",
      targetAmount: "25000.5",
    });
  });

  it("update: tanpa perubahan → objek kosong (25000.5 = 25000.50)", () => {
    expect(toUpdateInput(same, goal)).toEqual({});
  });

  it("update: hanya field yang berubah, negara dikosongkan → null", () => {
    expect(toUpdateInput({ ...same, destinationCountry: "", targetAmount: "30000" }, goal)).toEqual({
      destinationCountry: null,
      targetAmount: "30000",
    });
  });
});
