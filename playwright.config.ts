import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/** Plays the built site in a real browser, on a computer and on a phone. Run `npm run build` first. */
export default defineConfig({
  testDir: "e2e",
  // A forgotten test.only would quietly switch off every other test.
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: !process.env.CI },
});
