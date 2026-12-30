import { PEOPLE, expect, test } from "./family";

test("a goal is optional, can be any of three kinds, and fills from the record", async ({ phone, family }) => {
  await family.had(["Tess"], "2027-01-02");
  await family.had(["Tess", "Ben"], "2027-01-03", { minutes: 60 });
  await family.had(["Tess"], "2027-01-03");
  const device = await (await phone()).open("Tess");
  await device.go("Progress");
  await device.page.getByRole("button", { name: "Set a goal" }).click();
  await device.sheet.getByRole("button", { name: "Less" }).click();
  await device.save("Set goal");
  await expect(device.page.getByRole("img", { name: "2 active days, against a goal of 6 active days" })).toBeVisible();
  // What has been done leads; the goal sits under it, in the person's own words.
  await expect(device.page.getByRole("heading", { name: "My progress" })).toBeVisible();
  await expect(device.page.locator(".goal-card")).toContainText("My goal");
  await expect(device.page.locator(".goal-card")).toContainText("2 of 6 active days");
  const y = async (selector: string): Promise<number> => (await device.page.locator(selector).first().boundingBox())?.y ?? 0;
  expect(await y(".figures")).toBeLessThan(await y(".goal-card"));

  const change = device.page.getByRole("button", { name: "Change" });
  await change.click();
  await device.pick("Activities");
  await device.save("Set goal");
  await expect(device.page.getByRole("img", { name: /^3 activities, against/ })).toBeVisible();

  await change.click();
  await device.pick("Active time");
  await device.save("Set goal");
  await expect(device.page.getByRole("img", { name: /^2 h active, against|^2 h/ })).toBeVisible();

  // Someone else sees it as hers, with nothing to press.
  const other = await (await phone()).open("Ben");
  await other.go("Progress");
  await other.page.getByRole("radio", { name: "Tess" }).click();
  await expect(other.page.getByRole("heading", { name: "Tess’s progress" })).toBeVisible();
  await expect(other.page.getByText("Tess’s goal")).toBeVisible();
  await expect(other.page.getByRole("button", { name: "Change" })).toHaveCount(0);

  await change.click();
  await device.sheet.getByRole("button", { name: "Remove goal" }).click();
  await expect(device.page.getByRole("button", { name: "Set a goal" })).toBeVisible();
  await expect(other.page.getByText("Tess’s goal")).toHaveCount(0);
});

test("personal achievements unlock from the record, are celebrated once, and go if the activity goes", async ({ phone, family }) => {
  await family.had(["Max"], "2027-01-03", { type: "running" });
  await family.had(["Max"], "2027-01-04", { type: "cycling" });
  const device = await (await phone()).open("Max");
  await expect(device.celebration).toHaveCount(0); // nothing old is replayed on a new phone
  await device.log("Swimming", 30);
  await expect(device.celebration).toContainText("On a Roll");
  await expect(device.celebration).toContainText("Mix It Up");
  await device.cheered();
  await device.page.reload();
  await expect(device.nav).toBeVisible();
  await device.go("Progress");
  const earned = device.page.locator(".badges li[data-earned] b");
  await expect(earned).toHaveText(["First Move", "On a Roll", "Mix It Up"]);
  await expect(device.celebration).toHaveCount(0);

  await device.sessions().getByRole("button", { name: /Swimming/ }).click();
  await device.sheet.getByRole("button", { name: "Delete" }).click();
  await device.sheet.getByRole("group").getByRole("button", { name: "Delete" }).click();
  await expect(earned).toHaveText(["First Move"]);
});

test("reaching a goal and seven active days are celebrated", async ({ phone, family }) => {
  await family.clock("2027-01-10T09:00:00+13:00");
  for (const day of ["02", "03", "05", "06", "08", "09"]) await family.had(["Nana Jo"], `2027-01-${day}`);
  const device = await (await phone()).open("Nana Jo");
  await device.go("Progress");
  await device.page.getByRole("button", { name: "Set a goal" }).click();
  await device.save("Set goal");
  await expect(device.page.getByRole("img", { name: "6 active days, against a goal of 7 active days" })).toBeVisible();
  await device.log("Walking", 15);
  await expect(device.celebration).toContainText("Halfway Hero");
  await expect(device.celebration).toContainText("Goal Crusher");
  await device.cheered();
  await expect(device.page.getByRole("heading", { name: "Goal reached" })).toBeVisible();
});

test("family milestones reach every phone", async ({ phone, family }) => {
  for (const day of ["02", "03", "04"]) await family.had([...PEOPLE], `2027-01-${day}`);
  await family.had([...PEOPLE], "2027-01-05");
  const ben = await (await phone()).open("Ben");
  const poppy = await (await phone()).open("Poppy");
  await ben.log("Running", 30); // the 25th
  for (const device of [ben, poppy]) {
    await expect(device.celebration).toContainText("Stronger Together");
    await expect(device.celebration).toContainText("The whole family");
    await device.cheered();
  }
  await poppy.go("Family");
  await expect(poppy.page.getByText("25 more activities to 50")).toBeVisible();
  await expect(poppy.page.locator(".badges li[data-earned] b")).toHaveText(["Family Time", "All In", "Stronger Together"]);
});

test("the calendar opens a day, and adds to one that is empty", async ({ phone, family }) => {
  await family.had(["Tess"], "2027-01-04", { type: "hiking" });
  const device = await (await phone()).open("Tess");
  await device.go("Progress");
  await device.page.getByRole("button", { name: "Monday 4 January: 1 activity" }).click();
  await expect(device.sheet).toContainText("Hiking");
  await device.page.goBack();
  await device.page.getByRole("button", { name: "Sunday 3 January: nothing logged" }).click();
  await device.sheet.getByRole("button", { name: "Add an activity" }).click();
  await expect(device.sheet.getByLabel("Another day")).toHaveValue("2027-01-03");
  await device.pick("Walking");
  await device.pick("30 minutes");
  await device.save();
  await expect(device.page.getByRole("button", { name: "Sunday 3 January: 1 activity" })).toBeVisible();
});
