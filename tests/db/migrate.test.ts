import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { migrate } from "../../scripts/migrate";
import { db } from "./helpers";

const url = new URL(process.env.DATABASE_URL!);
url.pathname = "/sela_migrasi";
let client: Client;

beforeAll(async () => {
  await db.query("drop database if exists sela_migrasi");
  await db.query("create database sela_migrasi");
  client = new Client({ connectionString: url.href });
  await client.connect();
});
afterAll(async () => {
  await client.end();
  await db.query("drop database sela_migrasi");
});

test("database kosong terisi sekali, dijalankan lagi tidak mengubah apa pun", async () => {
  expect((await migrate(client)).length).toBeGreaterThan(3);
  expect(await migrate(client)).toEqual([]);
});

test("file yang rusak tidak meninggalkan perubahan sebagian", async () => {
  const folder = mkdtempSync(join(tmpdir(), "sela-"));
  writeFileSync(join(folder, "9000_rusak.sql"), "create table public.separuh (id int); select salah_ketik();");
  await expect(migrate(client, folder)).rejects.toThrow("9000_rusak.sql gagal");
  const { rows } = await client.query("select to_regclass('public.separuh') as t");
  expect(rows).toEqual([{ t: null }]);
});
