/** Nomor HP Indonesia menjadi format wa.me ("628..."), atau null jika bukan nomor HP. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s().+-]/g, "").replace(/^0/, "62");
  return /^628\d{8,11}$/.test(digits) ? digits : null;
}
