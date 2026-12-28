import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { serverEnv } from "@/lib/env.server";
import { createDb } from "./core";

export { attempt } from "./core";
export type { DbError, DbResult, Query } from "./core";

// Disimpan di globalThis supaya next dev tidak membuka pool baru di setiap perubahan file.
const store = globalThis as typeof globalThis & { selaDb?: ReturnType<typeof createDb> };

function connect() {
  const db = createDb(serverEnv.DATABASE_URL);
  attachDatabasePool(db.pool);
  return db;
}

export const { pool, query, transaction, asStaff } = (store.selaDb ??= connect());
