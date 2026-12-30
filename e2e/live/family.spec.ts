import { join } from "node:path";
import { expect, test, type Browser, type Download, type Page, type WebSocketRoute } from "@playwright/test";
import { TRY_OUT } from "../../dev/example";
import { Phone } from "../family";

/**
 * Two phones on the development site: the real servers, database and network. Everything recorded here
 * is deleted again. It presses the app's buttons by name, so it changes when their words do.
 */

const LINK_CODE = TRY_OUT.code.replaceAll("-", "");
const SAID = "3 × 10 press-ups\n3 × 10 lunges\n3 × 15 sit-ups";

const newPhone = async (browser: Browser): Promise<Page> => {
  const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
  const cheer = page.locator("dialog.celebration[open]");
  await page.addLocatorHandler(cheer, async () => cheer.getByRole("button", { name: "Nice" }).click());
  return page;
};
const mine = (phone: Phone, note: string) => phone.page.locator("main .session").filter({ hasText: note });
const ACTIVITIES = /^Activit(y|ies)$/;
const SHARED = /^Shared activit(y|ies)$/;
const figure = (phone: Phone, label: RegExp) => phone.page.locator(".figures > div").filter({ has: phone.page.getByText(label) }).locator("dd");
const read = async (phone: Phone, label: RegExp): Promise<number> => Number(await figure(phone, label).innerText());
const text = async (download: Download): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
};

const signOut = async (phone: Phone): Promise<void> => {
  await phone.page.getByRole("button", { name: /Switch profile/ }).click();
  await phone.sheet.getByRole("button", { name: "Sign this phone out" }).click();
  await phone.sheet.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(phone.page.getByLabel("Family code")).toBeVisible();
};
const deleteIt = async (phone: Phone, note: string, what: RegExp): Promise<void> => {
  await mine(phone, note).getByRole("button", { name: what }).click();
  await phone.sheet.getByRole("button", { name: "Delete" }).click();
  await phone.sheet.getByRole("group").getByRole("button", { name: "Delete" }).click();
  await expect(mine(phone, note)).toHaveCount(0);
};

test("two phones share one record, live: log, see, high five, refresh, sign out, correct, export and delete", async ({ browser }) => {
  const one = await new Phone(await newPhone(browser)).open("Tess");
  const two = await new Phone(await newPhone(browser)).open("Max");
  expect(one.page.url()).not.toContain(LINK_CODE);

  // The figures before, on both phones.
  await two.go("Family");
  const activities = await read(two, ACTIVITIES);
  const shared = await read(two, SHARED);
  await one.go("Progress");
  const own = await read(one, ACTIVITIES);
  await two.go("Activity");

  const stamp = `Automatic check ${Date.now()}`;
  await one.startLog();
  await one.pick("Together");
  await one.who("Ben");
  await one.pick("Strength training");
  await one.pick("30 minutes");
  await one.sheet.getByLabel("What did you do?").fill(`${SAID}\n${stamp}`);
  const began = Date.now();
  await one.sheet.locator(".sheet-foot button").click();
  await expect(one.toast).toContainText("Saved for 2 people");
  console.log(`Saved in ${Date.now() - began} ms`);
  await expect(mine(two, stamp)).toHaveCount(1);
  console.log(`On the other phone after ${Date.now() - began} ms`);
  await expect(mine(two, stamp)).toContainText("Ben and Tess");
  await expect(mine(two, stamp).locator(".session-note")).toHaveText(`${SAID}\n${stamp}`, { useInnerText: true });

  // One session, counted for each of the two in it, everywhere, without a refresh.
  await expect(figure(one, ACTIVITIES)).toHaveText(String(own + 1));
  await two.go("Family");
  await expect(figure(two, ACTIVITIES)).toHaveText(String(activities + 2));
  await expect(figure(two, SHARED)).toHaveText(String(shared + 1));

  await one.go("Activity");
  await two.go("Activity");
  await mine(two, stamp).getByRole("button", { name: /^High five/ }).click();
  await expect(mine(one, stamp).locator(".fives-from")).toContainText("1 high five");
  await expect(one.toast.filter({ hasText: "High five from Max" })).toBeVisible();

  // Nothing is kept only on the phone: signed out, it forgets everything; the link brings it all back.
  await one.page.reload();
  await expect(mine(one, stamp)).toHaveCount(1);
  await signOut(one);
  await expect(one.page.locator("body")).not.toContainText("Tess");
  const kept = await one.page.evaluate(() => JSON.stringify(localStorage));
  expect(kept).not.toContain(stamp);
  expect(kept).not.toContain("Tess");
  await one.page.goto("about:blank");
  await one.open("Tess");
  await one.go("Activity");
  await expect(mine(one, stamp).locator(".session-note")).toHaveText(`${SAID}\n${stamp}`, { useInnerText: true });

  // A correction reaches everyone, and keeps what was written.
  await mine(one, stamp).getByRole("button", { name: /Strength/ }).click();
  await one.sheet.getByRole("button", { name: "Edit" }).click();
  await expect(one.sheet.getByLabel("What did you do?")).toHaveValue(`${SAID}\n${stamp}`);
  await one.pick("45 minutes");
  await one.sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(mine(two, stamp)).toContainText("45 min");
  await expect(mine(two, stamp)).toContainText("3 × 15 sit-ups");

  await two.go("Family");
  const [download] = await Promise.all([two.page.waitForEvent("download"), two.page.getByRole("button", { name: "Save as a spreadsheet" }).click()]);
  const rows = (await text(download)).split("\r\n").filter((row) => row.includes(stamp));
  expect(rows).toHaveLength(2);
  for (const row of rows) expect(row).toContain(`,Strength training,45,`);
  for (const row of rows) expect(row).toContain(`"${SAID}\n${stamp}"`);

  await deleteIt(one, stamp, /Strength/);
  await expect(figure(two, ACTIVITIES)).toHaveText(String(activities));
  await expect(figure(two, SHARED)).toHaveText(String(shared));
  await one.go("Progress");
  await expect(figure(one, ACTIVITIES)).toHaveText(String(own));
  for (const phone of [one, two]) await signOut(phone);
});

test("a lost signal, live: kept on the phone, never called saved, then recorded once", async ({ browser }) => {
  // The connection passes through here, so it can be cut, or cut just before the reply arrives.
  let signal: "ok" | "none" | "lose the reply" = "ok";
  const open = new Set<WebSocketRoute>();
  const cut = async (): Promise<void> => {
    signal = "none";
    await Promise.all([...open].map((socket) => socket.close()));
    open.clear();
  };
  const page = await newPhone(browser);
  await page.routeWebSocket(/\/sync$/, (socket) => {
    if (signal === "none") {
      void socket.close();
      return;
    }
    const server = socket.connectToServer();
    open.add(socket);
    server.onMessage((message) => {
      if (signal === "lose the reply" && String(message).includes('"MutationResponse"')) void cut();
      else if (signal !== "none") socket.send(message);
    });
  });
  const one = await new Phone(page).open("Tess");
  const two = await new Phone(await newPhone(browser)).open("Max");
  await one.go("Activity");
  await two.go("Activity");
  const log = async (note: string): Promise<void> => {
    await one.startLog();
    await one.pick("Hiking");
    await one.pick("15 minutes");
    await one.sheet.getByLabel("What did you do?").fill(note);
    await one.sheet.locator(".sheet-foot button").click();
  };

  const first = `No signal ${Date.now()}`;
  await cut();
  await expect(one.strip).toContainText("No connection");
  await log(first);
  await expect(one.sheet.getByRole("heading", { name: "Not saved yet" })).toBeVisible();
  await one.sheet.getByRole("button", { name: "OK" }).click();
  await expect(one.strip).toContainText("1 activity is not saved yet");
  await expect(one.toast.filter({ hasText: "Saved" })).toHaveCount(0);
  await expect(mine(two, first)).toHaveCount(0);
  signal = "ok";
  await expect(mine(two, first)).toHaveCount(1);
  await expect(one.strip).toHaveCount(0);

  const second = `Lost reply ${Date.now()}`;
  signal = "lose the reply";
  await log(second);
  await expect(one.sheet.getByRole("heading", { name: "Not saved yet" })).toBeVisible();
  await one.sheet.getByRole("button", { name: "OK" }).click();
  await expect(mine(two, second)).toHaveCount(1); // it did arrive; the phone just does not know
  signal = "ok";
  await expect(one.strip).toHaveCount(0);
  await one.page.reload();
  await expect(mine(one, second)).toHaveCount(1);
  await expect(mine(two, second)).toHaveCount(1);

  await deleteIt(one, first, /Hiking/);
  await deleteIt(one, second, /Hiking/);
  for (const phone of [one, two]) await signOut(phone);
});

test("a photo reaches the other phone, survives a refresh, and is gone once an animal is chosen", async ({ browser }) => {
  const one = await new Phone(await newPhone(browser)).open("Tess");
  const two = await new Phone(await newPhone(browser)).open("Max");
  const hers = two.page.locator("img.avatar-face");
  await two.go("Family");
  await expect(two.page.locator(".matrix")).toBeVisible();
  const before = await hers.count();
  const change = async (): Promise<void> => {
    await one.page.getByRole("button", { name: /Switch profile/ }).click();
    await one.sheet.getByRole("button", { name: /Change my picture/ }).click();
  };

  await change();
  const [chooser] = await Promise.all([one.page.waitForEvent("filechooser"), one.sheet.getByRole("button", { name: "Choose a photo" }).click()]);
  await chooser.setFiles(join(import.meta.dirname, "../portrait.jpg"));
  const began = Date.now();
  await one.sheet.getByRole("button", { name: "Save picture" }).click();
  await expect(one.toast).toContainText("Picture saved");
  console.log(`Photo saved in ${Date.now() - began} ms`);
  await expect(hers).toHaveCount(before + 1);
  console.log(`On the other phone after ${Date.now() - began} ms`);
  await one.page.reload();
  await expect(one.page.locator(".me img")).toBeVisible();

  await change();
  await one.sheet.getByRole("button", { name: "Choose an animal" }).click();
  await one.sheet.getByRole("button", { name: /^Gecko/ }).click();
  await expect(one.page.locator(".me img")).toHaveCount(0);
  await expect(hers).toHaveCount(before);
  await signOut(one);
  await signOut(two);
});
