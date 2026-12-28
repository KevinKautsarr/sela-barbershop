import { createDb } from "../../src/lib/db/core";
import { assertLocal, loadLocalEnv } from "../../scripts/local-env";
import { client, staffClient, type Client } from "./client";

loadLocalEnv();
// resetDb() mengosongkan tabel, jadi jangan pernah jalan di luar mesin lokal.
export const db = createDb(assertLocal(process.env.DATABASE_URL));

/** Seperti server: melewati RLS. */
export const admin = client(db.query);
/** Role staf tanpa identitas: yang tersisa jika sesinya tidak ada. */
export const nobody = staffClient(db, null);

export const ids = {
  potong: "10000000-0000-4000-8000-000000000001",
  potongCuci: "10000000-0000-4000-8000-000000000002",
  cukurJenggot: "10000000-0000-4000-8000-000000000003",
  potongJenggot: "10000000-0000-4000-8000-000000000004",
  rian: "20000000-0000-4000-8000-000000000001",
  bayu: "20000000-0000-4000-8000-000000000002",
  dimas: "20000000-0000-4000-8000-000000000003",
  pomade: "30000000-0000-4000-8000-000000000001",
  tonic: "30000000-0000-4000-8000-000000000002",
  clay: "30000000-0000-4000-8000-000000000003",
} as const;

export type StaffLogin = "owner" | "kasir" | "rian" | "bayu" | "dimas";
const clients = new Map<StaffLogin, Promise<Client>>();

/** Tanpa lewat form login; itu diuji sendiri. */
export function signInAs(login: StaffLogin): Promise<Client> {
  let found = clients.get(login);
  if (!found) {
    found = (async () => {
      const { id } = must(await admin.from("auth_user").select("id").eq("email", `${login}@sela.test`).single());
      return staffClient(db, id);
    })();
    clients.set(login, found);
  }
  return found;
}

/** Lempar error database supaya tes gagal di tempat yang benar. */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

export async function resetDb(shop: Record<string, unknown> = {}) {
  // Ulasan dan transaksi merujuk nomor, jadi dihapus lebih dulu.
  must(await admin.from("reviews").delete());
  must(await admin.from("sale_items").delete());
  must(await admin.from("sales").delete());
  must(await admin.from("tickets").delete().gte("number", 0).select("id"));
  must(await admin.from("daily_counters").delete().gte("last_number", 0).select());
  must(await admin.from("login_attempts").delete());
  must(await admin.from("demo_state").delete());
  // Baris tambahan dari tes sebelumnya; data contoh memakai id tetap.
  const barbers = [ids.rian, ids.bayu, ids.dimas];
  const services = [ids.potong, ids.potongCuci, ids.cukurJenggot, ids.potongJenggot];
  must(await admin.from("barbers").delete().notIn("id", barbers).select("id"));
  must(await admin.from("services").delete().notIn("id", services).select("id"));
  must(await admin.from("barbers").update({ status: "available", is_active: true, commission_pct: 40 }).gte("chair_no", 0).select("id"));
  must(await admin.from("services").update({ is_active: true }).gte("sort", 0).select("id"));
  must(await admin.from("services").update({ price_idr: 45000, duration_min: 30 }).eq("id", ids.potong).select("id"));
  must(await admin.from("products").delete().notIn("id", [ids.pomade, ids.tonic, ids.clay]));
  must(await admin.from("products").update({ stock: 10, is_active: true }));
  must(await admin.from("products").update({ name: "Pomade", price_idr: 85000 }).eq("id", ids.pomade));
  // Buka 24 jam supaya hasil tes tidak bergantung pada jam dijalankan.
  must(
    await admin
      .from("shop_settings")
      .update({ is_open: true, open_time: "00:00", close_time: "23:59:59", max_waiting: 30, grace_minutes: 5, ...shop })
      .eq("id", 1)
      .select("id"),
  );
}

/** Menandai database lokal sebagai demo yang terakhir diisi sekian lama lalu. */
export async function demoFilled(age: string, daysBack = 0) {
  await db.query(
    "insert into public.demo_state (id, filled_at, service_date) values (1, now() - $1::interval, public.shop_today() - $2::int)",
    [age, daysBack],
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

export function take(input: TakeInput = {}, as: Client = admin) {
  return as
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
