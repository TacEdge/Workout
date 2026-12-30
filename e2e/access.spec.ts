import { CODE, SAFARI, PEOPLE, expect, test } from "./family";

test("the family link opens straight to six profiles, and the phone remembers the choice", async ({ phone }) => {
  const { page, nav } = await (await phone()).open();
  await expect(page.locator(".faces button")).toHaveText([...PEOPLE]);
  await page.getByRole("button", { name: "Nana Jo" }).click();
  await expect(page.getByText("Kia ora, Nana Jo")).toBeVisible();
  // The code does not stay in the address, where it could be read over a shoulder or shared by mistake.
  expect(page.url()).not.toContain(CODE);

  await page.reload();
  await expect(page.getByText("Kia ora, Nana Jo")).toBeVisible();
  await page.goto("/");
  await expect(nav).toBeVisible();
});

test("each of the six can use the app and record an activity", async ({ phone, family }) => {
  const device = await (await phone()).open("Aroha");
  for (const name of PEOPLE) {
    if (name !== "Aroha") {
      await device.page.getByRole("button", { name: /Switch profile/ }).click();
      await device.sheet.getByRole("button", { name, exact: true }).click();
      await expect(device.toast).toContainText(`Now using ${name}`);
    }
    await device.log("Walking", 30);
    await expect(device.toast).toContainText("Saved");
    await device.cheered();
  }
  const { activities, participants } = await family.snapshot();
  const names = activities.map((a) => participants.find((p) => p.id === a.recordedBy)?.name);
  expect(names.sort()).toEqual([...PEOPLE].sort());
  await expect(device.page.getByRole("heading", { name: "Everyone is active today" })).toBeVisible();
});

test("without the link nothing about the family is shown", async ({ phone }) => {
  const { page } = await phone();
  const response = await page.goto("/family");
  await expect(page.getByLabel("Family code")).toBeVisible();
  const shown = (await page.content()) + ((await response?.text()) ?? "");
  for (const name of PEOPLE) expect(shown).not.toContain(name);
});

test("a wrong code is refused; the right one works typed or pasted as a link", async ({ phone }) => {
  const { page } = await phone();
  await page.goto("/");
  const field = page.getByLabel("Family code");
  const enter = page.getByRole("button", { name: "Continue" });

  await field.fill("short");
  await enter.click();
  await expect(page.getByRole("alert")).toContainText("12 letters and numbers");
  await field.fill("AAAA-BBBB-CCCC");
  await enter.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("Who are you?")).toHaveCount(0);

  await field.fill("7k4m q2xp 9htr");
  await enter.click();
  await expect(page.getByText("Who are you?")).toBeVisible();

  const second = await phone();
  await second.page.goto("/");
  await second.page.getByLabel("Family code").fill(`https://example.test/#join=${CODE}`);
  await second.page.getByRole("button", { name: "Continue" }).click();
  await expect(second.page.getByText("Who are you?")).toBeVisible();
});

test("a link with a wrong code says so and lets nobody in", async ({ phone }) => {
  const { page } = await phone();
  await page.goto("/#join=AAAABBBBCCCC");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Family code")).toBeVisible();
});

test("signing a phone out, or changing the family code, closes the door", async ({ phone, family }) => {
  const mine = await (await phone()).open("Tess");
  const lost = await (await phone()).open("Max");
  await mine.page.getByRole("button", { name: /Switch profile/ }).click();
  await mine.sheet.getByRole("button", { name: "Sign this phone out" }).click();
  await mine.sheet.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(mine.page.getByLabel("Family code")).toBeVisible();
  await expect(lost.nav).toBeVisible();

  await family.run("mutation", "setup:signOutEveryone", { slug: "example" });
  await expect(lost.page.getByLabel("Family code")).toBeVisible();
  expect(await lost.page.evaluate(() => JSON.stringify(localStorage))).not.toContain("Poppy");
});

test("the family link can be passed on from inside the app", async ({ phone }) => {
  const { page, sheet, toast } = await (await phone({ permissions: SAFARI ? ["clipboard-read"] : ["clipboard-read", "clipboard-write"] })).open("Aroha");
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await page.getByRole("button", { name: /Switch profile/ }).click();
  await sheet.getByRole("button", { name: "Share the family link" }).click();
  await expect(toast).toContainText("Family link copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`/#join=${CODE}$`));
});
