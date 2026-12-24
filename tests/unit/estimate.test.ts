import { describe, expect, test } from "vitest";
import { remainingMinutes, simulateQueue, toRange, waitForNew, type SimBarber, type SimTicket } from "@/lib/queue/estimate";

const A: SimBarber = { id: "A", status: "available", busyMinutes: 10 };
const B: SimBarber = { id: "B", status: "available", busyMinutes: 0 };
const t = (id: string, preferredBarberId: string | null, durationMin: number): SimTicket => ({
  id,
  preferredBarberId,
  durationMin,
});
const queue = [t("1", null, 30), t("2", "A", 20), t("3", null, 30)];

describe("simulateQueue", () => {
  test("mengikuti aturan panggil: kapster tercepat mengambil nomor pertama yang cocok", () => {
    expect(simulateQueue([A, B], queue)).toEqual(
      new Map([
        ["1", { startMin: 0, ahead: 0 }],
        ["2", { startMin: 10, ahead: 1 }],
        ["3", { startMin: 30, ahead: 2 }],
      ]),
    );
  });

  test("nomor yang memilih kapster istirahat tidak punya estimasi dan tidak menahan yang lain", () => {
    expect(simulateQueue([{ ...A, status: "break" }, B], queue)).toEqual(
      new Map([
        ["1", { startMin: 0, ahead: 0 }],
        ["3", { startMin: 30, ahead: 1 }],
      ]),
    );
  });

  test("yang datang belakangan bisa lebih dulu jika kapsternya kosong", () => {
    const result = simulateQueue([{ ...A, busyMinutes: 60 }, B], [t("1", "A", 30), t("2", "B", 30)]);
    expect(result.get("1")).toEqual({ startMin: 60, ahead: 1 });
    expect(result.get("2")).toEqual({ startMin: 0, ahead: 0 });
  });

  test("tidak mengubah masukan", () => {
    const barbers = [{ ...B }];
    simulateQueue(barbers, queue);
    expect(barbers).toEqual([B]);
    expect(queue).toHaveLength(3);
  });
});

test.each([
  [0, { low: 0, high: 5 }],
  [30, { low: 20, high: 40 }],
  [60, { low: 45, high: 75 }],
])("%i menit menjadi rentang jujur", (minutes, range) => {
  expect(toRange(minutes)).toEqual(range);
});

describe("waitForNew", () => {
  test("menghitung untuk pelanggan yang baru akan mengambil nomor", () => {
    expect(waitForNew([B], [t("1", null, 30)], null)).toEqual({ low: 20, high: 40 });
    expect(waitForNew([A, B], [], "B")).toEqual({ low: 0, high: 5 });
  });

  test("null jika tidak ada kapster yang bisa melayani", () => {
    expect(waitForNew([], [], null)).toBeNull();
    expect(waitForNew([{ ...B, status: "off" }], [], "B")).toBeNull();
  });
});

describe("remainingMinutes", () => {
  const now = new Date("2026-12-24T07:00:00Z");
  const startedAt = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

  test("berkurang selama dilayani", () => {
    expect(remainingMinutes({ status: "serving", durationMin: 30, startedAt: startedAt(10) }, now)).toBe(20);
  });
  test("minimal 5 menit ketika molor", () => {
    expect(remainingMinutes({ status: "serving", durationMin: 30, startedAt: startedAt(50) }, now)).toBe(5);
  });
  test("durasi penuh ketika baru dipanggil", () => {
    expect(remainingMinutes({ status: "called", durationMin: 30, startedAt: null }, now)).toBe(30);
  });
});
