import { expect, test } from "@playwright/test";
import { PRODUCT, PRODUCT_SHORT, TAGLINE } from "../../shared/product";

/** Safe to run against production: it reads the public files and tries one wrong code. */

test("the site is served, on every address, with what a phone needs to install it", async ({ page, request }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(m.text());
  });
  for (const path of ["/", "/activity", "/progress", "/family"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.getByLabel("Family code")).toBeVisible();
  }
  await expect(page).toHaveTitle(PRODUCT);
  const manifest = (await (await request.get("/manifest.webmanifest")).json()) as Record<string, string>;
  expect([manifest.name, manifest.short_name, manifest.description]).toEqual([PRODUCT, PRODUCT_SHORT, TAGLINE]);
  for (const [path, type] of [
    ["/manifest.webmanifest", /json/],
    ["/sw.js", /javascript/],
    ["/peaks180.png", /png/],
    ["/peaks192.png", /png/],
    ["/peaks512.png", /png/],
    ["/peaksmaskable512.png", /png/],
  ] as const) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"], path).toMatch(type);
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(problems).toEqual([]);
});

test("a wrong code is refused", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Family code").fill("0000-0000-0000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Family code")).toBeVisible();
});
