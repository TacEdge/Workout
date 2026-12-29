import { defineConfig } from "@playwright/test";

/**
 * The built app in a real browser, talking to the real functions through `dev/local-convex.ts`.
 * Each worker has a backend of its own (e2e/family.ts), so the files can run side by side.
 */
export default defineConfig({
  testDir: "e2e",
  testIgnore: "live/**",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 30_000,
  expect: { timeout: 6_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"]] : [["dot"]],
  globalSetup: "./e2e/build.ts",
  use: {
    viewport: { width: 390, height: 844 },
    locale: "en-NZ",
    timezoneId: "Pacific/Auckland",
    actionTimeout: 6_000,
    trace: "retain-on-failure",
  },
});
