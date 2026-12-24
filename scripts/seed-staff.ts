import { createClient } from "@supabase/supabase-js";
import { assertLocal, loadLocalEnv } from "./local-env";

// Membuat akun staf contoh. Pakai --remote hanya untuk proyek demo milik sendiri.
loadLocalEnv();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!process.argv.includes("--remote")) assertLocal(url);

const password = process.env.SEED_STAFF_PASSWORD;
if (!password) throw new Error("SEED_STAFF_PASSWORD belum diisi.");

const admin = createClient(url!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: barbers, error } = await admin.from("barbers").select("id, name");
if (error) throw error;
const barberId = (name: string) => {
  const barber = barbers.find((b) => b.name === name);
  if (!barber) throw new Error(`Kapster ${name} tidak ada di database.`);
  return barber.id as string;
};

const accounts = [
  { login: "owner", role: "owner", barber_id: null },
  { login: "kasir", role: "cashier", barber_id: null },
  ...["Rian", "Bayu", "Dimas"].map((name) => ({
    login: name.toLowerCase(),
    role: "barber",
    barber_id: barberId(name),
  })),
];

await Promise.all(
  accounts.map(async ({ login, role, barber_id }) => {
    const email = `${login}@sela.test`;
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error?.code === "email_exists") {
      console.log(`${email} sudah ada`);
      return;
    }
    if (created.error) throw created.error;
    const inserted = await admin.from("staff").insert({ user_id: created.data.user.id, role, barber_id });
    if (inserted.error) throw inserted.error;
    console.log(`${email} dibuat (${role})`);
  }),
);
