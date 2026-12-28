import { beforeEach, expect, test } from "vitest";
import { getQueueSnapshot, getTicketView } from "@/lib/queue/snapshot";
import { getPublicReviews } from "@/lib/reviews";
import { admin, ids, must, resetDb, signInAs, taken } from "./helpers";

beforeEach(() => resetDb());

async function done(barber: string = ids.rian, status = "done") {
  const ticket = await taken({ name: "Budi Rahasia" });
  must(await admin.from("tickets").update({ status, barber_id: barber, finished_at: new Date().toISOString() }).eq("id", ticket.id));
  return ticket;
}
const review = async (token: string, rating: number, comment: string | null = null) =>
  (await admin.rpc("submit_review", { p_token: token, p_rating: rating, p_comment: comment })).error?.message ?? null;
const rating = async () => (await getQueueSnapshot()).barbers.find((b) => b.id === ids.rian)!.rating;

test("satu ulasan per nomor, juga saat dikirim bersamaan", async () => {
  const { token } = await done();
  expect((await getTicketView(token))!.reviewed).toBe(false);
  expect((await Promise.all([review(token, 5), review(token, 4)])).sort()).toEqual(["ALREADY_REVIEWED", null]);
  expect((await getTicketView(token))!.reviewed).toBe(true);
});

test("hanya nomor yang sudah selesai", async () => {
  for (const status of ["called", "serving", "skipped", "cancelled"]) {
    const { token } = await done(ids.rian, status);
    expect(await review(token, 5)).toBe("INVALID_TRANSITION");
    must(await admin.from("tickets").update({ status: "cancelled" }).eq("token", token));
  }
  expect(await review(crypto.randomUUID(), 5)).toBe("NOT_FOUND");
});

test("rating dan panjang komentar dibatasi", async () => {
  const { token } = await done();
  for (const [stars, comment] of [[0, null], [6, null], [5, "a".repeat(281)]] as const) {
    expect(await review(token, stars, comment)).toBe("INVALID_REVIEW");
  }
  expect(await review(token, 5, `  ${"a".repeat(280)}  `)).toBeNull();
});

test("rata-rata per kapster, null jika belum ada", async () => {
  expect(await rating()).toBeNull();
  await review((await done()).token, 5);
  await review((await done()).token, 4);
  await review((await done(ids.bayu)).token, 1);
  expect(await rating()).toEqual({ average: 4.5, count: 2 });
});

test("komentar tampil tanpa nama; yang disembunyikan hilang tetapi ratingnya dihitung", async () => {
  await review((await done()).token, 5, "Rapi sekali");
  await review((await done()).token, 3);
  const hidden = await done();
  await review(hidden.token, 1, "Kasar");
  must(await (await signInAs("owner")).from("reviews").update({ is_hidden: true }).eq("ticket_id", hidden.id).select("ticket_id").single());
  const shown = await getPublicReviews(3);
  expect(shown).toMatchObject([{ rating: 5, comment: "Rapi sekali", barberName: "Rian" }]);
  expect(JSON.stringify([shown, await getQueueSnapshot()])).not.toContain("Budi Rahasia");
  expect(await rating()).toEqual({ average: 3, count: 3 });
});

test("nomor yang diurungkan setelah diulas tetap punya satu ulasan", async () => {
  const ticket = await done();
  await review(ticket.token, 5);
  const rian = await signInAs("rian");
  for (const action of ["reopen", "finish"]) must(await rian.rpc("transition_ticket", { p_ticket_id: ticket.id, p_action: action }));
  expect(await review(ticket.token, 1)).toBe("ALREADY_REVIEWED");
  expect(await rating()).toEqual({ average: 5, count: 1 });
});

test("hanya pemilik yang membaca dan menyembunyikan, tidak ada yang mengubah isinya", async () => {
  await review((await done()).token, 2, "Lama");
  for (const who of ["kasir", "rian"] as const) {
    const staff = await signInAs(who);
    expect(must(await staff.from("reviews").select("*"))).toEqual([]);
    expect(must(await staff.from("reviews").update({ is_hidden: true }).select("ticket_id"))).toEqual([]);
  }
  const owner = await signInAs("owner");
  expect((await owner.from("reviews").update({ rating: 5 })).error?.code).toBe("42501");
  expect((await owner.from("reviews").delete()).error?.code).toBe("42501");
});
