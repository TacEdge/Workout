import { join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { CODE, PEOPLE, SAFARI, expect, test, type Backend, type Phone } from "./family";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1";

test("can be added to the home screen, and opens there with no signal", async ({ phone, family }) => {
  await family.had(["Ben"], "2027-01-05", { type: "running" });
  const device = await (await phone()).open("Ben");
  const { page } = device;
  const manifest = (await (await page.request.get("/manifest.webmanifest")).json()) as {
    display: string;
    start_url: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.filter((i) => i.purpose === "maskable")).toHaveLength(1);
  // Every icon is there, is a picture, and is the size it says.
  const apple = (await page.locator('link[rel="apple-touch-icon"]').getAttribute("href")) ?? "";
  for (const { src, sizes } of [...manifest.icons, { src: apple, sizes: "180x180" }]) {
    const size = await page.evaluate(async (address) => {
      const image = new Image();
      image.src = address;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, src);
    expect(size, src).toBe(sizes);
  }
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "Family Fit");

  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!SAFARI) {
    // Chrome's own answer to "can this be installed?".
    const chrome = await page.context().newCDPSession(page);
    const { installabilityErrors } = (await chrome.send("Page.getInstallabilityErrors")) as { installabilityErrors: { errorId: string }[] };
    expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([]);
  }
  await expect.poll(() => page.evaluate(() => caches.keys().then((k) => k.length))).toBeGreaterThan(0);
  // Safari's engine for Linux cannot open a page while the test holds it offline, so there only the data is cut off.
  if (!SAFARI) await page.context().setOffline(true);
  await family.network("down");
  await page.goto("/progress");
  await expect(page.getByRole("heading", { name: "My progress" })).toBeVisible();
  await expect(device.figure("Activity")).toHaveText("1");
  await expect(device.strip).toContainText("No connection. Showing the last update.");
});

test("on an iPhone the address keeps the code, so the home-screen app can let itself in", async ({ phone }) => {
  const device = await (await phone({ userAgent: IPHONE })).open("Tess");
  expect(device.page.url()).toContain(`#join=${CODE}`);
  // With no manifest link, Safari opens the home-screen app at this address, not at a bare one.
  await expect(device.page.locator('link[rel="manifest"]')).toHaveCount(0);
  await device.go("Family");
  expect(device.page.url()).toContain(`#join=${CODE}`);

  // The home-screen app starts with a memory of its own.
  const installed = await phone({ userAgent: IPHONE });
  await installed.page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
  await installed.page.goto(new URL(device.page.url()).pathname + new URL(device.page.url()).hash);
  await expect(installed.page.getByRole("heading", { name: "Who are you?" })).toBeVisible();

  await device.page.getByRole("button", { name: /Switch profile/ }).click();
  await device.sheet.getByRole("button", { name: "Add to home screen" }).click();
  await expect(device.sheet).toContainText("Tap Share in the browser bar");
});

/** A busy fortnight, to see every screen with something on it. */
const busy = async (family: Backend): Promise<void> => {
  await family.had([...PEOPLE], "2027-01-02", { minutes: 60, note: "Beach at low tide, then the long way home over the headland" });
  await family.had(["Ben"], "2027-01-03", { type: "strength", minutes: 45, effort: "hard" });
  await family.had(["Aroha", "Nana Jo", "Tess", "Max"], "2027-01-04", { type: "stretching", minutes: 90 });
  await family.had(["Tess"], "2027-01-05", { type: "sports", minutes: 720 });
};

const everyScreen = async (device: Phone, look: (name: string) => Promise<void>): Promise<void> => {
  await look("Home");
  for (const tab of ["Activity", "Progress", "Family"] as const) {
    await device.go(tab);
    await expect(device.page.locator("main h1")).toBeVisible();
    await look(tab);
  }
  await device.startLog();
  await device.pick("Together");
  await device.pick("Other length");
  await device.sheet.getByRole("button", { name: "Add effort" }).click();
  await look("Log");
  await device.page.goBack();
  await device.page.getByRole("button", { name: /Switch profile/ }).click();
  await look("Profile");
  await device.sheet.getByRole("button", { name: /Change my picture/ }).click();
  await look("My picture");
  await device.sheet.locator("input[type=file]").last().setInputFiles(join(import.meta.dirname, "portrait.jpg"));
  await expect(device.sheet.getByRole("button", { name: "Save picture" })).toBeInViewport({ ratio: 1 });
  await look("Move and zoom");
  await device.sheet.getByRole("button", { name: "Choose another" }).click();
  await device.sheet.getByRole("button", { name: "Choose an animal" }).click();
  await look("Choose an animal");
  await device.page.goBack();
  await device.page.getByRole("button", { name: /Switch profile/ }).click();
  await device.sheet.getByRole("button", { name: "Set a goal" }).click();
  await look("Goal");
};

/** Whatever does not fit, or is too small for a thumb. */
const misfits = (device: Phone, people: readonly string[]): Promise<string[]> =>
  device.page.evaluate((names) => {
    const found: string[] = [];
    const root = document.scrollingElement;
    if (root && root.scrollWidth > window.innerWidth) found.push(`scrolls sideways by ${root.scrollWidth - window.innerWidth}`);
    const scope = document.querySelector("dialog[open]") ?? document;
    for (const e of scope.querySelectorAll<HTMLElement>("button, select, textarea, input, a")) {
      const target = e.closest("label") ?? e;
      const r = target.getBoundingClientRect();
      if (r.width === 0) continue;
      const say = (e.getAttribute("aria-label") ?? target.textContent ?? "").trim().slice(0, 30);
      // Thirteen days, or six people, across the smallest phone cannot each be 44 wide.
      const [w, h] = e.classList.contains("cell") ? [18, 44] : e.closest(".person-tabs, .people, .today, .calendar") ? [35, 44] : [44, 44];
      if (r.width < w - 0.5 || r.height < h - 0.5) found.push(`"${say}" is ${Math.round(r.width)} by ${Math.round(r.height)}`);
      if (r.left < -0.5 || r.right > window.innerWidth + 0.5) found.push(`"${say}" runs off the side`);
    }
    for (const e of scope.querySelectorAll<HTMLElement>("button > span, .types span, .choice span, .figures dd, h1, h2")) {
      if (!e.matches(".visually-hidden, .avatar") && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) found.push(`"${e.textContent}" is cut off`);
    }
    // A name is always whole: never cut short, and never run under its neighbour.
    for (const e of scope.querySelectorAll<HTMLElement>("*")) {
      const own = [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && names.includes(n.textContent?.trim() ?? ""));
      if (own && !e.closest(".visually-hidden") && e.clientWidth > 0 && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 4)) found.push(`the name "${e.textContent}" is cut off`);
    }
    return found;
  }, people);

for (const [width, height, what] of [
  [320, 568, "the smallest iPhone"],
  [375, 667, "iPhone SE"],
  [390, 844, "iPhone"],
  [430, 932, "a large phone"],
  [820, 1180, "a tablet"],
  [1280, 800, "a computer"],
] as const) {
  test(`fits ${what} (${width} by ${height}) with room for a thumb`, async ({ phone, family }) => {
    await busy(family);
    const device = await (await phone({ viewport: { width, height } })).open("Tess");
    await everyScreen(device, async (name) => {
      const problems = await misfits(device, PEOPLE);
      expect.soft(problems, name).toEqual([]);
    });
  });
}

test.describe("a family with longer names", () => {
  const people = ["Granddad", "Gran", "Esme", "Big Walter", "Wee Walter", "Ruth"];
  test.use({ settings: { now: "2027-01-05T09:00:00+13:00", config: { participants: people } } });

  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932]] as const) {
    test(`shows every name whole, everywhere, at ${width} by ${height}`, async ({ phone, family }) => {
      await family.had(people, "2027-01-02", { note: "3 × 10 press-ups\n3 × 10 lunges\n3 × 15 sit-ups" });
      await family.had(["Big Walter", "Wee Walter"], "2027-01-04", { type: "sports" });
      await family.had(["Wee Walter"], "2027-01-05", { type: "cycling" });
      const device = await (await phone({ viewport: { width, height } })).open();
      expect.soft(await misfits(device, people), "Who are you?").toEqual([]);
      await device.page.getByRole("button", { name: "Big Walter", exact: true }).click();
      await everyScreen(device, async (name) => expect.soft(await misfits(device, people), name).toEqual([]));
      await device.page.goBack();
      await device.go("Family");
      await expect(device.page.locator(".matrix tbody th")).toHaveText(people);
      await device.page.getByRole("button", { name: /Wee Walter.*4 Jan/ }).click();
      await expect(device.sheet).toContainText("Big Walter and Wee Walter");
      expect.soft(await misfits(device, people), "A day in the grid").toEqual([]);
    });
  }
});

for (const [width, height, keyboard] of [[375, 667, 260], [390, 844, 336], [430, 932, 346]] as const) {
  test(`with the keyboard up on ${width} by ${height}, what is being typed and Save are both in view`, async ({ phone, family }) => {
    const device = await (await phone({ viewport: { width, height } })).open("Tess");
    await device.startLog();
    await device.pick("Strength training");
    await device.pick("30 minutes");
    const words = device.sheet.getByLabel("What did you do?");
    await words.click();
    // As on Android, where the page is told to make room for the keyboard. An iPhone lays it over the page instead.
    await device.page.setViewportSize({ width, height: height - keyboard });
    const clear = async (after: string): Promise<void> => {
      const box = await words.boundingBox();
      const foot = await device.sheet.locator(".sheet-foot").boundingBox();
      expect((box?.y ?? 0) + (box?.height ?? 0), after).toBeLessThanOrEqual(foot?.y ?? 0);
    };
    // Dictated or pasted, all at once.
    await words.fill("3 × 10 press-ups\n3 × 10 lunges\n3 × 15 sit-ups");
    await clear("dictated");
    // And typed, a key at a time.
    await words.fill("");
    for (const line of ["3 × 10 press-ups", "3 × 10 lunges", "3 × 15 sit-ups"]) {
      if ((await words.inputValue()) !== "") await device.page.keyboard.press("Enter");
      await device.page.keyboard.type(line);
      await clear(line);
    }
    const save = device.sheet.getByRole("button", { name: "Save activity" });
    await expect(save).toBeInViewport({ ratio: 1 });
    await save.click();
    await expect(device.toast).toContainText("Saved");
    expect((await family.snapshot()).activities[0]?.note).toBe("3 × 10 press-ups\n3 × 10 lunges\n3 × 15 sit-ups");
  });
}

test("a new version waits until the app is put away, and keeps the person, the half-filled form and anything unsent", async ({ phone, family }) => {
  const device = await (await phone()).open("Tess");
  const { page } = device;
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const look = (state: "visible" | "hidden"): Promise<void> =>
    page.evaluate((s) => {
      Object.defineProperty(document, "visibilityState", { value: s, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  const released = page.locator('meta[name="release"]');

  await family.network("down");
  await device.log("Running", 45);
  await device.sheet.getByRole("button", { name: "OK" }).click();
  await device.startLog();
  await device.pick("Swimming");
  await device.sheet.getByLabel("What did you do?").fill("20 lengths");

  await family.release();
  await look("visible");
  await expect.poll(() => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(true);
  await expect(released).toHaveCount(0); // nobody is interrupted part-way
  await expect(device.sheet.getByLabel("What did you do?")).toHaveValue("20 lengths");

  await Promise.all([page.waitForEvent("load"), look("hidden")]);
  await expect(released).toHaveAttribute("content", "2");
  await expect(device.strip).toContainText("1 activity is not saved yet");
  await expect(page.getByRole("button", { name: /Switch profile.*Tess|Tess.*Switch profile/ })).toBeVisible();
  // The form comes back by itself, as it was left.
  await expect(device.sheet.getByLabel("What did you do?")).toHaveValue("20 lengths");
  await expect(device.sheet.getByRole("radio", { name: "Swimming" })).toBeChecked();
  await device.page.goBack();

  await family.network("ok");
  await expect(device.strip).toHaveCount(0, { timeout: 20_000 });
  expect((await family.snapshot()).activities).toMatchObject([{ type: "running", minutes: 45, recordedBy: family.id("Tess") }]);
});

test("every screen passes the accessibility checks, contrast included", async ({ phone, family }) => {
  await busy(family);
  const device = await (await phone({ reducedMotion: "reduce" })).open("Tess");
  await everyScreen(device, async (name) => {
    await device.page.waitForTimeout(150);
    const { violations } = await new AxeBuilder({ page: device.page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`), name).toEqual([]);
  });
});

test("the front door passes the accessibility checks", async ({ phone }) => {
  const { page } = await phone({ reducedMotion: "reduce" });
  for (const address of ["/", `/#join=${CODE}`]) {
    await page.goto(address);
    await page.locator(".door-card, .faces").waitFor();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect.soft(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(" ")}`), address).toEqual([]);
    await page.goto("about:blank");
  }
});

test("works from a keyboard: an activity can be logged without touching the screen", async ({ phone, family }) => {
  const device = await (await phone({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false })).open("Tess");
  const { page } = device;
  await device.nav.getByRole("button", { name: "Log activity" }).focus();
  await page.keyboard.press("Enter");
  await device.sheet.getByRole("radio", { name: "Walking" }).focus();
  await page.keyboard.press("Space");
  await device.sheet.getByRole("radio", { name: "15 minutes" }).focus();
  await page.keyboard.press("ArrowRight");
  await device.sheet.getByRole("button", { name: "Save activity" }).focus();
  await page.keyboard.press("Enter");
  await expect(device.toast).toContainText("Saved");
  expect((await family.snapshot()).activities[0]).toMatchObject({ type: "walking", minutes: 30 });
});

for (const [width, height, what] of [
  [375, 667, "a small iPhone"],
  [375, 548, "a small iPhone with the browser's bars showing"],
] as const) {
  test(`on ${what}, Home shows the day, who is active and the Log button before any scrolling`, async ({ phone, family }) => {
    await family.had(["Ben"], "2027-01-05", { type: "running" });
    const device = await (await phone({ viewport: { width, height } })).open("Tess");
    const page = device.page;
    const nav = (await device.nav.boundingBox())?.y ?? 0;
    const parts = [page.getByRole("heading", { name: /^Day 4/ }), page.locator(".ridge"), page.getByRole("heading", { name: "1 of 6 active today" }), page.locator(".hero .today"), page.locator(".hero-act")];
    let last = 0;
    for (const part of parts) {
      const box = await part.boundingBox();
      expect(box, await part.evaluate((e) => e.className || e.tagName)).not.toBeNull();
      if (!box) continue;
      // In the order it matters, and all of it above the navigation bar.
      expect(box.y).toBeGreaterThanOrEqual(last);
      expect(box.y + box.height).toBeLessThanOrEqual(nav);
      last = box.y;
    }
    // Names under the faces, so nobody has to know the animals.
    await expect(page.locator(".hero .today li")).toHaveText([...PEOPLE].map((name) => new RegExp(`^${name}(Active today)?$`)));
    await expect(page.locator(".hero .today li[data-done]")).toHaveText("BenActive today");
  });
}
