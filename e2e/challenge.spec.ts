import { PEOPLE, expect, test } from "./family";

test.describe("before the challenge", () => {
  test.use({ settings: { now: "2026-12-30T10:00:00+13:00" } });

  test("counts down, takes goals, and does not take activities yet", async ({ phone, family }) => {
    const device = await (await phone()).open("Poppy");
    await expect(device.page.getByRole("heading", { level: 1 })).toHaveText(/3\s*days to go/);
    await expect(device.page.getByText("We start on Saturday 2 January.")).toBeVisible();
    await device.startLog();
    await expect(device.sheet).toContainText("You can log activities from Saturday 2 January.");
    await device.sheet.getByRole("button", { name: "Set a goal while you wait" }).click();
    await device.sheet.getByRole("button", { name: "Set goal" }).click();
    await expect(device.toast).toContainText("Goal set");
    await device.go("Family");
    await expect(device.page.locator(".cell[data-state=future]")).toHaveCount(78);
    expect((await family.snapshot()).activities).toHaveLength(0);
  });
});

test.describe("the first midnight", () => {
  test.use({ settings: { now: "2027-01-01T23:58:00+13:00" } });

  test("opens by itself at midnight in New Zealand, on a phone left open", async ({ phone, family }) => {
    const device = await (await phone()).open("Ben");
    await expect(device.page.getByRole("heading", { level: 1 })).toHaveText(/1\s*day to go/);
    await family.clock("2027-01-02T00:00:30+13:00");
    await device.page.clock.fastForward("02:40");
    await expect(device.page.getByRole("heading", { level: 1 })).toContainText("Day 1");
    await device.log("Walking", 15);
    await expect(device.toast).toContainText("Saved");
    expect((await family.snapshot()).activities[0]?.date).toBe("2027-01-02");
  });
});

test.describe("a phone away from home", () => {
  // Nine in the morning on the 5th in New Zealand is still the evening of the 4th in London.
  test.use({ timezoneId: "Europe/London" });

  test("still keeps New Zealand days", async ({ phone, family }) => {
    const device = await (await phone()).open("Tess");
    expect(await device.page.evaluate(() => new Date().getDate())).toBe(4);
    await expect(device.page.getByRole("heading", { level: 1 })).toContainText("Day 4");
    await expect(device.page.getByText("9 days to go")).toBeVisible();
    await device.log("Walking", 30);
    await expect(device.toast).toContainText("Saved");
    expect((await family.snapshot()).activities[0]?.date).toBe("2027-01-05");
  });
});

test.describe("the last day", () => {
  test.use({ settings: { now: "2027-01-14T18:00:00+13:00" } });

  test("says so, and becomes the keepsake when it ends", async ({ phone, family }) => {
    await family.had([...PEOPLE], "2027-01-14", { minutes: 60 });
    const device = await (await phone()).open("Aroha");
    await expect(device.page.getByRole("heading", { level: 1 })).toContainText("Day 13");
    await expect(device.page.getByText("Last day")).toBeVisible();
    await family.clock("2027-01-15T00:01:00+13:00");
    await device.page.clock.fastForward("06:01:30");
    await expect(device.page.getByRole("heading", { level: 1 })).toHaveText("We did it, together");
    await expect(device.celebration).toContainText("Challenge Complete");
  });
});

test.describe("afterwards", () => {
  test.use({ settings: { now: "2027-01-20T10:00:00+13:00" } });

  test("is a summary to keep, with everyone’s part in it", async ({ phone, family }) => {
    await family.had([...PEOPLE], "2027-01-02", { minutes: 60 });
    await family.had(["Ben"], "2027-01-06", { type: "running", minutes: 45 });
    await family.had(["Tess", "Max"], "2027-01-08", { type: "cycling", minutes: 30 });
    const device = await (await phone()).open("Nana Jo");
    await expect(device.page.getByRole("heading", { level: 1 })).toHaveText("We did it, together");
    await expect(device.figure("Activities")).toHaveText("9");
    await expect(device.figure("Active time")).toHaveText("7 h 45");
    await expect(device.figure("Shared activities")).toHaveText("2");
    await expect(device.page.locator(".shares li")).toHaveCount(6);
    await expect(device.page.locator(".shares li").nth(1)).toContainText("2 activities, 1 h 45");
    await expect(device.page.locator(".favourites li").first()).toContainText("Walking");
    await expect(device.page.locator(".cell")).toHaveCount(78);
    await expect(device.page.locator(".badges li[data-earned]")).toHaveCount(3);

    const [picture] = await Promise.all([device.page.waitForEvent("download"), device.page.getByRole("button", { name: "Save our picture" }).click()]);
    expect(picture.suggestedFilename()).toBe("family-fit-2027.png");
    const [sheet] = await Promise.all([device.page.waitForEvent("download"), device.page.getByRole("button", { name: "Save as a spreadsheet" }).click()]);
    expect(sheet.suggestedFilename()).toBe("family-fit-2027.csv");

    // One forgotten on the last day can still go in; the 15th cannot.
    await device.startLog();
    await expect(device.sheet.locator(".days label").first()).toHaveText("Thu 14 Jan");
    await device.pick("Swimming");
    await device.pick("30 minutes");
    await device.save();
    await expect(device.toast).toContainText("Saved");
    expect((await family.snapshot()).activities.map((a) => a.date).sort().at(-1)).toBe("2027-01-14");
  });

  test("is kind to a family that recorded nothing", async ({ phone }) => {
    const device = await (await phone()).open("Max");
    await expect(device.page.locator("main")).toBeVisible();
    await expect(device.page.locator("main")).not.toContainText(/NaN|undefined/);
  });
});

test.describe("another challenge", () => {
  test.use({
    settings: {
      now: "2027-04-02T10:00:00+13:00",
      config: { name: "Easter Challenge", startDate: "2027-04-01", endDate: "2027-04-05", participants: ["Hana", "Koro Senior", "Koro Junior"] },
    },
  });

  test("needs only different settings: other people, dates and length", async ({ phone }) => {
    const device = await (await phone()).open("Koro Junior");
    await expect(device.page.getByRole("heading", { level: 1 })).toHaveText(/Day 2\s*of 5/);
    await device.go("Family");
    await expect(device.page.locator(".cell")).toHaveCount(15);
  });
});
