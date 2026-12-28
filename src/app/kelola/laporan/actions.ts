"use server";

import { revalidatePath } from "next/cache";
import { attemptAsStaff } from "@/lib/auth";
import { queueErrorMessage, toQueueError } from "@/lib/queue/errors";
import type { ActionResult } from "@/lib/queue/types";

export async function voidSaleAction(id: string): Promise<ActionResult> {
  const { error } = await attemptAsStaff((q) => q("select id from public.void_sale($1)", [id]));
  if (!error) {
    revalidatePath("/kelola", "layout");
    return { ok: true };
  }
  const code = error.code === "42501" ? "NOT_STAFF" : toQueueError(error);
  if (code === "UNKNOWN") console.error("batal transaksi", error);
  return { ok: false, message: queueErrorMessage(code) };
}
