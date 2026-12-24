import { beforeEach, expect, test } from "vitest";
import { admin, ids, must, resetDb, signInAs, taken } from "./helpers";

beforeEach(() => resetDb());

test("kapster nonaktif kehilangan semua akses staf", async () => {
  const dimas = await signInAs("dimas");
  const skipped = await taken({ phone: "6281234567890" });
  must(await admin.from("tickets").update({ status: "skipped" }).eq("id", skipped.id).select());
  expect(must(await dimas.from("tickets").select("id"))).toHaveLength(1);

  must(await admin.from("barbers").update({ is_active: false }).eq("id", ids.dimas).select());
  for (const table of ["tickets", "staff", "barbers", "shop_settings"]) {
    expect(must(await dimas.from(table).select("*")), table).toEqual([]);
  }
  expect((await dimas.rpc("transition_ticket", { p_ticket_id: skipped.id, p_action: "requeue" })).error?.message).toBe("NOT_STAFF");
  const status = await dimas.rpc("set_barber_status", { p_barber_id: ids.dimas, p_status: "available" });
  expect(status.error?.message).toBe("NOT_STAFF");
});
