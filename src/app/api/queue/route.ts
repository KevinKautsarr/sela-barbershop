import { connection } from "next/server";
import { getQueueSnapshot } from "@/lib/queue/snapshot";

export async function GET() {
  await connection();
  return Response.json(await getQueueSnapshot(), { headers: { "Cache-Control": "no-store" } });
}
