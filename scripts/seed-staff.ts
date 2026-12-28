import { createAuth } from "../src/lib/auth-config";
import { createDb } from "../src/lib/db/core";
import { assertLocal, loadDemoEnv, loadLocalEnv, loadNeonEnv } from "./local-env";

// Membuat akun staf contoh. --neon untuk situs utama, --demo untuk situs demo.
const neon = process.argv.includes("--neon");
const demo = process.argv.includes("--demo");
if (demo) loadDemoEnv();
else if (neon) loadNeonEnv();
else loadLocalEnv();
const { DATABASE_URL, BETTER_AUTH_SECRET, NEXT_PUBLIC_SITE_URL, SEED_STAFF_PASSWORD: password } = process.env;
if (!neon && !demo) assertLocal(DATABASE_URL);
if (!DATABASE_URL || !BETTER_AUTH_SECRET || !password) {
  throw new Error("DATABASE_URL, BETTER_AUTH_SECRET, dan SEED_STAFF_PASSWORD harus diisi.");
}

const { pool, query } = createDb(DATABASE_URL);
const auth = await createAuth({ pool, secret: BETTER_AUTH_SECRET, baseURL: NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000" }).$context;
const barbers = await query<{ id: string; name: string }>("select id, name from public.barbers");
const barberId = (name: string) => {
  const barber = barbers.find((b) => b.name === name);
  if (!barber) throw new Error(`Kapster ${name} tidak ada di database.`);
  return barber.id;
};

const accounts = [
  { login: "owner", role: "owner", barber: null },
  { login: "kasir", role: "cashier", barber: null },
  ...["Rian", "Bayu", "Dimas"].map((name) => ({ login: name.toLowerCase(), role: "barber", barber: barberId(name) })),
];

for (const { login, role, barber } of accounts) {
  const email = `${login}@sela.test`;
  const known = await auth.internalAdapter.findUserByEmail(email);
  const user = known?.user ?? (await auth.internalAdapter.createUser({ email, name: login, emailVerified: true }, { method: "admin" }));
  const accountsOfUser = await auth.internalAdapter.findAccounts(user.id);
  if (accountsOfUser.length === 0) {
    await auth.internalAdapter.linkAccount({
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: await auth.password.hash(password),
    });
  }
  await query("insert into public.staff (user_id, role, barber_id) values ($1, $2, $3) on conflict (user_id) do nothing", [user.id, role, barber]);
  console.log(`${email} ${known ? "sudah ada" : `dibuat (${role})`}`);
}
await pool.end();
