"use server";

import { attemptAsStaff } from "@/lib/auth";
import type { ActionResult } from "@/lib/queue/types";
import { finish } from "../save";

export async function setHiddenAction(ticketId: string, hidden: boolean): Promise<ActionResult> {
  const { formError } = finish(
    await attemptAsStaff((q) =>
      q("update public.reviews set is_hidden = $2 where ticket_id = $1 returning ticket_id", [ticketId, hidden]),
    ),
  );
  return formError ? { ok: false, message: formError } : { ok: true };
}
