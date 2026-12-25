import { beforeEach, describe, expect, test } from "vitest";
import { getQueueSnapshot, getTicketView } from "@/lib/queue/snapshot";
import { admin, anon, ids, must, resetDb, signInAs, take, taken } from "./helpers";

beforeEach(() => resetDb());

const call = async (login: "rian" | "bayu", barberId: string) =>
  must(await (await signInAs(login)).rpc("call_next", { p_barber_id: barberId }));

describe("getQueueSnapshot", () => {
  test("tidak memuat data pribadi", async () => {
    const ticket = await taken({ name: "Budi Rahasia", phone: "6281234567890", note: "fade tipis" });
    await call("rian", ids.rian);
    const raw = JSON.stringify(await getQueueSnapshot());
    for (const secret of ["Budi Rahasia", "6281234567890", "fade tipis", ticket.token, ticket.id]) {
      expect(raw).not.toContain(secret);
    }
  });

  test("menampilkan yang dipanggil, jumlah menunggu, dan urutan berikutnya", async () => {
    for (let i = 0; i < 8; i++) await taken();
    await call("rian", ids.rian);
    const snapshot = await getQueueSnapshot();
    expect(snapshot.waitingCount).toBe(7);
    expect(snapshot.nextNumbers).toEqual([2, 3, 4, 5, 6]);
    expect(snapshot.barbers.map((b) => [b.name, b.current?.number ?? null, b.current?.status ?? null])).toEqual([
      ["Rian", 1, "called"],
      ["Bayu", null, null],
      ["Dimas", null, null],
    ]);
    expect(snapshot.shop.closed).toBeNull();
  });

  test("urutan berikutnya mengikuti siapa yang dipanggil lebih dulu, bukan nomor terkecil", async () => {
    must(await admin.from("barbers").update({ status: "off" }).eq("id", ids.dimas).select());
    await taken();
    await call("rian", ids.rian);
    await taken({ barber: ids.rian });
    await taken({ barber: ids.bayu });
    expect((await getQueueSnapshot()).nextNumbers).toEqual([3, 2]);
  });

  test("kapster dan layanan nonaktif tidak tampil", async () => {
    must(await admin.from("barbers").update({ is_active: false }).eq("id", ids.dimas).select());
    must(await admin.from("services").update({ is_active: false }).eq("id", ids.potongCuci).select());
    const snapshot = await getQueueSnapshot();
    expect(snapshot.barbers.map((b) => b.name)).toEqual(["Rian", "Bayu"]);
    expect(snapshot.services.map((s) => s.name)).not.toContain("Potong + cuci");
  });

  test("membedakan tutup dan penuh", async () => {
    await resetDb({ is_open: false });
    expect((await getQueueSnapshot()).shop.closed).toBe("closed");
    await resetDb({ max_waiting: 1 });
    await taken();
    expect((await getQueueSnapshot()).shop.closed).toBe("full");
  });

  test("tidak ada kapster yang siap: estimasi kosong", async () => {
    must(await admin.from("barbers").update({ status: "break" }).gte("chair_no", 0).select());
    const snapshot = await getQueueSnapshot();
    expect(snapshot.anyWait).toBeNull();
    expect(snapshot.barbers.every((b) => b.wait === null)).toBe(true);
  });
});

describe("getTicketView", () => {
  test("posisi dan estimasi pelanggan", async () => {
    must(await admin.from("barbers").update({ status: "off" }).in("id", [ids.bayu, ids.dimas]).select());
    await taken();
    const mine = await taken({ name: "Sari" });
    expect(await getTicketView(mine.token)).toMatchObject({
      number: 2,
      status: "waiting",
      customerName: "Sari",
      serviceName: "Potong",
      priceIdr: 45000,
      ahead: 1,
      wait: { low: 20, high: 40 },
      preferredBarberName: null,
      preferredUnavailable: false,
      barber: null,
    });
  });

  test("kapster pilihan yang istirahat diberitahukan", async () => {
    const mine = await taken({ barber: ids.bayu });
    must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.bayu).select());
    expect(await getTicketView(mine.token)).toMatchObject({
      preferredBarberName: "Bayu",
      preferredUnavailable: true,
      wait: null,
      ahead: null,
    });
  });

  test("setelah dipanggil menyebut kursi", async () => {
    const mine = await taken();
    await call("bayu", ids.bayu);
    expect(await getTicketView(mine.token)).toMatchObject({
      status: "called",
      barber: { name: "Bayu", chairNo: 2 },
      ahead: null,
      preferredUnavailable: false,
    });
  });

  test.each(["bukan-uuid", "", crypto.randomUUID()])("token %j tidak ditemukan", async (token) => {
    expect(await getTicketView(token)).toBeNull();
  });
});

test("perubahan nomor mengirim sinyal tanpa data", async () => {
  const messages: unknown[] = [];
  let received!: () => void;
  const signal = new Promise<void>((resolve) => (received = resolve));
  const channel = anon.channel("queue").on("broadcast", { event: "changed" }, (message) => {
    messages.push(message.payload);
    received();
  });
  await new Promise<void>((resolve, reject) =>
    channel.subscribe((status, error) => {
      if (status === "SUBSCRIBED") resolve();
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") reject(error ?? new Error(status));
    }),
  );
  try {
    // Setelah db reset, sinyal pertama bisa hilang selagi Realtime menyiapkan alirannya.
    for (let i = 0; i < 10 && messages.length === 0; i++) {
      expect((await take({ name: "Budi Rahasia" })).error).toBeNull();
      await Promise.race([signal, new Promise((resolve) => setTimeout(resolve, 1000))]);
    }
    expect(messages.length).toBeGreaterThan(0);
    expect(JSON.stringify(messages)).not.toContain("Budi");
  } finally {
    await anon.removeChannel(channel);
  }
});

test("waktu data dicatat sebelum membaca, supaya jawaban lambat tidak dianggap terbaru", async () => {
  const pending = getQueueSnapshot();
  const asked = Date.now();
  expect(Date.parse((await pending).serverTime)).toBeLessThanOrEqual(asked);
});
