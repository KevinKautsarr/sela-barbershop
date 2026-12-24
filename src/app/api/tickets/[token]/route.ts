import { getTicketView } from "@/lib/queue/snapshot";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function GET(_request: Request, { params }: RouteContext<"/api/tickets/[token]">) {
  const { token } = await params;
  const view = await getTicketView(token);
  if (!view) return Response.json({ error: "NOT_FOUND" }, { status: 404, headers });
  return Response.json(view, { headers });
}
