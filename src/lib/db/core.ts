import { DatabaseError, Pool, types, type CustomTypesConfig } from "pg";

// Tanpa "server-only" supaya skrip dan tes bisa memakainya; aplikasi memakai ./index.

/** Tanggal tetap teks: `date` menjadi Date di zona lokal bisa bergeser sehari. */
const text: CustomTypesConfig = {
  getTypeParser: ((oid: number, format?: "text" | "binary") => {
    if (oid === types.builtins.DATE) return (value: string) => value;
    if (oid === types.builtins.TIMESTAMPTZ) {
      return (value: string) => value.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00");
    }
    return types.getTypeParser(oid, format as "text");
  }) as CustomTypesConfig["getTypeParser"],
};

/** Sertifikat server selalu diperiksa, juga setelah pg mengubah arti "require". */
export const verifiedSsl = (url: string) => url.replace("sslmode=require", "sslmode=verify-full");

export type Query = <Row>(sql: string, values?: unknown[]) => Promise<Row[]>;

export function createDb(connectionString: string) {
  const pool = new Pool({
    connectionString: verifiedSsl(connectionString),
    // Lebih baik gagal dengan pesan daripada membuat pelanggan menatap layar kosong.
    connectionTimeoutMillis: 4_000,
    query_timeout: 4_000,
    idleTimeoutMillis: 10_000,
  });
  // Neon memutus koneksi menganggur saat tertidur; tanpa ini prosesnya ikut mati.
  pool.on("error", (error) => console.error("koneksi database", error.message));

  /** Melewati RLS. Hanya untuk bacaan publik dan aksi pelanggan yang sudah divalidasi. */
  const query: Query = async <Row>(sql: string, values?: unknown[]) =>
    (await pool.query({ text: sql, values, types: text })).rows as Row[];

  /** Satu transaksi yang melewati RLS: semuanya tersimpan, atau tidak sama sekali. */
  async function transaction<T>(run: (q: Query) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    let broken = false;
    try {
      await client.query("begin");
      const result = await run(
        async <Row>(sql: string, values?: unknown[]) => (await client.query({ text: sql, values, types: text })).rows as Row[],
      );
      await client.query("commit");
      return result;
    } catch (error) {
      // Selain penolakan dari database, keadaan koneksinya tidak pasti: buang, jangan dipakai lagi.
      broken = !(error instanceof DatabaseError);
      if (!broken) await client.query("rollback").catch(() => (broken = true));
      throw error;
    } finally {
      client.release(broken);
    }
  }

  /** Satu transaksi sebagai staf ini. RLS berlaku, dan identitasnya hilang begitu transaksi selesai. */
  const asStaff = <T>(userId: string | null, run: (q: Query) => Promise<T>): Promise<T> =>
    transaction(async (q) => {
      await q("select set_config('app.user_id', $1, true), set_config('role', 'app_staff', true)", [userId ?? ""]);
      return run(q);
    });

  return { pool, query, transaction, asStaff };
}

export type DbError = { message: string; code?: string; detail?: string };
export type DbResult<T> = { data: T; error: null } | { data: null; error: DbError };

/** Penolakan dari database adalah hasil yang wajar untuk sebuah aksi, bukan halaman error. */
export async function attempt<T>(run: () => Promise<T>): Promise<DbResult<T>> {
  try {
    return { data: await run(), error: null };
  } catch (error) {
    if (error instanceof Error) return { data: null, error };
    throw error;
  }
}
