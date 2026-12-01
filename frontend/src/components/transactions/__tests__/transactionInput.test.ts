import { toCreateTransaction, toTransactionForm, toUpdateTransaction } from "../transactionInput";
import { transactionFixture } from "@/test/mockAdapter";
import type { Transaction } from "@/types/api";

const tx = transactionFixture() as Transaction;
const same = { type: "EXPENSE" as const, amount: "35000", categoryId: "c-kopi", description: "Kopi susu", date: "2026-12-01" };

describe("transactionInput", () => {
  it("form awal dari transaksi", () => {
    expect(toTransactionForm(tx)).toEqual({ ...same, amount: "35.000" });
  });

  it("create: field opsional kosong tidak dikirim, pemasukan tanpa kategori", () => {
    expect(toCreateTransaction({ ...same, description: "", categoryId: "" })).toEqual({
      type: "EXPENSE",
      amount: "35000",
      date: "2026-12-01",
    });
    expect(toCreateTransaction({ ...same, type: "INCOME" })).not.toHaveProperty("categoryId");
  });

  it("update: hanya yang berubah; kosong → null; ganti ke pemasukan menghapus kategori", () => {
    expect(toUpdateTransaction({ ...same, amount: "35000.00" }, tx)).toEqual({});
    expect(toUpdateTransaction({ ...same, description: "" }, tx)).toEqual({ description: null });
    expect(toUpdateTransaction({ ...same, type: "INCOME" }, tx)).toEqual({ type: "INCOME", categoryId: null });
  });
});
