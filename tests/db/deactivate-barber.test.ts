import { beforeEach, expect, test } from "vitest";
import { admin, daysAgo, ids, must, resetDb, signInAs, taken } from "./helpers";

beforeEach(() => resetDb());

const deactivate = async () =>
  (await (await signInAs("owner")).from("barbers").update({ is_active: false, status: "off" }).eq("id", ids.rian).select("id")).error;
const call = async () => (await signInAs("rian")).rpc("call_next", { p_barber_id: ids.rian });

test("kapster yang memegang pelanggan ditolak, dengan nomornya", async () => {
  await taken();
  must(await call());
  expect(await deactivate()).toMatchObject({ message: "BARBER_HOLDING", details: "1" });
});

test("lupa menekan Selesai kemarin tidak menghalangi", async () => {
  const old = await taken();
  must(await call());
  must(await admin.from("tickets").update({ service_date: daysAgo(1) }).eq("id", old.id).select());
  expect(await deactivate()).toBeNull();
});

test("dinonaktifkan bersamaan dengan memanggil: tidak ada nomor yang tersangkut", async () => {
  for (let i = 0; i < 15; i++) {
    await resetDb();
    await taken();
    await Promise.all([call(), deactivate()]);
    const barber = must(await admin.from("barbers").select("is_active").eq("id", ids.rian).single());
    const held = must(await admin.from("tickets").select("id").eq("status", "called"));
    expect(held.length === 1).toBe(barber.is_active);
  }
});
