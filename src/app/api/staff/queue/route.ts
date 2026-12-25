import { getStaff } from "@/lib/auth";
import { getStaffQueue } from "@/lib/queue/staff-queue";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const staff = await getStaff();
  if (!staff) return Response.json({ error: "NOT_STAFF" }, { status: 401, headers });
  return Response.json(await getStaffQueue(staff.userId), { headers });
}
