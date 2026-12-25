import "server-only";
import { attempt, query } from "@/lib/db";

type Input = {
  name: string;
  serviceId: string;
  barberId: string | null;
  deviceId: string | null;
  source: "qr" | "staff";
  phone?: string | null;
  note?: string | null;
};

export function takeTicket({ name, serviceId, barberId, deviceId, source, phone = null, note = null }: Input) {
  return attempt(async () => {
    const [ticket] = await query<{ token: string; number: number; customer_name: string }>(
      "select token, number, customer_name from public.take_ticket($1, $2, $3, $4, $5, $6, $7)",
      [name, serviceId, barberId, deviceId, source, phone, note],
    );
    return ticket;
  });
}
