import "server-only";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { isDemo } from "@/lib/demo/mode";
import { queueErrorMessage } from "@/lib/queue/errors";
import type { DbResult } from "@/lib/db";
import type { EditState } from "./use-editor";

export function fieldErrors(error: z.ZodError): EditState {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { fieldErrors: errors };
}

/** Teks katalog tampil di halaman umum, jadi pengunjung demo tidak boleh mengubahnya. */
export function demoLocked(): EditState | null {
  return isDemo ? { formError: "Di demo, bagian ini hanya bisa dilihat." } : null;
}

/** RLS menolak dengan "0 baris berubah", bukan error, jadi hasil kosong berarti tanpa izin. */
export function finish({ data, error }: DbResult<unknown[]>): EditState {
  if (error) {
    if (error.code === "42501") return { formError: queueErrorMessage("NOT_STAFF") };
    console.error("kelola", error);
    return { formError: queueErrorMessage("UNKNOWN") };
  }
  if (!data.length) return { formError: queueErrorMessage("NOT_STAFF") };
  revalidatePath("/kelola", "layout");
  return { saved: true };
}
