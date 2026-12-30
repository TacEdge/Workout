import { AxeBuilder } from "@axe-core/playwright";
import { CODE, PEOPLE, expect, test, type Backend, type Phone } from "./family";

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
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);
  expect((await page.request.get((await page.locator('link[rel="apple-touch-icon"]').getAttribute("href")) ?? "")).ok()).toBe(true);

  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => caches.keys().then((k) => k.length))).toBeGreaterThan(0);
  await page.context().setOffline(true);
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
  await device.sheet.getByRole("button", { name: "Set a goal" }).click();
  await look("Goal");
};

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
      const problems = await device.page.evaluate(() => {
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
        return found;
      });
      expect.soft(problems, name).toEqual([]);
    });
  });
}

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
