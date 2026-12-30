import { spawn } from "node:child_process";
import { join } from "node:path";
import { test as base, expect, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import type { ActivityInput, Snapshot } from "../shared/model";

/** The invented family of dev/example.ts. The real family's names are never in this repository. */
export const PEOPLE = ["Aroha", "Ben", "Nana Jo", "Tess", "Max", "Poppy"] as const;
export type Name = (typeof PEOPLE)[number] | (string & {});
/** ENGINE=webkit runs everything on Safari's engine, with one worker. See .github/workflows/safari.yml. */
export const SAFARI = process.env.ENGINE === "webkit";
export const CODE = "7K4MQ2XP9HTR";

type Kind = "query" | "mutation";
interface Settings {
  now: string;
  config?: Record<string, unknown>;
}

/** The backend, seen from outside any phone: the clock, the network, and what is really stored. */
export class Backend {
  private token = "";
  private people = new Map<string, string>();
  private made = 0;
  now = "";

  constructor(readonly url: string) {}

  private async post(action: string, body: unknown): Promise<unknown> {
    const response = await fetch(`${this.url}/__test/${action}`, { method: "POST", body: JSON.stringify(body) });
    const result = (await response.json()) as unknown;
    if (!response.ok) throw new Error(JSON.stringify(result));
    return result;
  }

  run = (kind: Kind, path: string, args: unknown): Promise<unknown> => this.post("run", { kind, path, args });
  network = (mode: "ok" | "down" | "lose-replies"): Promise<unknown> => this.post("network", { mode });
  /** A later version of the app is released. */
  release = (): Promise<unknown> => this.post("release", {});
  clock = async (now: string): Promise<void> => {
    this.now = now;
    await this.post("clock", { now });
  };

  async reset({ now, config }: Settings): Promise<void> {
    this.now = now;
    await this.post("reset", { now, config });
    this.token = "observer".padEnd(43, "0");
    await this.run("mutation", "family:join", { code: CODE, token: this.token });
    this.people = new Map((await this.snapshot()).participants.map((p) => [p.name, p.id]));
    await this.run("mutation", "family:chooseProfile", { token: this.token, participantId: this.id([...this.people.keys()][0] ?? "") });
  }

  snapshot = async (): Promise<Snapshot> => (await this.run("query", "family:snapshot", { token: this.token })) as Snapshot;

  id(name: string): string {
    const id = this.people.get(name);
    if (!id) throw new Error(`Nobody is called ${name}`);
    return id;
  }

  /** An activity recorded earlier, on some other phone. */
  async had(who: Name[], date: string, more: Partial<ActivityInput> = {}): Promise<void> {
    await this.run("mutation", "activities:add", {
      token: this.token,
      clientKey: `had-${(this.made += 1)}`.padEnd(20, "-"),
      recordedBy: this.id(who[0] ?? ""),
      date,
      type: "walking",
      minutes: 30,
      mode: who.length > 1 ? "family" : "individual",
      effort: null,
      note: null,
      ...more,
      participantIds: who.map((w) => this.id(w)),
    });
  }
}

/** One person's phone. */
export class Phone {
  constructor(readonly page: Page) {}

  /** Opens the family link and chooses who is using the phone. */
  async open(name?: Name): Promise<this> {
    await this.page.goto(`/#join=${CODE}`);
    await expect(this.page.getByRole("heading", { name: "Who are you?" })).toBeVisible();
    if (name) {
      await this.page.getByRole("button", { name, exact: true }).click();
      await expect(this.nav).toBeVisible();
    }
    return this;
  }

  get nav(): Locator {
    return this.page.getByRole("navigation", { name: "Main" });
  }
  get sheet(): Locator {
    return this.page.locator("dialog.sheet[open]");
  }
  get toast(): Locator {
    return this.page.locator(".toast");
  }
  get celebration(): Locator {
    return this.page.locator("dialog.celebration[open]");
  }
  /** The band that says something is not saved, or the connection is gone. */
  get strip(): Locator {
    return this.page.locator(".strip");
  }

  go = (tab: "Home" | "Activity" | "Progress" | "Family"): Promise<void> => this.nav.getByRole("button", { name: tab, exact: true }).click();
  startLog = (): Promise<void> => this.nav.getByRole("button", { name: "Log activity" }).click();
  /** Radios and boxes are laid over their tiles, so the tile is what a finger lands on. */
  pick = (name: string | RegExp): Promise<void> => this.sheet.getByRole("radio", { name, exact: true }).click();
  who = (name: Name): Promise<void> => this.sheet.getByRole("checkbox", { name, exact: true }).click();
  /** The button says who it saves for: "Save activity", "Save for Poppy", "Save for 4 people", "Save for everyone". */
  save = (name: string | RegExp = /^Save (activity|for )/): Promise<void> => this.sheet.getByRole("button", { name }).click();

  async log(type: string, minutes: number, { family = [] as Name[] } = {}): Promise<void> {
    await this.startLog();
    if (family.length > 0) {
      await this.pick("Together");
      for (const name of family) await this.who(name);
    }
    await this.pick(type);
    await this.pick(`${minutes} minutes`);
    await this.save();
  }

  async cheered(): Promise<void> {
    await this.celebration.getByRole("button", { name: "Nice" }).click();
    await expect(this.celebration).toHaveCount(0);
  }

  /** The number above a label: "Activities", "Active days" and so on. */
  figure = (label: string): Locator => this.page.locator(".figures > div").filter({ has: this.page.getByText(label, { exact: true }) }).locator("dd");
  sessions = (): Locator => this.page.locator("main .session");
}

interface Fixtures {
  family: Backend;
  /** A new phone. Options are for the odd one: another time zone, an iPhone, a small screen. */
  phone: (options?: BrowserContextOptions) => Promise<Phone>;
  /** When the test takes place, and any change to the example family. */
  settings: Settings;
}

export const test = base.extend<Fixtures, { server: string }>({
  settings: [{ now: "2027-01-05T09:00:00+13:00" }, { option: true }],

  server: [
    async ({}, use, info) => {
      const port = 3300 + info.parallelIndex;
      const child = spawn(process.execPath, ["--import", "tsx", join(import.meta.dirname, "../dev/local-convex.ts")], {
        env: { ...process.env, PORT: String(port), DIST: "dist-e2e" },
        stdio: ["ignore", "pipe", "inherit"],
      });
      await new Promise<void>((resolve, reject) => {
        child.stdout.once("data", () => resolve());
        child.once("exit", (code) => reject(new Error(`The local backend stopped (${code})`)));
      });
      await use(`http://127.0.0.1:${port}`);
      child.removeAllListeners("exit");
      child.kill();
    },
    { scope: "worker" },
  ],

  browser: [
    async ({ playwright, server }, use) => {
      const browser = SAFARI
        ? await playwright.webkit.launch()
        : await playwright.chromium.launch({ args: [`--host-resolver-rules=MAP backend.localhost:80 ${new URL(server).host}`] });
      await use(browser);
      await browser.close();
    },
    { scope: "worker" },
  ],

  baseURL: async ({ server }, use) => use(server),

  family: async ({ server, settings }, use) => {
    const backend = new Backend(server);
    await backend.reset(settings);
    await use(backend);
    await backend.network("ok");
  },

  phone: async ({ browser, family, contextOptions, baseURL, viewport, locale, timezoneId }, use) => {
    const problems: string[] = [];
    const contexts: { close: () => Promise<void> }[] = [];
    await use(async (options = {}) => {
      const context = await browser.newContext({ ...contextOptions, baseURL, viewport, locale, timezoneId, hasTouch: true, isMobile: true, acceptDownloads: true, ...options });
      contexts.push(context);
      const page = await context.newPage();
      page.setDefaultTimeout(6_000);
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        // Dropped connections and refusals are part of some tests; the app shows them in its own words.
        // Safari says that it skips the setting that keeps Save above the keyboard on Android.
        if (message.type() === "error" && !/WebSocket|ERR_|Failed to load resource|Uncaught ConvexError|"interactive-widget" not recognized/.test(message.text())) problems.push(message.text());
      });
      await page.clock.install({ time: new Date(family.now) });
      return new Phone(page);
    });
    for (const context of contexts) await context.close();
    expect(problems, "errors in the browser console").toEqual([]);
  },
});

export { expect };
