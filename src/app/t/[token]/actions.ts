"use server";

import { z } from "zod";
import { queueErrorMessage, toQueueError } from "@/lib/queue/errors";
import type { ActionResult } from "@/lib/queue/types";
import { attempt, query } from "@/lib/db";

async function run(fn: "cancel_ticket" | "release_preference", token: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(token).success) return { ok: false, message: queueErrorMessage("NOT_FOUND") };
  const { error } = await attempt(() => query(`select id from public.${fn}($1)`, [token]));
  if (!error) return { ok: true };
  const code = toQueueError(error);
  if (code === "UNKNOWN") console.error(fn, error);
  return { ok: false, message: queueErrorMessage(code) };
}

/** Ulasan yang sudah ada dianggap berhasil: bisa jadi jawaban sebelumnya hilang di jalan. */
export async function submitReviewAction(token: string, rating: number, comment: string): Promise<ActionResult> {
  const input = z.object({ token: z.uuid(), rating: z.int().min(1).max(5), comment: z.string().trim().max(280) }).safeParse({ token, rating, comment });
  if (!input.success) return { ok: false, message: queueErrorMessage("INVALID_REVIEW") };
  const { error } = await attempt(() => query("select public.submit_review($1, $2, $3)", [token, rating, input.data.comment]));
  const code = error && toQueueError(error);
  if (!code || code === "ALREADY_REVIEWED") return { ok: true };
  if (code === "UNKNOWN") console.error("submit_review", error);
  return { ok: false, message: queueErrorMessage(code) };
}

export async function cancelTicketAction(token: string): Promise<ActionResult> {
  return run("cancel_ticket", token);
}

export async function releasePreferenceAction(token: string): Promise<ActionResult> {
  return run("release_preference", token);
}
