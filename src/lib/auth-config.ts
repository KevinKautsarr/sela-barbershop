import { betterAuth, type BetterAuthPlugin } from "better-auth";
import type { Pool } from "pg";

type Options = { pool: Pool; secret: string; baseURL: string; plugins?: BetterAuthPlugin[] };

/** Dipakai aplikasi dan skrip pembuat akun. Rute HTTP-nya sengaja tidak dipasang. */
export function createAuth({ pool, secret, baseURL, plugins = [] }: Options) {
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
    plugins,
  });
}
