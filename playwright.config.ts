import { defineConfig, devices } from "@playwright/test";
import { assertLocal, loadLocalEnv } from "./scripts/local-env";

// Diteruskan ke server, supaya build produksi pun memakai database lokal dan bukan Neon dari .env.local.
loadLocalEnv();
assertLocal(process.env.DATABASE_URL);

const port = Number(process.env.E2E_PORT ?? 3000);
const demoPort = port + 1;
const phone = { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } };

export default defineConfig({
  // Semua tes berbagi satu database lokal.
  workers: 1,
  timeout: 30_000,
  // Layar lain baru tahu ada perubahan setelah paling lama 5 detik.
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "hp", testDir: "tests/e2e", use: phone },
    // Dua next dev tidak bisa berjalan dari folder yang sama, jadi situs demo hanya diuji dari hasil build.
    ...(process.env.CI ? [{ name: "demo", testDir: "tests/demo", use: { ...phone, baseURL: `http://localhost:${demoPort}` } }] : []),
  ],
  webServer: process.env.CI
    ? [
        { command: `npm run start -- -p ${port}`, port, env: { DEMO_MODE: "", DEMO_URL: `http://localhost:${demoPort}` } },
        {
          command: `npm run start -- -p ${demoPort}`,
          port: demoPort,
          env: { DEMO_MODE: "1", DEMO_URL: "", DEMO_STAFF_PASSWORD: process.env.SEED_STAFF_PASSWORD ?? "" },
        },
      ]
    : { command: `npm run dev -- -p ${port}`, port, reuseExistingServer: true },
});
