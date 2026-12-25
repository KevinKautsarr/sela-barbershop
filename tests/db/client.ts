import type { DbError, createDb } from "../../src/lib/db/core";

type Run = (sql: string, values: unknown[]) => Promise<unknown[]>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- baris tes dibaca bebas; bentuknya diperiksa oleh expect.
type Result = { data: any; error: DbError | null };

const name = (id: string) => {
  if (!/^[a-z_]+$/.test(id)) throw new Error(`nama tidak sah: ${id}`);
  return `"${id}"`;
};

/** Penyusun query kecil untuk menyiapkan dan memeriksa data tes. Error dikembalikan, bukan dilempar. */
class Statement implements PromiseLike<Result> {
  private values: unknown[] = [];
  private verb = "";
  private columns: string | null = null;
  private filters: string[] = [];
  private tail = "";
  private one: "single" | null = null;

  constructor(
    private run: Run,
    private table: string,
  ) {}

  private bind(value: unknown) {
    return `$${this.values.push(value)}`;
  }
  select(columns = "*") {
    this.columns = columns;
    return this;
  }
  insert(rows: Record<string, unknown> | Record<string, unknown>[]) {
    const list = [rows].flat();
    const keys = Object.keys(list[0]);
    const tuples = list.map((row) => `(${keys.map((k) => this.bind(row[k])).join(", ")})`);
    this.verb = `insert into public.${name(this.table)} (${keys.map(name).join(", ")}) values ${tuples.join(", ")}`;
    return this;
  }
  update(row: Record<string, unknown>) {
    const pairs = Object.entries(row).map(([k, v]) => `${name(k)} = ${this.bind(v)}`);
    this.verb = `update public.${name(this.table)} set ${pairs.join(", ")}`;
    return this;
  }
  delete() {
    this.verb = `delete from public.${name(this.table)}`;
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push(`${name(column)} = ${this.bind(value)}`);
    return this;
  }
  gte(column: string, value: unknown) {
    this.filters.push(`${name(column)} >= ${this.bind(value)}`);
    return this;
  }
  in(column: string, values: unknown[]) {
    this.filters.push(`${name(column)}::text = any(${this.bind(values)}::text[])`);
    return this;
  }
  notIn(column: string, values: unknown[]) {
    this.filters.push(`${name(column)}::text <> all(${this.bind(values)}::text[])`);
    return this;
  }
  order(column: string) {
    this.tail = ` order by ${name(column)}`;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }

  private async execute(): Promise<Result> {
    const where = this.filters.length ? ` where ${this.filters.join(" and ")}` : "";
    const sql = this.verb
      ? `${this.verb}${where}${this.columns ? ` returning ${this.columns}` : ""}`
      : `select ${this.columns} from public.${name(this.table)}${where}${this.tail}`;
    const result = await settle(() => this.run(sql, this.values));
    if (!this.one || result.error) return result;
    if (result.data.length !== 1) return { data: null, error: { message: `${result.data.length} baris, seharusnya 1` } };
    return { data: result.data[0], error: null };
  }
  then<A = Result, B = never>(ok?: ((r: Result) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.execute().then(ok, fail);
  }
}

async function settle(run: () => Promise<unknown[]>): Promise<Result> {
  try {
    return { data: await run(), error: null };
  } catch (error) {
    return { data: null, error: error as DbError };
  }
}

export function client(run: Run) {
  return {
    from: (table: string) => new Statement(run, table),
    rpc(fn: string, args: Record<string, unknown> = {}) {
      const keys = Object.keys(args);
      const list = keys.map((k, i) => `${name(k)} => $${i + 1}`).join(", ");
      return settle(() => run(`select * from public.${name(fn)}(${list})`, Object.values(args)));
    },
  };
}
export type Client = ReturnType<typeof client>;

export const staffClient = (db: ReturnType<typeof createDb>, userId: string | null) =>
  client((sql, values) => db.asStaff(userId, (q) => q(sql, values)));
