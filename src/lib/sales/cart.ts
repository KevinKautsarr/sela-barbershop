export type CartLine = { productId: string; name: string; unitPriceIdr: number; qty: number; stock: number };

export function cartTotal(servicePriceIdr: number, lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.unitPriceIdr * line.qty, servicePriceIdr);
}

/** null jika uangnya kurang. */
export function change(total: number, received: number): number | null {
  return received < total ? null : received - total;
}

/** Uang pas, lalu pecahan yang biasa disodorkan. */
export function cashSuggestions(total: number): number[] {
  return [...new Set([total, ...[10_000, 50_000, 100_000].map((note) => Math.ceil(total / note) * note)])];
}
