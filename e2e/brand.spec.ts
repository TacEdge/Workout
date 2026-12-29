import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PRODUCT, PRODUCT_SHORT, TAGLINE } from "../shared/product";
import { expect, test } from "./family";

test("the app says its name everywhere a phone or a person looks", async ({ phone }) => {
  const device = await phone();
  const { page } = device;
  await page.goto("/");
  await expect(page).toHaveTitle(PRODUCT);
  await expect(page.getByRole("img", { name: "TAC-EDGE" })).toBeVisible();
  await expect(page.getByRole("img", { name: PRODUCT_SHORT })).toBeVisible();
  await expect(page.getByText(TAGLINE)).toBeVisible();
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", TAGLINE);
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", PRODUCT_SHORT);
  const manifest = (await (await page.request.get("/manifest.webmanifest")).json()) as Record<string, string>;
  expect(manifest).toMatchObject({ id: "/", name: PRODUCT, short_name: PRODUCT_SHORT, description: TAGLINE });

  await device.open();
  await expect(page.getByText(TAGLINE)).toBeVisible();
  await page.getByRole("button", { name: "Tess" }).click();
  await expect(page.getByText("Kia ora, Tess")).toBeVisible();
  await expect(page.getByRole("img", { name: PRODUCT_SHORT })).toBeVisible();
});

test("the earlier name is nowhere in the app's files", () => {
  const files = readdirSync("dist-e2e", { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(js|css|html|svg|webmanifest)$/.test(f.name));
  expect(files.length).toBeGreaterThan(5);
  for (const f of files) {
    expect(readFileSync(join(f.parentPath, f.name), "utf8"), f.name).not.toMatch(/TAC-EDGE Workout|Train individually|Progress together/);
  }
});
