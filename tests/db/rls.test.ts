import { beforeEach, expect, test } from "vitest";
import { admin, ids, must, nobody, resetDb, signInAs } from "./helpers";

beforeEach(() => resetDb());

test.each(["tickets", "staff", "barbers", "services", "shop_settings", "products", "reviews"])("tanpa identitas, %s tampak kosong", async (table) => {
  expect(must(await admin.from("staff").select("role")).length).toBeGreaterThan(0);
  expect(must(await nobody.from(table).select("*"))).toEqual([]);
});

test.each([
  "daily_counters",
  "auth_user",
  "auth_session",
  "auth_account",
  "auth_verification",
  "login_attempts",
  "schema_migrations",
  "demo_state",
])("staf ditolak membaca %s", async (table) => {
  for (const as of [nobody, await signInAs("owner")]) {
    expect((await as.from(table).select("*")).error?.code).toBe("42501");
  }
});

const uuid = "00000000-0000-4000-8000-000000000000";
const customerFunctions: [string, Record<string, unknown>][] = [
  ["close_stale_tickets", {}],
  ["cancel_ticket", { p_token: uuid }],
  ["release_preference", { p_token: uuid }],
  ["submit_review", { p_token: uuid, p_rating: 5, p_comment: null }],
  [
    "take_ticket",
    { p_name: "x", p_service_id: uuid, p_barber_id: null, p_device_id: null, p_source: "staff", p_phone: null, p_note: null },
  ],
];
const staffFunctions: [string, Record<string, unknown>][] = [
  ["call_next", { p_barber_id: uuid }],
  ["transition_ticket", { p_ticket_id: uuid, p_action: "start" }],
  ["set_barber_status", { p_barber_id: uuid, p_status: "off" }],
  ["void_sale", { p_sale_id: uuid }],
  ["sales_report", { p_from: "2026-01-01", p_to: "2026-01-01" }],
  ["adjust_stock", { p_product_id: uuid, p_delta: 1 }],
];

test.each(staffFunctions)("tanpa identitas ditolak memanggil %s", async (name, args) => {
  expect((await nobody.rpc(name, args)).error?.message).toBe("NOT_STAFF");
});

test.each(customerFunctions)("staf ditolak memanggil fungsi server %s", async (name, args) => {
  expect((await (await signInAs("owner")).rpc(name, args)).error?.code).toBe("42501");
});

test("kapster membaca layanan tetapi tidak bisa mengubah harga", async () => {
  const rian = await signInAs("rian");
  const services = must(await rian.from("services").select("name").order("sort"));
  expect(services.map((s: { name: string }) => s.name)).toEqual(["Potong", "Potong + cuci", "Cukur jenggot", "Potong + jenggot"]);

  await rian.from("services").update({ price_idr: 1 }).eq("id", ids.potong);
  const row = must(await admin.from("services").select("price_idr").eq("id", ids.potong).single());
  expect(row.price_idr).toBe(45000);
});

test("pemilik bisa mengubah harga", async () => {
  const owner = await signInAs("owner");
  must(await owner.from("services").update({ price_idr: 50000 }).eq("id", ids.potong).select("id").single());
  const row = must(await admin.from("services").select("price_idr").eq("id", ids.potong).single());
  expect(row.price_idr).toBe(50000);
});

test("staf tidak bisa menaikkan perannya sendiri", async () => {
  const rian = await signInAs("rian");
  await rian.from("staff").update({ role: "owner" }).gte("created_at", "2000-01-01");
  const rows = must(await admin.from("staff").select("role").eq("barber_id", ids.rian));
  expect(rows).toEqual([{ role: "barber" }]);
});

test("staf tidak bisa menulis tickets langsung", async () => {
  const owner = await signInAs("owner");
  const { error } = await owner.from("tickets").delete().gte("number", 0);
  expect(error?.code).toBe("42501");
});
