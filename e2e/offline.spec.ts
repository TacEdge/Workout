import { expect, test } from "./family";

test("with no connection an activity is kept, never called saved, and sends itself later", async ({ phone, family }) => {
  const device = await (await phone()).open("Ben");
  await family.network("down");
  await expect(device.strip).toContainText("No connection");
  await device.log("Running", 45);
  await expect(device.sheet.getByRole("heading", { name: "Not saved yet" })).toBeVisible();
  await expect(device.sheet).toContainText("Running, 45 min is kept on this phone");
  await expect(device.toast).toHaveCount(0);
  await device.sheet.getByRole("button", { name: "OK" }).click();
  await expect(device.strip).toContainText("1 activity is not saved yet");
  // Nor is it counted.
  await expect(device.page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();

  // Close the app, open it again, still no signal: it is still there, and still not called saved.
  await device.page.reload();
  await expect(device.strip).toContainText("1 activity is not saved yet");
  expect((await family.snapshot()).activities).toHaveLength(0);

  await family.network("ok");
  await expect(device.toast).toContainText("Saved", { timeout: 20_000 });
  await expect(device.strip).toHaveCount(0);
  await expect(device.page.getByRole("heading", { name: "1 of 6 active today" })).toBeVisible();
  const { activities } = await family.snapshot();
  expect(activities).toHaveLength(1);
  expect(activities[0]).toMatchObject({ type: "running", minutes: 45, date: "2027-01-05", recordedBy: family.id("Ben") });
});

test("when the reply is lost on the way back, trying again does not record it twice", async ({ phone, family }) => {
  const device = await (await phone()).open("Tess");
  await family.network("lose-replies");
  await device.log("Hiking", 90);
  await expect(device.sheet.getByRole("heading", { name: "Not saved yet" })).toBeVisible({ timeout: 15_000 });
  await family.network("ok");
  await device.page.reload();
  await expect(device.strip).toHaveCount(0);
  await expect(device.page.getByRole("heading", { name: "1 of 6 active today" })).toBeVisible();
  expect((await family.snapshot()).activities).toHaveLength(1);
});

test("a waiting activity can be looked at and given up", async ({ phone, family }) => {
  const device = await (await phone()).open("Max");
  await family.network("down");
  await expect(device.strip).toBeVisible();
  await device.log("Cycling", 30);
  await device.sheet.getByRole("button", { name: "OK" }).click();
  await device.strip.click();
  await expect(device.sheet).toContainText("Cycling, 30 min");
  await device.sheet.getByRole("button", { name: "Discard" }).click();
  await expect(device.sheet).toHaveCount(0);
  await expect(device.strip).not.toContainText("not saved");
  await family.network("ok");
  await expect(device.strip).toHaveCount(0, { timeout: 20_000 });
  expect((await family.snapshot()).activities).toHaveLength(0);
});

test("a change made with no connection is refused in plain words and keeps what was typed", async ({ phone, family }) => {
  await family.had(["Aroha"], "2027-01-05", { minutes: 30 });
  const device = await (await phone()).open("Aroha");
  await device.go("Activity");
  await device.sessions().getByRole("button", { name: /Walking/ }).click();
  await device.sheet.getByRole("button", { name: "Edit" }).click();
  await device.pick("60 minutes");
  await family.network("down");
  await expect(device.page.locator(".strip")).toHaveCount(1);
  await device.save("Save changes");
  await expect(device.sheet.getByRole("alert")).toContainText("Not saved. There is no connection");
  await expect(device.sheet.getByRole("radio", { name: "60 minutes" })).toBeChecked();
  expect((await family.snapshot()).activities[0]?.minutes).toBe(30);
  await family.network("ok");
  await expect(device.page.locator(".strip")).toHaveCount(0, { timeout: 20_000 });
  await device.save("Save changes");
  await expect(device.toast).toContainText("Changes saved");
  expect((await family.snapshot()).activities[0]?.minutes).toBe(60);
});
