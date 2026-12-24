import { expect, test } from "vitest";
import { queueErrorMessage, toQueueError } from "@/lib/queue/errors";

test("pesan dari Postgres dikenali", () => {
  expect(toQueueError({ message: "QUEUE_FULL", code: "P0001" })).toBe("QUEUE_FULL");
});

test.each([{ message: "connection refused" }, new Error("toString"), null, undefined, "QUEUE"])(
  "%s menjadi UNKNOWN",
  (error) => {
    expect(toQueueError(error)).toBe("UNKNOWN");
  },
);

test("teks yang dilihat pengguna", () => {
  expect(queueErrorMessage("QUEUE_FULL")).toBe("Antrean penuh untuk saat ini. Coba lagi sebentar lagi.");
  expect(queueErrorMessage("INVALID_NAME")).toBe("Isi nama panggilan, maksimal 40 karakter.");
  expect(queueErrorMessage("UNKNOWN")).toBe("Belum berhasil. Coba lagi.");
});
