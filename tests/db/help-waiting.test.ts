import { beforeEach, expect, test } from "vitest";
import { nobody, ids, must, reload, resetDb, signInAs, take, taken } from "./helpers";

beforeEach(() => resetDb());

async function move(login: Parameters<typeof signInAs>[0], id: string, action: string) {
  const { error } = await (await signInAs(login)).rpc("transition_ticket", { p_ticket_id: id, p_action: action });
  return error?.message ?? null;
}

test("pindah ke siapa saja tanpa kehilangan posisi", async () => {
  const joko = await taken({ source: "staff", device: null, barber: ids.rian });
  expect(await move("kasir", joko.id, "release")).toBeNull();
  const after = await reload(joko.id);
  expect(after).toMatchObject({ status: "waiting", preferred_barber_id: null });
  expect(after.queued_at).toBe(joko.queued_at);
});

test("membatalkan nomor yang menunggu", async () => {
  const extra = await taken({ source: "staff", device: null });
  expect(await move("kasir", extra.id, "cancel")).toBeNull();
  expect((await reload(extra.id)).status).toBe("cancelled");
});

test.each(["release", "cancel"])("%s ditolak setelah dipanggil", async (action) => {
  const ticket = await taken();
  must(await (await signInAs("rian")).rpc("call_next", { p_barber_id: ids.rian }));
  expect(await move("kasir", ticket.id, action)).toBe("INVALID_TRANSITION");
});

test("fungsi yang diperbarui tetap tertutup untuk umum", async () => {
  const id = crypto.randomUUID();
  expect((await take({}, nobody)).code).toBe("42501");
  expect((await take({}, await signInAs("kasir"))).code).toBe("42501");
  expect((await nobody.rpc("transition_ticket", { p_ticket_id: id, p_action: "cancel" })).error?.message).toBe("NOT_STAFF");
});
