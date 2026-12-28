import { expect, test } from "vitest";
import { cartTotal, cashSuggestions, change, type CartLine } from "@/lib/sales/cart";
import { formatDate } from "@/lib/format";

const line = (part: Partial<CartLine>): CartLine => ({ productId: "p", name: "Pomade", unitPriceIdr: 85000, qty: 1, stock: 10, ...part });

test("total menjumlahkan layanan dan produk", () => {
  expect(cartTotal(45000, [line({ qty: 2 })])).toBe(215000);
  expect(cartTotal(0, [])).toBe(0);
});

test("kembalian, atau null jika uangnya kurang", () => {
  expect(change(215000, 220000)).toBe(5000);
  expect(change(215000, 215000)).toBe(0);
  expect(change(215000, 200000)).toBeNull();
});

test.each([
  [45000, [45000, 50000, 100000]],
  [215000, [215000, 220000, 250000, 300000]],
  [100000, [100000]],
])("saran uang untuk %i", (total, expected) => {
  expect(cashSuggestions(total)).toEqual(expected);
});

test("tanggal toko ditulis pendek tanpa bergeser hari", () => {
  expect(formatDate("2026-12-24")).toBe("Kam, 24 Des");
});
