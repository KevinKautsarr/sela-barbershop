import { expect, test } from "vitest";
import { latestCalled } from "@/lib/queue/latest-called";
import type { PublicBarber } from "@/lib/queue/types";

const barber = (id: string, current: PublicBarber["current"]): PublicBarber => ({
  id, name: id, chairNo: 1, specialty: null, photoUrl: null, status: "available", current, wait: null, rating: null,
});

test("mengambil panggilan terbaru, mengabaikan yang sudah dilayani", () => {
  const list = [
    barber("a", { number: 1, status: "called", calledAt: "2026-12-24T07:00:00.000Z" }),
    barber("b", { number: 2, status: "called", calledAt: "2026-12-24T07:05:00.000Z" }),
    barber("c", { number: 3, status: "serving", calledAt: "2026-12-24T07:09:00.000Z" }),
  ];
  expect(latestCalled(list)?.id).toBe("b");
});

test("tidak ada panggilan", () => {
  expect(latestCalled([barber("a", null)])).toBeNull();
});
