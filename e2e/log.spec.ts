import { expect, test } from "./family";

test("a typical workout is four taps, well under 15 seconds, and is still there after a refresh", async ({ phone, family }) => {
  const device = await (await phone()).open("Tess");
  const began = Date.now();
  await device.startLog(); // 1
  await device.pick("Running"); // 2
  await device.pick("30 minutes"); // 3
  await device.save(); // 4
  await expect(device.toast).toContainText("Saved");
  await expect(device.toast).toContainText("Running, 30 min");
  // Four taps at an unhurried two and a half seconds each leave a third of the time for the app itself.
  expect(Date.now() - began).toBeLessThan(5_000);

  const [saved] = (await family.snapshot()).activities;
  expect(saved).toMatchObject({ type: "running", minutes: 30, mode: "individual", date: "2027-01-05", participantIds: [family.id("Tess")], recordedBy: family.id("Tess"), effort: null, note: null });

  await device.cheered();
  await expect(device.figure("Workout")).toHaveText("1");
  await device.page.reload();
  await expect(device.figure("Workout")).toHaveText("1");
  await expect(device.page.getByRole("heading", { name: "1 of 6 active today" })).toBeVisible();
});

test("the button says what is still needed, and nothing is saved until it is there", async ({ phone, family }) => {
  const device = await (await phone()).open("Tess");
  await device.startLog();
  await device.save("Choose an activity");
  await device.pick("Hiking");
  await device.save("Choose how long");
  await device.pick("Family");
  await device.save("Choose who joined in");
  await expect(device.sheet).toBeVisible();
  expect((await family.snapshot()).activities).toHaveLength(0);
});

test("all ten activities and every quick time can be chosen, with effort, a note and a custom time", async ({ phone, family }) => {
  const device = await (await phone()).open("Ben");
  await device.startLog();
  const types = ["Walking", "Running", "Cycling", "Swimming", "Strength training", "Workout / fitness", "Sports and games", "Hiking", "Mobility and stretching", "Other"];
  for (const type of types) {
    await device.pick(type);
    await expect(device.sheet.getByRole("radio", { name: type, exact: true })).toBeChecked();
  }
  for (const minutes of [15, 30, 45, 60, 90]) await device.pick(`${minutes} minutes`);
  await device.pick("Custom");
  await device.sheet.getByRole("textbox", { name: "Minutes" }).fill("75");
  await device.sheet.getByRole("button", { name: "Add effort or a note" }).click();
  await device.pick("Moderate");
  await device.sheet.getByLabel("Note").fill("Kayaking to the island");
  await device.save();
  await expect(device.toast).toContainText("Other, 1 h 15");
  expect((await family.snapshot()).activities[0]).toMatchObject({ type: "other", minutes: 75, effort: "moderate", note: "Kayaking to the island" });
});

test("a family workout is recorded once and counts for everyone who joined in", async ({ phone, family }) => {
  const device = await (await phone()).open("Aroha");
  await device.log("Walking", 45, { family: ["Ben", "Tess", "Poppy"] });
  await expect(device.toast).toContainText("Saved");
  await device.cheered();

  const { activities } = await family.snapshot();
  expect(activities).toHaveLength(1);
  expect(activities[0]?.participantIds).toHaveLength(4);

  // Four workouts, three hours between them, one time out together.
  await expect(device.figure("Workouts")).toHaveText("4");
  await expect(device.figure("Active time")).toHaveText("3 h");
  await expect(device.figure("Family workout")).toHaveText("1");
  await expect(device.page.getByRole("heading", { name: "4 of 6 active today" })).toBeVisible();

  await device.go("Activity");
  await expect(device.sessions()).toHaveCount(1);
  await expect(device.sessions()).toContainText("Aroha, Ben, Tess and Poppy");
  await expect(device.sessions()).toContainText("Family workout");

  await device.go("Progress");
  for (const name of ["Aroha", "Ben", "Tess", "Poppy"]) {
    await device.page.getByRole("radio", { name }).click();
    await expect(device.figure("Workout")).toHaveText("1");
    await expect(device.figure("Active time")).toHaveText("45 min");
  }
  await device.page.getByRole("radio", { name: "Max" }).click();
  await expect(device.figure("Workouts")).toHaveText("0");
});

test("several in a day, and days already gone, but never a day outside the challenge or still to come", async ({ phone, family }) => {
  const device = await (await phone()).open("Max");
  await device.log("Sports and games", 60);
  await device.cheered();
  await device.log("Swimming", 30);
  await expect(device.toast).toContainText("Swimming");

  await device.startLog();
  await device.pick("Cycling");
  await device.pick("45 minutes");
  await device.pick("Yesterday");
  await device.save();
  await expect(device.sheet).toHaveCount(0);

  await device.startLog();
  const earlier = device.sheet.getByLabel("Another day");
  await expect(earlier.locator("option")).toHaveText(["Earlier", "Sun 3 Jan", "Sat 2 Jan"]);
  await earlier.selectOption("2027-01-02");
  await device.pick("Walking");
  await device.pick("15 minutes");
  await device.save();
  await expect(device.sheet).toHaveCount(0);

  expect((await family.snapshot()).activities.map((a) => a.date).sort()).toEqual(["2027-01-02", "2027-01-04", "2027-01-05", "2027-01-05"]);
  await device.go("Progress");
  await expect(device.figure("Workouts")).toHaveText("4");
  await expect(device.figure("Active days")).toHaveText("3");
});

test("tapping save over and over records it once", async ({ phone, family }) => {
  const device = await (await phone()).open("Poppy");
  await device.startLog();
  await device.pick("Cycling");
  await device.pick("30 minutes");
  await device.sheet.getByRole("button", { name: "Save workout" }).evaluate((button: HTMLButtonElement) => {
    for (let i = 0; i < 6; i += 1) button.click();
  });
  await expect(device.toast).toContainText("Saved");
  expect((await family.snapshot()).activities).toHaveLength(1);
});

test("the same outing logged by two people is pointed out before it is saved twice", async ({ phone, family }) => {
  await family.had(["Aroha", "Ben"], "2027-01-05", { type: "walking", minutes: 45 });
  const device = await (await phone()).open("Ben");
  await device.startLog();
  await device.pick("Walking");
  await device.pick("45 minutes");
  await expect(device.sheet.getByText("Already recorded?")).toBeVisible();
  await expect(device.sheet.getByRole("button", { name: "Save anyway" })).toBeVisible();
  await device.pick("60 minutes");
  await expect(device.sheet.getByText("Already recorded?")).toHaveCount(0);
});

test("a workout can be corrected and deleted, for everyone in it at once", async ({ phone, family }) => {
  await family.had(["Aroha", "Ben", "Max"], "2027-01-04", { type: "hiking", minutes: 90, note: "Ridge track" });
  const device = await (await phone()).open("Ben");
  await device.go("Activity");
  await device.sessions().getByRole("button", { name: /Hiking/ }).click();
  await device.sheet.getByRole("button", { name: "Edit" }).click();
  await expect(device.sheet.getByRole("heading", { name: "Edit workout" })).toBeVisible();
  await device.who("Max");
  await device.who("Tess");
  await device.pick("60 minutes");
  await device.save("Save changes");
  await expect(device.toast).toContainText("Changes saved");

  let { activities } = await family.snapshot();
  expect(activities).toHaveLength(1);
  expect(activities[0]).toMatchObject({ minutes: 60, type: "hiking", note: "Ridge track", date: "2027-01-04" });
  expect(new Set(activities[0]?.participantIds)).toEqual(new Set(["Aroha", "Ben", "Tess"].map((n) => family.id(n))));

  await device.sessions().getByRole("button", { name: /Hiking/ }).click();
  await device.sheet.getByRole("button", { name: "Delete" }).click();
  await expect(device.sheet.getByText("Delete this for all 3 people?")).toBeVisible();
  await device.sheet.getByRole("button", { name: "Keep it" }).click();
  expect((await family.snapshot()).activities).toHaveLength(1);
  await device.sheet.getByRole("button", { name: "Delete" }).click();
  await device.sheet.getByRole("group").getByRole("button", { name: "Delete" }).click();
  await expect(device.toast).toContainText("Deleted");
  await expect(device.sheet).toHaveCount(0);
  await expect(device.page.getByText("No workouts yet")).toBeVisible();
  ({ activities } = await family.snapshot());
  expect(activities).toHaveLength(0);

  await device.go("Family");
  await expect(device.page.locator(".cell[data-state=active]")).toHaveCount(0);
  await expect(device.page.locator(".badges li[data-earned]")).toHaveCount(0);
});

test("someone else’s workout can be celebrated but not changed", async ({ phone, family }) => {
  await family.had(["Aroha"], "2027-01-05");
  const device = await (await phone()).open("Ben");
  await device.go("Activity");
  await device.sessions().getByRole("button", { name: /Walking/ }).click();
  await expect(device.sheet.getByRole("button", { name: "High five" })).toBeVisible();
  await expect(device.sheet.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(device.sheet.getByRole("button", { name: "Delete" })).toHaveCount(0);
});

test("a workout half filled in survives a refresh", async ({ phone }) => {
  const device = await (await phone()).open("Tess");
  await device.startLog();
  await device.pick("Swimming");
  await device.pick("45 minutes");
  await device.page.reload();
  await expect(device.nav).toBeVisible();
  if ((await device.sheet.count()) === 0) await device.startLog();
  await expect(device.sheet.getByRole("radio", { name: "Swimming" })).toBeChecked();
  await expect(device.sheet.getByRole("radio", { name: "45 minutes" })).toBeChecked();
});
