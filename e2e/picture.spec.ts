import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { MAX_PICTURE_BYTES, PICTURE_SIDE } from "../shared/picture";
import type { Participant } from "../shared/model";
import { SAFARI, expect, test, type Backend, type Phone } from "./family";

/** An invented person, drawn. Stored on its side, with a place, a time and a camera written into it. */
const PORTRAIT = join(import.meta.dirname, "portrait.jpg");
const LEAKS = /Exif|Invented|Secret|2027:01/;

const person = async (family: Backend, name: string): Promise<Participant> => {
  const found = (await family.snapshot()).participants.find((p) => p.name === name);
  if (!found) throw new Error(`Nobody is called ${name}`);
  return found;
};
const stored = async (family: Backend, id: string | null): Promise<Buffer | null> => {
  const answer = (await family.run("query", "pictures:get", { token: "observer".padEnd(43, "0"), id })) as { $bytes: string } | null;
  return answer && Buffer.from(answer.$bytes, "base64");
};
const openPictures = async (phone: Phone): Promise<void> => {
  await phone.page.getByRole("button", { name: /Switch profile/ }).click();
  await phone.sheet.getByRole("button", { name: /Change my picture/ }).click();
};
const give = async (phone: Phone, way: string, file: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> => {
  const [chooser] = await Promise.all([phone.page.waitForEvent("filechooser"), phone.sheet.getByRole("button", { name: way }).click()]);
  await chooser.setFiles(file);
};
const savePicture = (phone: Phone): Promise<void> => phone.sheet.getByRole("button", { name: "Save picture" }).click();
/** The colour at a place in a picture, each from 0 to 1. */
const colours = (page: Page, jpeg: Buffer, places: [number, number][]) =>
  page.evaluate(
    async ([source, spots]) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const c = canvas.getContext("2d");
      c?.drawImage(image, 0, 0);
      return { width: canvas.width, height: canvas.height, at: spots.map(([x, y]) => [...(c?.getImageData(x * canvas.width, y * canvas.height, 1, 1).data ?? [])].slice(0, 3)) };
    },
    [`data:image/jpeg;base64,${jpeg.toString("base64")}`, places] as const,
  );
const png = async (page: Page, colour: string): Promise<Buffer> =>
  Buffer.from(
    await page.evaluate((fill) => {
      const canvas = document.createElement("canvas");
      canvas.width = 500;
      canvas.height = 300;
      const c = canvas.getContext("2d");
      if (c) c.fillStyle = fill;
      c?.fillRect(0, 0, 500, 300);
      return canvas.toDataURL("image/png").split(",")[1] ?? "";
    }, colour),
    "base64",
  );

test("a photo shows on every phone, everywhere, the right way up and with nothing of the camera's in it", async ({ phone, family }) => {
  await family.had(["Tess"], "2027-01-04", { note: "Hill loop" });
  const tess = await (await phone()).open("Tess");
  const max = await (await phone()).open("Max");
  const before = await family.snapshot();

  await openPictures(tess);
  await give(tess, "Choose a photo", PORTRAIT);
  await expect(tess.sheet.getByRole("heading", { name: "Move and zoom" })).toBeFocused();
  await savePicture(tess);
  await expect(tess.toast).toContainText("Picture saved");
  await expect(tess.sheet).toHaveCount(0);
  await expect(tess.page.locator(".me img")).toBeVisible();

  // The other phone, without being touched.
  const face = max.page.locator("img.avatar-face");
  await expect(max.page.locator(".today li").filter({ hasText: "Tess" }).locator("img")).toBeVisible();
  await max.go("Activity");
  await expect(max.sessions().first().locator("img")).toBeVisible();
  await expect(max.page.locator(".person-tabs img")).toHaveCount(1);
  await max.go("Progress");
  await expect(face).toHaveCount(1);
  await max.go("Family");
  await expect(max.page.locator(".matrix img")).toHaveCount(1);
  await max.startLog();
  await expect(max.sheet.locator("img")).toHaveCount(1);
  await max.page.goBack();

  // Only her picture is different. What she has done, and who is on which phone, is as it was.
  const after = await family.snapshot();
  const { picture } = await person(family, "Tess");
  expect(after).toEqual({ ...before, participants: before.participants.map((p) => (p.name === "Tess" ? { ...p, picture } : p)) });

  const jpeg = await stored(family, picture);
  if (!jpeg) throw new Error("Nothing was stored");
  expect(readFileSync(PORTRAIT, "latin1")).toMatch(LEAKS);
  expect(jpeg.toString("latin1")).not.toMatch(LEAKS);
  expect(jpeg.length).toBeLessThan(MAX_PICTURE_BYTES);
  const seen = await colours(tess.page, jpeg, [[0.5, 0.02], [0.5, 0.97]]);
  expect([seen.width, seen.height]).toEqual([PICTURE_SIDE, PICTURE_SIDE]);
  const [sky, shirt] = seen.at;
  expect(sky?.[2], "blue sky at the top").toBeGreaterThan(200);
  expect(shirt?.[2], "an orange shirt at the bottom").toBeLessThan(110);

  // Kept on the phone, so faces show without a signal.
  await max.page.evaluate(() => navigator.serviceWorker.ready);
  await family.network("down");
  await max.page.reload();
  await expect(max.page.locator(".matrix img")).toBeVisible();
});

test("another picture replaces it, and an animal is always there to go back to", async ({ phone, family }) => {
  const tess = await (await phone()).open("Tess");
  const max = await (await phone()).open("Max");
  await openPictures(tess);
  await give(tess, "Take a photo", PORTRAIT);
  await savePicture(tess);
  await expect(max.page.locator(".today img")).toBeVisible();
  const first = (await person(family, "Tess")).picture;

  await openPictures(tess);
  await give(tess, "Choose a photo", { name: "red.png", mimeType: "image/png", buffer: await png(tess.page, "#d02020") });
  await savePicture(tess);
  await expect.poll(async () => (await person(family, "Tess")).picture).not.toBe(first);
  const second = (await person(family, "Tess")).picture;
  expect(await stored(family, first), "the one before is deleted").toBeNull();
  const jpeg = await stored(family, second);
  expect((await colours(tess.page, jpeg ?? Buffer.alloc(0), [[0.5, 0.5]])).at[0]?.[0]).toBeGreaterThan(190);

  await openPictures(tess);
  await tess.sheet.getByRole("button", { name: "Choose an animal" }).click();
  await expect(tess.sheet.getByRole("button", { name: /^Orca/ })).toContainText("Ben");
  await tess.sheet.getByRole("button", { name: /^Orca/ }).click();
  await expect(tess.toast).toContainText("Picture saved");
  await expect(tess.page.locator("img.avatar-face")).toHaveCount(0);
  await expect(max.page.locator("img.avatar-face")).toHaveCount(0);
  expect(await person(family, "Tess")).toMatchObject({ avatar: "orca", picture: null });
  expect(await stored(family, second)).toBeNull();
  expect(await max.page.evaluate(() => localStorage.getItem("workout.pictures"))).toBeNull();
});

test("the circle follows a finger, a pinch, the slider and the arrow keys, and never shows past the edge", async ({ phone }) => {
  const device = await (await phone()).open("Tess");
  const { page } = device;
  await openPictures(device);
  await give(device, "Choose a photo", PORTRAIT);
  const view = device.sheet.getByRole("img", { name: /Your picture/ });
  const zoom = device.sheet.getByRole("slider", { name: "Zoom" });
  const look = (): Promise<string> => view.evaluate((c) => (c as HTMLCanvasElement).toDataURL("image/jpeg", 0.3));
  await expect(view).toBeVisible();
  // Once the sheet has finished rising.
  await expect.poll(() => page.locator(".sheet").evaluate((e) => e.getAnimations().length)).toBe(0);
  const box = await view.boundingBox();
  if (!box) throw new Error("There is nothing to move");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];

  const start = await look();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 60, { steps: 4 });
  await page.mouse.up();
  const dragged = await look();
  expect(dragged).not.toBe(start);
  await view.press("ArrowUp");
  expect(await look()).not.toBe(dragged);

  await zoom.fill("2");
  // Pulled a long way past its corner: it stops at the edge, so another pull changes nothing.
  const pull = async (): Promise<string> => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 900, y + 900, { steps: 3 });
    await page.mouse.up();
    return look();
  };
  expect(await pull()).toBe(await pull());

  if (SAFARI) return; // its test driver has no second finger
  const fingers = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", apart: number) =>
    fingers.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x - apart, y, id: 1 }, { x: x + apart, y, id: 2 }] });
  await zoom.fill("1");
  await touch("touchStart", 40);
  for (const apart of [50, 60, 70, 80]) await touch("touchMove", apart);
  await touch("touchEnd", 0);
  expect(Number(await zoom.inputValue())).toBeCloseTo(2, 1);
});

test("a picture that cannot be sent changes nothing, and is still there to try again", async ({ phone, family }) => {
  const tess = await (await phone()).open("Tess");
  await openPictures(tess);
  await give(tess, "Choose a photo", PORTRAIT);
  await family.network("down");
  await expect(tess.strip).toContainText("No connection");
  await savePicture(tess);
  await expect(tess.sheet.getByRole("alert")).toContainText("Not saved. There is no connection. Your picture has not changed.");
  await expect(tess.toast).toHaveCount(0);
  expect((await person(family, "Tess")).picture).toBeNull();

  await family.network("ok");
  await expect(tess.strip).toHaveCount(0, { timeout: 15_000 });
  await savePicture(tess);
  await expect(tess.toast).toContainText("Picture saved");
  const first = (await person(family, "Tess")).picture;
  expect(first).not.toBeNull();

  // The signal goes part-way through the next one. It says so, never "saved", until it knows.
  await openPictures(tess);
  await give(tess, "Choose a photo", { name: "red.png", mimeType: "image/png", buffer: await png(tess.page, "#d02020") });
  await expect(tess.toast).toHaveCount(0);
  await family.network("lose-replies");
  await savePicture(tess);
  await expect(tess.sheet).toContainText("Still sending. Your old picture stays until this one is saved.", { timeout: 8000 });
  await expect(tess.toast).toHaveCount(0);
  await family.network("ok");
  await expect(tess.toast).toContainText("Picture saved", { timeout: 15_000 });
  expect((await person(family, "Tess")).picture).not.toBe(first);
});

test("what is not a picture is turned away kindly", async ({ phone, family }) => {
  const device = await (await phone()).open("Tess");
  await openPictures(device);
  await give(device, "Choose a photo", { name: "list.txt", mimeType: "text/plain", buffer: Buffer.from("milk, bread") });
  await expect(device.sheet.getByRole("alert")).toHaveText("That is not a picture. Choose a photo instead.");
  await give(device, "Choose a photo", { name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not really") });
  await expect(device.sheet.getByRole("alert")).toHaveText("That picture could not be opened. Try another one, or take a photo.");
  await give(device, "Choose a photo", PORTRAIT);
  await expect(device.sheet.getByRole("button", { name: "Save picture" })).toBeEnabled();
  await device.sheet.getByRole("button", { name: "Choose another" }).click();
  await expect(device.sheet.getByRole("button", { name: "Take a photo" })).toBeVisible();
  expect((await person(family, "Tess")).picture).toBeNull();
});

test("a new version does not restart the app while the camera is open", async ({ phone, family }) => {
  const device = await (await phone()).open("Tess");
  const { page } = device;
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const look = (state: "visible" | "hidden"): Promise<void> =>
    page.evaluate((s) => {
      Object.defineProperty(document, "visibilityState", { value: s, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await family.release();
  await look("visible");
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(true);
  await openPictures(device);
  await look("hidden");
  await look("visible");
  await give(device, "Take a photo", PORTRAIT);
  await look("hidden");
  await look("visible");
  await savePicture(device);
  await expect(device.toast).toContainText("Picture saved");
  await expect(page.locator('meta[name="release"]')).toHaveCount(0);
  await Promise.all([page.waitForEvent("load"), look("hidden")]);
  await expect(page.locator('meta[name="release"]')).toHaveAttribute("content", "2");
  await expect(page.locator(".me img")).toBeVisible();
});

test("signing out takes everyone's picture off the phone", async ({ phone }) => {
  const device = await (await phone()).open("Tess");
  await openPictures(device);
  await give(device, "Choose a photo", PORTRAIT);
  await savePicture(device);
  await expect(device.page.locator(".me img")).toBeVisible();
  const kept = (): Promise<string> => device.page.evaluate(() => JSON.stringify(localStorage));
  expect(await kept()).toContain("data:image/jpeg");
  await device.page.getByRole("button", { name: /Switch profile/ }).click();
  await device.sheet.getByRole("button", { name: "Sign this phone out" }).click();
  await device.sheet.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(device.page.getByLabel("Family code")).toBeVisible();
  expect(await kept()).not.toContain("data:image/jpeg");
});
