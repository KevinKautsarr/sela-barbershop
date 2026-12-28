import { getStaff } from "@/lib/auth";
import { getRegister, REGISTER_ROLES } from "@/lib/sales/register";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const staff = await getStaff();
  if (!staff) return Response.json({ error: "NOT_STAFF" }, { status: 401, headers });
  if (!REGISTER_ROLES.includes(staff.role)) return Response.json({ error: "NOT_STAFF" }, { status: 403, headers });
  return Response.json(await getRegister(staff.userId), { headers });
}
