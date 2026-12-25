import { beforeEach, describe, expect, test } from "vitest";
import { admin, daysAgo, ids, must, reload, resetDb, take, taken } from "./helpers";

beforeEach(() => resetDb());

describe("penomoran", () => {
  test("20 pengambilan bersamaan mendapat nomor 1 sampai 20", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => take()));
    expect(results.map((r) => r.ticket?.number).sort((a, b) => a! - b!)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
  });

  test("kapasitas tidak terlewati saat 10 orang mendaftar bersamaan", async () => {
    await resetDb({ max_waiting: 3 });
    const results = await Promise.all(Array.from({ length: 10 }, () => take()));
    expect(results.filter((r) => r.ticket)).toHaveLength(3);
    expect(results.filter((r) => r.error).map((r) => r.error)).toEqual(Array(7).fill("QUEUE_FULL"));

    must(await admin.from("shop_settings").update({ max_waiting: 30 }).eq("id", 1).select());
    expect((await taken()).number).toBe(4);
  });
});

describe("satu nomor per perangkat", () => {
  test("pengambilan kedua ditolak selama nomor pertama aktif", async () => {
    const device = crypto.randomUUID();
    await taken({ device });
    expect((await take({ device })).error).toBe("ALREADY_QUEUED");
  });

  test("dua permintaan bersamaan hanya menghasilkan satu nomor", async () => {
    const device = crypto.randomUUID();
    const results = await Promise.all([take({ device }), take({ device })]);
    expect(results.filter((r) => r.ticket)).toHaveLength(1);
  });

  test("nomor kemarin yang masih menggantung tidak menghalangi hari ini", async () => {
    const device = crypto.randomUUID();
    const old = await taken({ device });
    must(await admin.from("tickets").update({ service_date: daysAgo(1) }).eq("id", old.id).select());
    await taken({ device });
    expect((await reload(old.id)).status).toBe("cancelled");
  });
});

describe("buka dan tutup", () => {
  test("antrean yang ditutup menolak pelanggan tetapi menerima petugas", async () => {
    await resetDb({ is_open: false });
    expect((await take()).error).toBe("SHOP_CLOSED");
    expect((await taken({ source: "staff", device: null })).number).toBe(1);
  });

  test("petugas boleh melebihi kapasitas", async () => {
    await resetDb({ max_waiting: 1 });
    await taken();
    expect((await take()).error).toBe("QUEUE_FULL");
    expect((await taken({ source: "staff", device: null })).number).toBe(2);
  });

  test("di luar jam buka ditolak", async () => {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" }).format(new Date()),
    );
    const closed = hour < 12 ? { open_time: "22:00", close_time: "23:00" } : { open_time: "01:00", close_time: "02:00" };
    await resetDb(closed);
    expect((await take()).error).toBe("SHOP_CLOSED");
  });
});

describe("pilihan layanan dan kapster", () => {
  test.each(["break", "off"])("kapster berstatus %s ditolak", async (status) => {
    must(await admin.from("barbers").update({ status }).eq("id", ids.bayu).select());
    expect((await take({ barber: ids.bayu })).error).toBe("BARBER_UNAVAILABLE");
  });

  test("layanan nonaktif ditolak", async () => {
    must(await admin.from("services").update({ is_active: false }).eq("id", ids.potong).select());
    expect((await take()).error).toBe("SERVICE_UNAVAILABLE");
  });

  test("harga di nomor tidak ikut berubah", async () => {
    const ticket = await taken();
    must(await admin.from("services").update({ price_idr: 99000 }).eq("id", ids.potong).select());
    expect((await reload(ticket.id)).price_idr).toBe(45000);
  });
});

describe("nama pelanggan", () => {
  test.each(["", "   ", "x".repeat(41)])("%j ditolak", async (name) => {
    expect((await take({ name })).error).toBe("INVALID_NAME");
  });

  test.each([
    ["  Budi   Santoso ", "Budi Santoso"],
    ["😀 Budi", "😀 Budi"],
    ["x".repeat(40), "x".repeat(40)],
  ])("%j tersimpan rapi", async (name, saved) => {
    expect((await taken({ name })).customer_name).toBe(saved);
  });
});

describe("privasi", () => {
  test("WA dan catatan dihapus setelah 30 hari", async () => {
    const [older, newer] = [
      await taken({ phone: "6281234567890", note: "fade tipis" }),
      await taken({ phone: "6281234567891", note: "poni" }),
    ];
    must(await admin.from("tickets").update({ service_date: daysAgo(31) }).eq("id", older.id).select());
    must(await admin.from("tickets").update({ service_date: daysAgo(30) }).eq("id", newer.id).select());
    await taken();
    expect(await reload(older.id)).toMatchObject({ phone: null, note: null });
    expect(await reload(newer.id)).toMatchObject({ phone: "6281234567891", note: "poni" });
  });
});

describe("aksi pelanggan lewat token", () => {
  test("membatalkan nomor sendiri", async () => {
    const ticket = await taken();
    must(await admin.rpc("cancel_ticket", { p_token: ticket.token }));
    expect((await reload(ticket.id)).status).toBe("cancelled");
    expect((await admin.rpc("cancel_ticket", { p_token: ticket.token })).error?.message).toBe("INVALID_TRANSITION");
  });

  test("token asing tidak ditemukan", async () => {
    const { error } = await admin.rpc("cancel_ticket", { p_token: crypto.randomUUID() });
    expect(error?.message).toBe("NOT_FOUND");
  });

  test("pindah ke siapa saja mempertahankan posisi", async () => {
    const ticket = await taken({ barber: ids.bayu });
    must(await admin.rpc("release_preference", { p_token: ticket.token }));
    const after = await reload(ticket.id);
    expect(after.preferred_barber_id).toBeNull();
    expect(after.queued_at).toBe(ticket.queued_at);
  });
});

test.each([
  ["spasi tanpa lebar", "\u200b\u200b"],
  ["penggabung saja", "\u200d\ufe0f"],
  ["pengisi Hangul", "\u3164"],
  ["braille kosong", "\u2800"],
])("nama yang tidak terlihat ditolak: %s", async (_label, name) => {
  expect((await take({ name })).error).toBe("INVALID_NAME");
});

test.each(["👨‍👩‍👧", "Ñandú", "李", "محمد", "7"])("nama yang terlihat diterima: %s", async (name) => {
  expect((await taken({ name })).customer_name).toBe(name);
});
