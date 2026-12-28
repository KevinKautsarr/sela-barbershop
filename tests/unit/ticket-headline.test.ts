import { expect, test } from "vitest";
import { ticketHeadline } from "@/lib/queue/headline";
import type { TicketView } from "@/lib/queue/types";

const view = (over: Partial<TicketView>): TicketView => ({
  number: 14,
  status: "waiting",
  customerName: "Budi",
  serviceName: "Potong",
  priceIdr: 45000,
  preferredBarberName: null,
  preferredUnavailable: false,
  pollMs: 5000,
  barber: null,
  ahead: 2,
  wait: { low: 20, high: 40 },
  shop: { name: "Sela", address: "Jl. Contoh" },
  holdUntil: null, reviewed: false,
  serverTime: "2026-12-24T07:00:00Z",
  ...over,
});
const bayu = { name: "Bayu", chairNo: 2 };

test.each<[string, Partial<TicketView>]>([
  ["2 orang lagi sebelum kamu", {}],
  ["Kamu berikutnya. Merapat ke toko, ya.", { ahead: 0 }],
  ["Bayu sedang tidak menerima pelanggan.", { ahead: null, preferredUnavailable: true, preferredBarberName: "Bayu" }],
  ["Belum ada kapster yang siap.", { ahead: null }],
  ["Giliranmu. Silakan ke Kursi 2, Bayu.", { status: "called", barber: bayu, ahead: null }],
  ["Sedang dilayani Bayu.", { status: "serving", barber: bayu, ahead: null }],
  ["Selesai. Terima kasih sudah mampir.", { status: "done", barber: bayu, ahead: null }],
  ["Nomormu terlewat. Temui petugas untuk masuk antrean lagi.", { status: "skipped", ahead: null }],
  ["Nomormu sudah dibatalkan.", { status: "cancelled", ahead: null }],
])("%s", (expected, over) => {
  expect(ticketHeadline(view(over))).toBe(expected);
});
