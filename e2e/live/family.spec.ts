import { expect, test, type Page } from "@playwright/test";
import { TRY_OUT } from "../../dev/example";
import { Phone } from "../family";

/** Two phones on the development site. Everything recorded here is deleted again. */

const settle = async (page: Page): Promise<void> => {
  const cheer = page.locator("dialog.celebration[open]");
  await page.addLocatorHandler(cheer, async () => cheer.getByRole("button", { name: "Nice" }).click());
};

test("two phones share one record, live: log, see, high five, refresh, correct and delete", async ({ browser }) => {
  const [one, two] = await Promise.all(
    ["Tess", "Max"].map(async (name) => {
      const page = await (await browser.newContext()).newPage();
      await settle(page);
      return await new Phone(page).open(name);
    }),
  );
  if (!one || !two) throw new Error("Two phones are needed");
  expect(one.page.url()).not.toContain(TRY_OUT.code.replaceAll("-", ""));
  await two.go("Activity");

  const note = `Automatic check ${Date.now()}`;
  const mine = (phone: Phone) => phone.page.locator("main .session").filter({ hasText: note });
  await one.startLog();
  await one.pick("Together");
  await one.who("Ben");
  await one.pick("Hiking");
  await one.pick("30 minutes");
  await one.sheet.getByLabel("What did you do?").fill(note);
  const began = Date.now();
  await one.sheet.locator(".sheet-foot button").click();
  await expect(one.toast).toContainText("Saved");
  console.log(`Saved in ${Date.now() - began} ms`);
  await expect(mine(two)).toHaveCount(1);
  console.log(`On the other phone after ${Date.now() - began} ms`);
  await expect(mine(two)).toContainText("Ben and Tess");

  await one.go("Activity");
  await mine(two).getByRole("button", { name: /^High five/ }).click();
  await expect(mine(one).locator(".fives-from")).toContainText("1 high five");
  await expect(one.toast.filter({ hasText: "High five from Max" })).toBeVisible();

  await one.page.reload();
  await expect(mine(one)).toHaveCount(1);
  await mine(one).getByRole("button", { name: /Hiking/ }).click();
  await one.sheet.getByRole("button", { name: "Edit" }).click();
  await one.pick("45 minutes");
  await one.sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(mine(two)).toContainText("45 min");

  await mine(one).getByRole("button", { name: /Hiking/ }).click();
  await one.sheet.getByRole("button", { name: "Delete" }).click();
  await one.sheet.getByRole("group").getByRole("button", { name: "Delete" }).click();
  await expect(mine(two)).toHaveCount(0);

  for (const phone of [one, two]) {
    await phone.page.getByRole("button", { name: /Switch profile/ }).click();
    await phone.sheet.getByRole("button", { name: "Sign this phone out" }).click();
    await phone.sheet.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(phone.page.getByLabel("Family code")).toBeVisible();
  }
});
