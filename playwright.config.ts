import { defineConfig } from "@playwright/test";

// Public pages, route protection and the offline flow. Run `npm run build` first.
// Signed-in flows need a disposable Supabase project and are not covered yet.
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  use: { baseURL: "http://localhost:3100", viewport: { width: 390, height: 844 } },
  webServer: { command: "npx next start -p 3100", url: "http://localhost:3100/offline-practice", reuseExistingServer: false, timeout: 60_000 },
});
