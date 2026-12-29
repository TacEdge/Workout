import { defineConfig } from "@playwright/test";

/** A short look at a site that has just been deployed: SITE=https://….convex.site npm run e2e:live */
export default defineConfig({
  testDir: "e2e/live",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  workers: 1,
  use: {
    baseURL: process.env.SITE,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    actionTimeout: 15_000,
  },
});
