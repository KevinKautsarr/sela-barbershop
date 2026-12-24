import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertLocal, loadLocalEnv } from "../../scripts/local-env";

loadLocalEnv();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
// resetDb() mengosongkan tabel, jadi jangan pernah jalan di luar mesin lokal.
assertLocal(url);

const options = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, options);
export const anon = createClient(url, publishable, options);

export const ids = {
  potong: "10000000-0000-4000-8000-000000000001",
  potongCuci: "10000000-0000-4000-8000-000000000002",
  cukurJenggot: "10000000-0000-4000-8000-000000000003",
  potongJenggot: "10000000-0000-4000-8000-000000000004",
  rian: "20000000-0000-4000-8000-000000000001",
  bayu: "20000000-0000-4000-8000-000000000002",
  dimas: "20000000-0000-4000-8000-000000000003",
} as const;

export type StaffLogin = "owner" | "kasir" | "rian" | "bayu" | "dimas";
const sessions = new Map<StaffLogin, Promise<SupabaseClient>>();

export function signInAs(login: StaffLogin): Promise<SupabaseClient> {
  let session = sessions.get(login);
  if (!session) {
    session = (async () => {
      const client = createClient(url, publishable, options);
      const { error } = await client.auth.signInWithPassword({
        email: `${login}@sela.test`,
        password: process.env.SEED_STAFF_PASSWORD!,
      });
      if (error) throw new Error(`Login ${login} gagal: ${error.message}. Jalankan npm run db:reset.`);
      return client;
    })();
    sessions.set(login, session);
  }
  return session;
}

/** Lempar error Supabase supaya tes gagal di tempat yang benar. */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

export async function resetDb(shop: Record<string, unknown> = {}) {
  must(await admin.from("tickets").delete().gte("number", 0).select("id"));
  must(await admin.from("daily_counters").delete().gte("last_number", 0).select());
  // Baris tambahan dari tes sebelumnya; data contoh memakai id tetap.
  const barbers = `(${ids.rian},${ids.bayu},${ids.dimas})`;
  const services = `(${ids.potong},${ids.potongCuci},${ids.cukurJenggot},${ids.potongJenggot})`;
  must(await admin.from("barbers").delete().not("id", "in", barbers).select("id"));
  must(await admin.from("services").delete().not("id", "in", services).select("id"));
  must(await admin.from("barbers").update({ status: "available", is_active: true, commission_pct: 40 }).gte("chair_no", 0).select("id"));
  must(await admin.from("services").update({ is_active: true }).gte("sort", 0).select("id"));
  must(await admin.from("services").update({ price_idr: 45000, duration_min: 30 }).eq("id", ids.potong).select("id"));
  // Buka 24 jam supaya hasil tes tidak bergantung pada jam dijalankan.
  must(
    await admin
      .from("shop_settings")
      .update({ is_open: true, open_time: "00:00", close_time: "23:59:59", max_waiting: 30, grace_minutes: 5, ...shop })
      .eq("id", 1)
      .select("id"),
  );
}

export type Ticket = {
  id: string;
  token: string;
  number: number;
  status: string;
  customer_name: string;
  phone: string | null;
  note: string | null;
  price_idr: number;
  service_date: string;
  queued_at: string;
  barber_id: string | null;
  preferred_barber_id: string | null;
};

type TakeInput = {
  name?: string;
  service?: string;
  barber?: string | null;
  device?: string | null;
  source?: "qr" | "staff";
  phone?: string | null;
  note?: string | null;
};

export function take(input: TakeInput = {}, client: SupabaseClient = admin) {
  return client
    .rpc("take_ticket", {
      p_name: input.name ?? "Budi",
      p_service_id: input.service ?? ids.potong,
      p_barber_id: input.barber ?? null,
      p_device_id: input.device === undefined ? crypto.randomUUID() : input.device,
      p_source: input.source ?? "qr",
      p_phone: input.phone ?? null,
      p_note: input.note ?? null,
    })
    .then(({ data, error }) => ({
      ticket: (data as Ticket[] | null)?.[0] ?? null,
      error: error?.message ?? null,
      code: error?.code ?? null,
    }));
}

export async function taken(input: TakeInput = {}): Promise<Ticket> {
  const { ticket, error } = await take(input);
  if (!ticket) throw new Error(error ?? "tidak ada nomor");
  return ticket;
}

export async function reload(id: string): Promise<Ticket> {
  return must(await admin.from("tickets").select("*").eq("id", id).single()) as Ticket;
}

export function daysAgo(days: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
