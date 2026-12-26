import { beforeEach, describe, expect, test } from "vitest";
import { admin, daysAgo, ids, must, reload, resetDb, signInAs, taken, type Ticket } from "./helpers";
import type { Client } from "./client";

beforeEach(() => resetDb());

async function call(client: Client, barberId: string) {
  const { data, error } = await client.rpc("call_next", { p_barber_id: barberId });
  return { ticket: (data as Ticket[] | null)?.[0] ?? null, error: error?.message ?? null };
}

async function move(client: Client, id: string, action: string) {
  const { error } = await client.rpc("transition_ticket", { p_ticket_id: id, p_action: action });
  return error?.message ?? null;
}

describe("memanggil", () => {
  test("dua kapster yang menekan bersamaan mendapat nomor berbeda", async () => {
    const [rian, bayu] = await Promise.all([signInAs("rian"), signInAs("bayu")]);
    for (let i = 0; i < 10; i++) {
      await resetDb();
      await taken();
      await taken();
      const [a, b] = await Promise.all([call(rian, ids.rian), call(bayu, ids.bayu)]);
      expect([a.ticket?.number, b.ticket?.number].sort()).toEqual([1, 2]);
    }
  });

  test("ketukan ganda hanya memanggil satu pelanggan", async () => {
    const rian = await signInAs("rian");
    await taken();
    await taken();
    const results = await Promise.all([call(rian, ids.rian), call(rian, ids.rian)]);
    expect(results.filter((r) => r.ticket)).toHaveLength(1);
    expect(results.find((r) => !r.ticket)?.error).toBe("BARBER_BUSY");
    const called = must(await admin.from("tickets").select("id").eq("status", "called"));
    expect(called).toHaveLength(1);
  });

  test("nomor yang memilih kapster lain dilewati", async () => {
    await taken({ barber: ids.bayu });
    await taken();
    expect((await call(await signInAs("rian"), ids.rian)).ticket?.number).toBe(2);
    expect((await call(await signInAs("bayu"), ids.bayu)).ticket?.number).toBe(1);
  });

  test("antrean kosong bukan kesalahan", async () => {
    expect(await call(await signInAs("rian"), ids.rian)).toEqual({ ticket: null, error: null });
  });

  test("kapster yang istirahat tidak bisa memanggil", async () => {
    const rian = await signInAs("rian");
    await taken();
    must(await rian.rpc("set_barber_status", { p_barber_id: ids.rian, p_status: "break" }));
    expect((await call(rian, ids.rian)).error).toBe("BARBER_UNAVAILABLE");
  });

  test("layanan kemarin yang lupa diselesaikan tidak menghalangi hari ini", async () => {
    const rian = await signInAs("rian");
    const old = await taken();
    await call(rian, ids.rian);
    expect(await move(rian, old.id, "start")).toBeNull();
    must(await admin.from("tickets").update({ service_date: daysAgo(1), number: 99 }).eq("id", old.id).select());

    await taken({ source: "staff", device: null });
    must(await admin.from("tickets").update({ status: "serving" }).eq("id", old.id).select());
    expect((await call(rian, ids.rian)).ticket).not.toBeNull();
    expect((await reload(old.id)).status).toBe("cancelled");
  });
});

describe("izin", () => {
  test("kapster hanya untuk kursinya sendiri; kasir dan pemilik untuk semua", async () => {
    await taken();
    await taken();
    expect((await call(await signInAs("rian"), ids.bayu)).error).toBe("NOT_STAFF");
    expect((await call(await signInAs("kasir"), ids.bayu)).ticket?.number).toBe(1);
    expect((await call(await signInAs("owner"), ids.dimas)).ticket?.number).toBe(2);
  });

  test("kapster tidak bisa mengubah nomor milik kapster lain", async () => {
    const ticket = await taken();
    await call(await signInAs("bayu"), ids.bayu);
    expect(await move(await signInAs("rian"), ticket.id, "start")).toBe("NOT_STAFF");
  });

  test("kapster tidak bisa mengubah status kapster lain", async () => {
    const rian = await signInAs("rian");
    const { error } = await rian.rpc("set_barber_status", { p_barber_id: ids.bayu, p_status: "off" });
    expect(error?.message).toBe("NOT_STAFF");
  });
});

describe("perubahan status", () => {
  test("alur lengkap mencatat waktunya", async () => {
    const rian = await signInAs("rian");
    const ticket = await taken();
    await call(rian, ids.rian);
    expect(await move(rian, ticket.id, "start")).toBeNull();
    expect(await move(rian, ticket.id, "finish")).toBeNull();
    const row = must(await admin.from("tickets").select("*").eq("id", ticket.id).single());
    expect(row).toMatchObject({ status: "done", barber_id: ids.rian });
    expect([row.called_at, row.started_at, row.finished_at].every(Boolean)).toBe(true);
  });

  test("'return' mengembalikan ke depan, 'requeue' menaruh di belakang", async () => {
    const rian = await signInAs("rian");
    const first = await taken();
    const second = await taken();

    await call(rian, ids.rian);
    expect(await move(rian, first.id, "return")).toBeNull();
    expect(await reload(first.id)).toMatchObject({ status: "waiting", barber_id: null, queued_at: first.queued_at });
    expect((await call(rian, ids.rian)).ticket?.id).toBe(first.id);

    expect(await move(rian, first.id, "skip")).toBeNull();
    expect(await move(rian, first.id, "requeue")).toBeNull();
    expect((await call(rian, ids.rian)).ticket?.id).toBe(second.id);
  });

  test.each(["start", "finish", "skip", "return", "requeue", "terbang"])(
    "'%s' pada nomor yang masih menunggu ditolak",
    async (action) => {
      const ticket = await taken();
      expect(await move(await signInAs("owner"), ticket.id, action)).toBe("INVALID_TRANSITION");
    },
  );

  test("requeue ditolak jika perangkat sudah punya nomor baru", async () => {
    const rian = await signInAs("rian");
    const device = crypto.randomUUID();
    const first = await taken({ device });
    await call(rian, ids.rian);
    await move(rian, first.id, "skip");
    await taken({ device });
    expect(await move(rian, first.id, "requeue")).toBe("ALREADY_QUEUED");
  });

  test("pembatalan yang bersamaan dengan panggilan tidak meninggalkan dua pemegang", async () => {
    const rian = await signInAs("rian");
    for (let i = 0; i < 10; i++) {
      await resetDb();
      const ticket = await taken();
      await Promise.all([admin.rpc("cancel_ticket", { p_token: ticket.token }), call(rian, ids.rian)]);
      expect((await reload(ticket.id)).status).toBe("cancelled");
    }
  });
});

describe("mengurungkan selesai", () => {
  async function finished() {
    const rian = await signInAs("rian");
    const ticket = await taken();
    await call(rian, ids.rian);
    expect(await move(rian, ticket.id, "start")).toBeNull();
    const { started_at } = (await reload(ticket.id)) as Ticket & { started_at: string };
    expect(await move(rian, ticket.id, "finish")).toBeNull();
    return { rian, ticket, started_at };
  }

  test("kembali dilayani dengan waktu mulai yang sama", async () => {
    const { rian, ticket, started_at } = await finished();
    expect(await move(rian, ticket.id, "reopen")).toBeNull();
    expect(await reload(ticket.id)).toMatchObject({ status: "serving", barber_id: ids.rian, started_at, finished_at: null });
  });

  test("hanya dalam dua menit", async () => {
    const { rian, ticket } = await finished();
    must(await admin.from("tickets").update({ finished_at: new Date(Date.now() - 121_000).toISOString() }).eq("id", ticket.id).select());
    expect(await move(rian, ticket.id, "reopen")).toBe("INVALID_TRANSITION");
  });

  test("ditolak jika kursinya sudah terisi lagi", async () => {
    const { rian, ticket } = await finished();
    await taken();
    await call(rian, ids.rian);
    expect(await move(rian, ticket.id, "reopen")).toBe("BARBER_BUSY");
    expect((await reload(ticket.id)).status).toBe("done");
  });

  test("kapster lain tidak bisa", async () => {
    const { ticket } = await finished();
    expect(await move(await signInAs("bayu"), ticket.id, "reopen")).toBe("NOT_STAFF");
  });

  test("ditolak jika pelanggannya sudah mengambil nomor baru", async () => {
    const rian = await signInAs("rian");
    const device = crypto.randomUUID();
    const ticket = await taken({ device });
    await call(rian, ids.rian);
    await move(rian, ticket.id, "start");
    await move(rian, ticket.id, "finish");
    await taken({ device });
    expect(await move(rian, ticket.id, "reopen")).toBe("ALREADY_QUEUED");
  });
});
