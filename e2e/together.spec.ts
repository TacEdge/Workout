import { PEOPLE, expect, test } from "./family";

test("what one phone records shows on another without a refresh, and high fives come back", async ({ phone }) => {
  const aroha = await (await phone()).open("Aroha");
  const max = await (await phone()).open("Max");
  await max.go("Activity");
  await aroha.log("Swimming", 30);
  await expect(max.sessions()).toHaveCount(1);
  await expect(max.sessions()).toContainText("Aroha");

  await aroha.cheered();
  await aroha.go("Activity");
  const give = max.page.getByRole("button", { name: /^High five/ });
  await give.click();
  await expect(give).toHaveAttribute("aria-pressed", "true");
  // Aroha is told, sees who it was from, and has no button to cheer herself.
  await expect(aroha.toast).toContainText("High five from Max");
  await expect(aroha.toast).toContainText("Swimming, 30 min");
  await expect(aroha.page.locator(".fives-from")).toContainText("1 high five");
  await expect(aroha.page.locator(".fives-from")).toContainText("High five from Max");
  await expect(aroha.page.getByRole("button", { name: /^High five/ })).toHaveCount(0);
  await give.click();
  await expect(give).toHaveAttribute("aria-pressed", "false");
  await expect(aroha.page.locator(".fives-from")).toHaveCount(0);

  await aroha.sessions().getByRole("button", { name: /Swimming/ }).click();
  await aroha.sheet.getByRole("button", { name: "Delete" }).click();
  await aroha.sheet.getByRole("group").getByRole("button", { name: "Delete" }).click();
  await expect(max.sessions()).toHaveCount(0);
});

test("an activity someone deletes while it is open elsewhere closes there too", async ({ phone, family }) => {
  await family.had(["Aroha", "Max"], "2027-01-05");
  const aroha = await (await phone()).open("Aroha");
  const max = await (await phone()).open("Max");
  for (const device of [aroha, max]) {
    await device.go("Activity");
    await device.sessions().getByRole("button", { name: /Walking/ }).click();
  }
  await aroha.sheet.getByRole("button", { name: "Delete" }).click();
  await aroha.sheet.getByRole("group").getByRole("button", { name: "Delete" }).click();
  await expect(max.sheet).toHaveCount(0);
});

test("the feed can be narrowed to a person and a day", async ({ phone, family }) => {
  await family.had(["Aroha"], "2027-01-05", { type: "running" });
  await family.had(["Aroha", "Ben"], "2027-01-04", { type: "cycling" });
  await family.had(["Tess"], "2027-01-04", { type: "swimming" });
  await family.had(["Tess"], "2027-01-02", { type: "walking" });
  const device = await (await phone()).open("Tess");
  await device.go("Activity");
  await expect(device.sessions()).toHaveCount(4);
  await expect(device.page.locator("main h2")).toHaveText(["Today", "Yesterday", "Sat 2 Jan"]);
  // The filter names everyone, so nobody has to know the animals.
  await expect(device.page.locator(".person-tabs label")).toHaveText(["All", ...PEOPLE]);
  await expect(device.page.getByRole("radio", { name: "All" })).toBeChecked();

  await device.page.getByRole("radio", { name: "Aroha" }).click();
  await expect(device.sessions()).toHaveCount(2);
  await device.page.getByLabel("Day").selectOption("2027-01-04");
  await expect(device.sessions()).toHaveCount(1);
  await expect(device.sessions()).toContainText("Cycling");
  await device.page.getByRole("radio", { name: "Poppy" }).click();
  await expect(device.page.getByText("Poppy has nothing logged for yesterday.")).toBeVisible();
  await device.page.getByRole("button", { name: "Show everything" }).click();
  await expect(device.sessions()).toHaveCount(4);
});

test("the family matrix is six by thirteen, tells three states apart, and opens a day", async ({ phone, family }) => {
  await family.had(["Aroha", "Ben", "Nana Jo", "Tess", "Max", "Poppy"], "2027-01-02", { minutes: 60, note: "Beach" });
  await family.had(["Ben"], "2027-01-02", { type: "running" });
  await family.had(["Tess"], "2027-01-04");
  const device = await (await phone()).open("Nana Jo");
  await device.go("Family");
  const cells = device.page.locator(".cell");
  await expect(cells).toHaveCount(6 * 13);
  await expect(device.page.locator(".cell[data-state=active]")).toHaveCount(7);
  await expect(device.page.locator(".cell[data-state=quiet]")).toHaveCount(6 * 4 - 7);
  await expect(device.page.locator(".cell[data-state=future]")).toHaveCount(6 * 9);
  await expect(device.page.locator(".matrix tfoot tr").last().locator("td")).toHaveText(["", "0", "1", "0", ...Array<string>(9).fill("")]);
  await expect(device.page.getByLabel("Everyone, Saturday 2 January")).toBeVisible();
  // Today's column is marked from the dates down through all six rows.
  await expect(device.page.locator(".matrix thead th[data-today]")).toHaveCount(1);
  await expect(device.page.locator(".matrix td[data-today] .cell")).toHaveCount(6);

  await device.page.getByRole("button", { name: "Ben, Saturday 2 January: 2 activities" }).click();
  await expect(device.sheet.locator(".session")).toHaveCount(2);
  await expect(device.sheet).toContainText("Running");
  await expect(device.sheet).toContainText("Beach");
  await device.page.goBack();
  await expect(device.sheet).toHaveCount(0);

  await expect(device.figure("Activities")).toHaveText("8");
  await expect(device.figure("Active time")).toHaveText("7 h");
  await expect(device.figure("Shared activity")).toHaveText("1");
  await expect(device.page.getByText("17 more activities to 25")).toBeVisible();
});

test("the spreadsheet has one row for each person in each session, and opens in Excel with its accents", async ({ phone, family }) => {
  await family.had(["Aroha", "Ben"], "2027-01-03", { type: "walking", minutes: 45, effort: "easy", note: 'Whakatāne, "the long way"' });
  await family.had(["Tess"], "2027-01-04", { type: "sports", minutes: 90, note: "=1+1" });
  const device = await (await phone()).open("Aroha");
  await device.go("Family");
  const [download] = await Promise.all([device.page.waitForEvent("download"), device.page.getByRole("button", { name: "Save as a spreadsheet" }).click()]);
  expect(download.suggestedFilename()).toBe("family-fit-2027.csv");
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  const bytes = Buffer.concat(chunks);
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const lines = bytes.toString("utf8").slice(1).trim().split("\r\n");
  expect(lines).toHaveLength(4);
  expect(lines[1]).toContain('Aroha,Walking,45,Easy,"Whakatāne, ""the long way""",Yes,1,2,Aroha');
  expect(lines[2]).toContain("Ben,Walking,45");
  expect(lines[3]).toContain("'=1+1");
});
