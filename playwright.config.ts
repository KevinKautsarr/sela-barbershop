import { defineConfig, devices } from "@playwright/test";
import { assertLocal, loadLocalEnv } from "./scripts/local-env";

// Diteruskan ke server, supaya build produksi pun memakai database lokal dan bukan Neon dari .env.local.
loadLocalEnv();
assertLocal(process.env.DATABASE_URL);

const port = Number(process.env.E2E_PORT ?? 3000);

export default defineConfig({
  testDir: "tests/e2e",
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
    { name: "hp", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: process.env.CI ? `npm run start -- -p ${port}` : `npm run dev -- -p ${port}`,
    port,
    reuseExistingServer: !process.env.CI,
  },
});
