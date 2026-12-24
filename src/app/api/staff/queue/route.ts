import { getStaff } from "@/lib/auth";
import { getStaffQueue } from "@/lib/queue/staff-queue";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  if (!(await getStaff())) return Response.json({ error: "NOT_STAFF" }, { status: 401, headers });
  return Response.json(await getStaffQueue(), { headers });
}
