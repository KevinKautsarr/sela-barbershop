import { betterAuth, type BetterAuthPlugin } from "better-auth";
import type { Pool } from "pg";

type Options<P> = { pool: Pool; secret: string; baseURL: string; plugins?: P };

/** Dipakai aplikasi dan skrip pembuat akun. Rute HTTP-nya sengaja tidak dipasang. */
export function createAuth<P extends BetterAuthPlugin[] = []>({ pool, secret, baseURL, plugins }: Options<P>) {
  return betterAuth({
    database: pool,
    secret,
    baseURL,
    telemetry: { enabled: false },
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    user: { modelName: "auth_user" },
    session: { modelName: "auth_session" },
    account: { modelName: "auth_account" },
    verification: { modelName: "auth_verification" },
    // Jenisnya dipertahankan supaya auth.api mengenal endpoint tiap plugin.
    plugins: plugins ?? ([] as unknown as P),
  });
}
