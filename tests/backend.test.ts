import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { MAX_PICTURE_BYTES } from "../shared/picture";
import { familyStats } from "../shared/stats";
import { CHALLENGE, CODE, PEOPLE, freshKey, freshToken, jpeg, modules, nz, phone, setUp } from "./helpers";

const code = (value: string) => expect.objectContaining({ data: expect.objectContaining({ code: value }) });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(nz("2027-01-05T09:00:00"));
});
afterEach(() => vi.useRealTimers());

describe("private access", () => {
  it("answers nothing without a device key", async () => {
    const t = await setUp();
    expect(await t.query(api.family.snapshot, { token: freshToken() })).toBeNull();
    expect(await t.query(api.family.snapshot, { token: "" })).toBeNull();
  });

  it("refuses a wrong, short or empty code and leaves the phone outside", async () => {
    const t = await setUp();
    for (const wrong of ["", "7K4M", "7K4M-Q2XP-9HTS", "x".repeat(500)]) {
      const token = freshToken();
      await expect(t.mutation(api.family.join, { code: wrong, token })).rejects.toEqual(code("wrong-code"));
      expect(await t.query(api.family.snapshot, { token })).toBeNull();
    }
  });

  it("accepts the code however it is typed", async () => {
    const t = await setUp();
    for (const typed of ["7K4M-Q2XP-9HTR", "7k4mq2xp9htr", " 7k4m q2xp 9htr "]) {
      const token = freshToken();
      await t.mutation(api.family.join, { code: typed, token });
      expect((await t.query(api.family.snapshot, { token }))?.participants).toHaveLength(6);
    }
  });

  it("refuses a guessable device key", async () => {
    const t = await setUp();
    await expect(t.mutation(api.family.join, { code: CODE, token: "short" })).rejects.toEqual(code("invalid"));
  });

  it("keeps no code or device key in the database, only their hashes", async () => {
    const t = await setUp();
    const { token } = await phone(t, "Aroha");
    const stored = await t.run(async (ctx) =>
      JSON.stringify([await ctx.db.query("devices").collect(), await ctx.db.query("challenges").collect()]),
    );
    expect(stored).not.toContain(token);
    expect(stored.toUpperCase()).not.toContain("7K4MQ2XP9HTR");
    expect(stored).not.toContain(CODE);
  });

  it("refuses every write without a key, and before a profile is chosen", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const id = await a.add();
    const stranger = freshToken();
    await expect(t.mutation(api.activities.remove, { token: stranger, id })).rejects.toEqual(code("signed-out"));
    await expect(t.mutation(api.activities.highFive, { token: stranger, id, on: true })).rejects.toEqual(code("signed-out"));
    await expect(t.mutation(api.family.setGoal, { token: stranger, goal: null })).rejects.toEqual(code("signed-out"));
    await expect(
      t.mutation(api.family.chooseProfile, { token: stranger, participantId: a.id("Ben") }),
    ).rejects.toEqual(code("signed-out"));
    const undecided = await phone(t);
    await expect(undecided.add({ who: ["Ben"] })).rejects.toEqual(code("choose-profile"));
  });

  it("keeps two challenges apart", async () => {
    const t = await setUp();
    await t.mutation(internal.setup.configure, { ...CHALLENGE, slug: "other", code: "AAAA-BBBB-CCCC", participants: ["Zed", "Yan"] });
    const ours = await phone(t, "Aroha");
    const id = await ours.add();
    const token = freshToken();
    await t.mutation(api.family.join, { code: "AAAA-BBBB-CCCC", token });
    const theirs = await t.query(api.family.snapshot, { token });
    expect(theirs?.activities).toEqual([]);
    const zed = theirs?.participants[0]?.id as Id<"participants">;
    await expect(t.mutation(api.family.chooseProfile, { token, participantId: ours.id("Ben") })).rejects.toEqual(code("not-allowed"));
    await t.mutation(api.family.chooseProfile, { token, participantId: zed });
    await expect(t.mutation(api.activities.highFive, { token, id, on: true })).rejects.toEqual(code("gone"));
    await t.mutation(api.activities.remove, { token, id });
    expect((await ours.see()).activities).toHaveLength(1);
  });

  it("leaves the family on this phone only", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const b = await phone(t, "Ben");
    await a.add();
    await t.mutation(api.family.leave, { token: a.token });
    expect(await t.query(api.family.snapshot, { token: a.token })).toBeNull();
    expect((await b.see()).activities).toHaveLength(1);
  });
});

describe("what a stranger can reach", () => {
  it("is these twelve functions and no others, and every one asks for the code or a phone's own key", async () => {
    const reachable: string[] = [];
    for (const [path, load] of Object.entries(modules)) {
      if (/_generated|convex\.config/.test(path)) continue;
      for (const [name, fn] of Object.entries((await load()) as Record<string, { isPublic?: boolean; exportArgs?: () => string }>)) {
        if (!fn?.isPublic) continue;
        reachable.push(`${/([^/]+)\.ts$/.exec(path)?.[1]}.${name}`);
        expect(JSON.parse(fn.exportArgs?.() ?? "{}"), name).toMatchObject({ value: { token: { optional: false } } });
      }
    }
    expect(reachable.sort()).toEqual([
      "activities.add", "activities.edit", "activities.highFive", "activities.remove",
      "family.chooseProfile", "family.join", "family.leave", "family.setGoal", "family.snapshot",
      "pictures.chooseAnimal", "pictures.get", "pictures.save",
    ]);
  });
});

describe("profiles", () => {
  it("offers all six, in order, each with its own avatar", async () => {
    const t = await setUp();
    const people = (await (await phone(t)).see()).participants;
    expect(people.map((p) => p.name)).toEqual(PEOPLE);
    expect(new Set(people.map((p) => p.avatar)).size).toBe(6);
  });

  it("remembers the choice for the phone and lets it switch", async () => {
    const t = await setUp();
    const a = await phone(t, "Tess");
    expect((await a.see()).meId).toBe(a.id("Tess"));
    await t.mutation(api.family.chooseProfile, { token: a.token, participantId: a.id("Max") });
    const after = await a.see();
    expect(after.meId).toBe(a.id("Max"));
    expect(after.participants.filter((p) => p.joined).map((p) => p.name)).toEqual(["Tess", "Max"]);
  });
});

describe("pictures", () => {
  const photo = (more = {}) => jpeg(more).buffer;
  const pictureOf = async (p: Awaited<ReturnType<typeof phone>>, who: string) =>
    ((await p.see()).participants.find((x) => x.name === who)?.picture ?? null) as Id<"pictures"> | null;

  it("keeps a photo for whoever is using the phone, and shows it to the family only", async () => {
    const t = await setUp();
    const a = await phone(t, "Tess");
    const b = await phone(t, "Ben");
    await t.mutation(api.family.setGoal, { token: a.token, goal: { type: "days", target: 5 } });
    await a.add();
    const before = await b.see();
    await t.mutation(api.pictures.save, { token: a.token, picture: photo() });

    const id = await pictureOf(b, "Tess");
    if (!id) throw new Error("no picture");
    expect(new Uint8Array((await t.query(api.pictures.get, { token: b.token, id })) ?? new ArrayBuffer(0))).toEqual(jpeg());
    // Goal, activities, profiles and everyone else are untouched.
    expect(await b.see()).toEqual({ ...before, participants: before.participants.map((p) => (p.name === "Tess" ? { ...p, picture: id } : p)) });

    // A stranger, a phone that has left, and another family that somehow has the picture's id.
    expect(await t.query(api.pictures.get, { token: freshToken(), id })).toBeNull();
    await expect(t.mutation(api.pictures.save, { token: freshToken(), picture: photo() })).rejects.toEqual(code("signed-out"));
    await expect(t.mutation(api.pictures.chooseAnimal, { token: freshToken(), animal: "orca" })).rejects.toEqual(code("signed-out"));
    await expect(t.mutation(api.pictures.save, { token: (await phone(t)).token, picture: photo() })).rejects.toEqual(code("choose-profile"));
    await t.mutation(internal.setup.configure, { ...CHALLENGE, slug: "other", code: "AAAA-BBBB-CCCC", participants: ["Zed", "Yan"] });
    const token = freshToken();
    await t.mutation(api.family.join, { code: "AAAA-BBBB-CCCC", token });
    expect(await t.query(api.pictures.get, { token, id })).toBeNull();
    await t.mutation(api.family.leave, { token: b.token });
    expect(await t.query(api.pictures.get, { token: b.token, id })).toBeNull();
  });

  it("keeps one each, and none once an animal is chosen", async () => {
    const t = await setUp();
    const a = await phone(t, "Tess");
    await t.mutation(api.pictures.save, { token: a.token, picture: photo() });
    const first = await pictureOf(a, "Tess");
    await t.mutation(api.pictures.save, { token: a.token, picture: photo() });
    const second = await pictureOf(a, "Tess");
    expect(second).not.toBe(first);
    expect(await t.run(async (ctx) => (await ctx.db.query("pictures").collect()).map((p) => p._id))).toEqual([second]);
    // A release leaves pictures and chosen animals alone.
    await t.mutation(internal.setup.configure, CHALLENGE);
    expect(await pictureOf(a, "Tess")).toBe(second);
    await t.mutation(api.pictures.chooseAnimal, { token: a.token, animal: "orca" });
    await t.mutation(internal.setup.configure, CHALLENGE);
    expect((await a.see()).participants.find((p) => p.name === "Tess")).toMatchObject({ avatar: "orca", picture: null });
    expect(await t.run(async (ctx) => ctx.db.query("pictures").collect())).toEqual([]);
  });

  it("turns away what is not a small square photo, and the one before stays", async () => {
    const t = await setUp();
    const a = await phone(t, "Tess");
    await t.mutation(api.pictures.save, { token: a.token, picture: photo() });
    const kept = await pictureOf(a, "Tess");
    const text = new TextEncoder().encode("<svg onload=alert(1)>");
    for (const picture of [new ArrayBuffer(0), text.buffer, photo({ width: 4000 }), photo({ scan: MAX_PICTURE_BYTES }), jpeg().slice(0, -2).buffer]) {
      await expect(t.mutation(api.pictures.save, { token: a.token, picture })).rejects.toEqual(code("invalid"));
    }
    expect(await pictureOf(a, "Tess")).toBe(kept);
  });

  it("keeps nothing the camera wrote, whatever a phone sends", async () => {
    const t = await setUp();
    const a = await phone(t, "Tess");
    await t.mutation(api.pictures.save, { token: a.token, picture: photo({ extras: true }) });
    const id = await pictureOf(a, "Tess");
    if (!id) throw new Error("no picture");
    expect(new Uint8Array((await t.query(api.pictures.get, { token: a.token, id })) ?? new ArrayBuffer(0))).toEqual(jpeg());
  });
});

describe("recording", () => {
  it("records several workouts for one person on one day", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    await a.add({ type: "walking" });
    await a.add({ type: "swimming" });
    const s = await a.see();
    const stats = familyStats(s.participants, s.activities);
    expect(stats.people.get(a.id("Aroha"))).toMatchObject({ workouts: 2, activeDays: 1, minutes: 60 });
  });

  it("saves the same entry once, however many times it is sent", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const key = freshKey();
    const first = await a.add({}, key);
    expect(await a.add({}, key)).toBe(first);
    expect(await a.add({ minutes: 90 }, key)).toBe(first);
    expect((await a.see()).activities).toMatchObject([{ minutes: 30, clientKey: key }]);
  });

  it("does not bring back a deleted workout when a late retry arrives", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const key = freshKey();
    const id = await a.add({}, key);
    await t.mutation(api.activities.remove, { token: a.token, id });
    await a.add({}, key);
    expect((await a.see()).activities).toEqual([]);
  });

  it("records a family workout once, and counts it for everyone in it", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const b = await phone(t, "Ben");
    await a.add({ who: ["Aroha", "Ben", "Tess", "Max"], minutes: 45 });
    const s = await b.see();
    expect(s.activities).toHaveLength(1);
    const stats = familyStats(s.participants, s.activities);
    expect(stats).toMatchObject({ sessions: 1, familySessions: 1, workouts: 4, minutes: 180 });
    for (const who of ["Aroha", "Ben", "Tess", "Max"]) {
      expect(stats.people.get(a.id(who))).toMatchObject({ workouts: 1, minutes: 45, activeDays: 1 });
    }
    expect(stats.people.get(a.id("Poppy"))?.workouts).toBe(0);
  });

  it("keeps the figures true when a family workout is corrected or deleted", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const b = await phone(t, "Ben");
    const id = await a.add({ who: ["Aroha", "Ben", "Tess"], minutes: 45 });
    await t.mutation(api.activities.edit, {
      token: b.token,
      id,
      date: "2027-01-03",
      type: "hiking",
      minutes: 60,
      mode: "family",
      participantIds: [a.id("Ben"), a.id("Max")],
      effort: "hard",
      note: "  Up the hill  \n\n\n\n4 km, 320 m climb ",
    });
    let s = await a.see();
    expect(s.activities).toMatchObject([{ id, date: "2027-01-03", type: "hiking", minutes: 60, note: "Up the hill\n\n4 km, 320 m climb", effort: "hard" }]);
    let stats = familyStats(s.participants, s.activities);
    expect(stats).toMatchObject({ sessions: 1, workouts: 2, minutes: 120 });
    expect(stats.people.get(a.id("Aroha"))?.workouts).toBe(0);
    // Whoever recorded it may still correct it, even when no longer in it.
    await t.mutation(api.activities.remove, { token: a.token, id });
    s = await b.see();
    stats = familyStats(s.participants, s.activities);
    expect(stats).toMatchObject({ sessions: 0, workouts: 0, minutes: 0, familySessions: 0 });
  });

  it("only lets the people concerned correct or delete it", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const c = await phone(t, "Poppy");
    const id = await a.add({ who: ["Aroha", "Ben"] });
    const change = { date: "2027-01-02", type: "running" as const, minutes: 10, mode: "individual" as const, participantIds: [a.id("Ben")], effort: null, note: null };
    await expect(t.mutation(api.activities.edit, { token: c.token, id, ...change })).rejects.toEqual(code("not-allowed"));
    await expect(t.mutation(api.activities.remove, { token: c.token, id })).rejects.toEqual(code("not-allowed"));
    expect((await a.see()).activities).toMatchObject([{ type: "walking", minutes: 30 }]);
  });

  it("deleting twice is harmless, and editing a deleted workout says so", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const id = await a.add();
    await t.mutation(api.activities.remove, { token: a.token, id });
    await t.mutation(api.activities.remove, { token: a.token, id });
    await expect(
      t.mutation(api.activities.edit, { token: a.token, id, date: "2027-01-02", type: "running", minutes: 10, mode: "individual", participantIds: [a.id("Aroha")], effort: null, note: null }),
    ).rejects.toEqual(code("gone"));
  });

  it("refuses what the form would refuse", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const bad = [
      { date: "2027-01-01" },
      { date: "2027-01-15" },
      { date: "2027-01-06" }, // tomorrow
      { date: "2027-1-2" },
      { minutes: 0 },
      { minutes: 721 },
      { minutes: 12.5 },
      { minutes: Number.NaN },
      { note: "x".repeat(281) },
      { mode: "family" as const },
      { mode: "individual" as const, who: ["Aroha", "Ben"] },
      { who: ["Aroha", "Aroha"] },
      { who: [] },
    ];
    for (const input of bad) await expect(a.add(input), JSON.stringify(input)).rejects.toEqual(code("invalid"));
    expect((await a.see()).activities).toEqual([]);
  });
});

describe("the challenge's own days", () => {
  it("opens at midnight in New Zealand, not in UTC", async () => {
    vi.setSystemTime(nz("2027-01-01T23:59:59")); // the test backend's clock never runs backwards
    const t = await setUp();
    const a = await phone(t, "Aroha");
    await expect(a.add({ date: "2027-01-02" })).rejects.toEqual(code("invalid"));
    vi.setSystemTime(nz("2027-01-02T00:00:00")); // 11:00 on 1 January in UTC
    await a.add({ date: "2027-01-02" });
    await expect(a.add({ date: "2027-01-03" })).rejects.toEqual(code("invalid"));
  });

  it("takes late entries and corrections after the finish, for days in the challenge", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    vi.setSystemTime(nz("2027-01-20T10:00:00"));
    await a.add({ date: "2027-01-14" });
    await expect(a.add({ date: "2027-01-15" })).rejects.toEqual(code("invalid"));
    expect((await a.see()).activities).toHaveLength(1);
  });
});

describe("high fives", () => {
  it("is one each, can be taken back, and is never for yourself", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const b = await phone(t, "Ben");
    const id = await a.add();
    await t.mutation(api.activities.highFive, { token: b.token, id, on: true });
    await t.mutation(api.activities.highFive, { token: b.token, id, on: true });
    expect((await a.see()).activities[0]?.highFives).toEqual([a.id("Ben")]);
    await expect(t.mutation(api.activities.highFive, { token: a.token, id, on: true })).rejects.toEqual(code("not-allowed"));
    await t.mutation(api.activities.highFive, { token: b.token, id, on: false });
    expect((await a.see()).activities[0]?.highFives).toEqual([]);
  });

  it("goes when that person is added to the workout", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    const b = await phone(t, "Ben");
    const id = await a.add();
    await t.mutation(api.activities.highFive, { token: b.token, id, on: true });
    await t.mutation(api.activities.edit, { token: a.token, id, date: "2027-01-02", type: "walking", minutes: 30, mode: "family", participantIds: [a.id("Aroha"), a.id("Ben")], effort: null, note: null });
    expect((await a.see()).activities[0]?.highFives).toEqual([]);
  });
});

describe("goals", () => {
  it("belongs to the profile in use, within sensible limits, and can be cleared", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    await t.mutation(api.family.setGoal, { token: a.token, goal: { type: "days", target: 7 } });
    let people = (await a.see()).participants;
    expect(people.find((p) => p.name === "Aroha")?.goal).toMatchObject({ type: "days", target: 7 });
    expect(people.filter((p) => p.goal)).toHaveLength(1);
    for (const goal of [{ type: "days" as const, target: 14 }, { type: "workouts" as const, target: 0 }, { type: "minutes" as const, target: 90.5 }]) {
      await expect(t.mutation(api.family.setGoal, { token: a.token, goal })).rejects.toEqual(code("invalid"));
    }
    await t.mutation(api.family.setGoal, { token: a.token, goal: null });
    people = (await a.see()).participants;
    expect(people.every((p) => p.goal === null)).toBe(true);
  });
});

describe("set-up", () => {
  it("starts clean, and running it again never touches the records", async () => {
    const t = await setUp();
    expect(await t.query(internal.setup.status, { slug: CHALLENGE.slug })).toEqual({
      startDate: "2027-01-02",
      endDate: "2027-01-14",
      timeZone: "Pacific/Auckland",
      participants: 6,
      devices: 0,
      goals: 0,
      activities: 0,
      deleted: 0,
    });
    const a = await phone(t, "Aroha");
    await a.add();
    const again = await t.mutation(internal.setup.configure, { ...CHALLENGE, participants: ["Aroha Mae", ...PEOPLE.slice(1)] });
    expect(again).toEqual({ created: false, participants: 6, activities: 1 });
    const s = await a.see();
    expect(s.participants[0]?.name).toBe("Aroha Mae");
    expect(s.activities[0]?.participantIds).toEqual([s.participants[0]?.id]);
  });

  it("refuses to move records to someone else, or leave them outside the dates, and then changes nothing", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    await a.add();
    const before = await a.see();
    const [first = "", second = "", ...rest] = PEOPLE;
    const wrong = [
      { participants: [second, first, ...rest] },
      { participants: [second, "Someone New", ...rest] },
      { startDate: "2027-01-03" },
      { startDate: "2027-02-02", endDate: "2027-02-14", name: "Another" },
    ];
    for (const w of wrong) await expect(t.mutation(internal.setup.configure, { ...CHALLENGE, ...w }), JSON.stringify(w)).rejects.toThrow();
    expect(await a.see()).toEqual(before);
  });

  it("run again exactly as it was, in the middle of a challenge, changes nothing at all", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    await a.add({ who: ["Aroha", "Tess"], note: "3 × 10 press-ups\n3 × 10 lunges" });
    await t.mutation(api.family.setGoal, { token: a.token, goal: { type: "days", target: 5 } });
    const gone = await a.add();
    await t.mutation(api.activities.remove, { token: a.token, id: gone });
    const before = await a.see();
    for (let i = 0; i < 3; i += 1) await t.mutation(internal.setup.configure, CHALLENGE);
    expect(await a.see()).toEqual(before);
    expect(await t.query(internal.setup.status, { slug: CHALLENGE.slug })).toMatchObject({ participants: 6, devices: 1, goals: 1, activities: 1, deleted: 1 });
  });

  it("a new code stops new phones on the old link; signing everyone out stops the rest", async () => {
    const t = await setUp();
    const a = await phone(t, "Aroha");
    await t.mutation(internal.setup.configure, { ...CHALLENGE, code: "NEWC-0DE0-2027" });
    await expect(t.mutation(api.family.join, { code: CODE, token: freshToken() })).rejects.toEqual(code("wrong-code"));
    expect(await t.query(api.family.snapshot, { token: a.token })).not.toBeNull();
    expect(await t.mutation(internal.setup.signOutEveryone, { slug: CHALLENGE.slug })).toEqual({ devices: 1 });
    expect(await t.query(api.family.snapshot, { token: a.token })).toBeNull();
  });

  it("refuses a mistaken configuration", async () => {
    const t = await setUp();
    const wrong = [
      { code: "SHORT" },
      { startDate: "2027-02-30" },
      { endDate: "2027-01-01" },
      { timeZone: "Pacific/Nowhere" },
      { participants: ["Aroha"] },
      { participants: ["Aroha", "aroha"] },
      { participants: PEOPLE.slice(0, 5) },
      { slug: "second" }, // the same code as the first
    ];
    for (const w of wrong) await expect(t.mutation(internal.setup.configure, { ...CHALLENGE, ...w }), JSON.stringify(w)).rejects.toThrow();
  });
});
