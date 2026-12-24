import "server-only";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { queueErrorMessage } from "@/lib/queue/errors";
import type { EditState } from "./use-editor";

type DbError = { code: string; message: string } | null;
type Saved = { data: unknown[] | null; error: DbError };

export function fieldErrors(error: z.ZodError): EditState {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return { fieldErrors: errors };
}

/** RLS menolak dengan "0 baris berubah", bukan error, jadi hasil kosong berarti tanpa izin. */
export function finish({ data, error }: Saved): EditState {
  if (error) {
    if (error.code === "42501") return { formError: queueErrorMessage("NOT_STAFF") };
    console.error("kelola", error);
    return { formError: queueErrorMessage("UNKNOWN") };
  }
  if (!data?.length) return { formError: queueErrorMessage("NOT_STAFF") };
  revalidatePath("/kelola", "layout");
  return { saved: true };
}
