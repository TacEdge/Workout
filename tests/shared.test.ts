import { describe, expect, it } from "vitest";
import { earnedAchievements, type AchievementKey } from "../shared/achievements";
import { activityCsv } from "../shared/csv";
import { dayIn, dayRange, daysBetween, isDay, longDay, rangeLabel, relativeDay, startOfDay } from "../shared/dates";
import { ACTIVITY_TYPES, MAX_NOTE, NOTE_EXAMPLE, QUICK_MINUTES, inputProblem, mayCorrect, tidyCode, tidyNote, type Activity, type Challenge, type Participant } from "../shared/model";
import { drag, firstCrop, within } from "../src/lib/picture";
import { activities, activityLabel, sharedLabel } from "../shared/words";
import { challengeProgress, duration, familyStats, likelyDuplicate, nameList, newestFirst } from "../shared/stats";
import { nz } from "./helpers";

const NZ = "Pacific/Auckland";
const challenge: Challenge = { id: "c", name: "Family Fitness Challenge", startDate: "2027-01-02", endDate: "2027-01-14", timeZone: NZ };
const people: Participant[] = ["a", "b", "c", "d", "e", "f"].map((id) => ({ id, name: id.toUpperCase(), avatar: "kiwi", picture: null, goal: null, joined: true }));

let clock = nz("2027-01-02T08:00:00");
const act = (date: string, who: string[], more: Partial<Activity> = {}): Activity => ({
  id: `x${(clock += 1000)}`,
  date,
  type: "walking",
  minutes: 30,
  mode: who.length > 1 ? "family" : "individual",
  participantIds: who,
  effort: null,
  note: null,
  recordedBy: who[0] ?? "a",
  createdAt: clock,
  clientKey: `k${clock}`,
  highFives: [],
  ...more,
});
const day = (n: number) => `2027-01-${String(n).padStart(2, "0")}`;

describe("days", () => {
  it("is thirteen days, Saturday to Thursday", () => {
    const days = dayRange("2027-01-02", "2027-01-14");
    expect(days).toHaveLength(13);
    expect(longDay(days[0] ?? "")).toBe("Saturday 2 January");
    expect(longDay(days[12] ?? "")).toBe("Thursday 14 January");
    expect(rangeLabel("2027-01-02", "2027-01-14")).toBe("2–14 January 2027");
    expect(rangeLabel("2026-12-28", "2027-01-03")).toBe("28 December 2026 – 3 January 2027");
  });

  it("knows which day it is in New Zealand", () => {
    expect(dayIn(NZ, Date.parse("2027-01-01T10:59:59Z"))).toBe("2027-01-01");
    expect(dayIn(NZ, Date.parse("2027-01-01T11:00:00Z"))).toBe("2027-01-02");
    expect(startOfDay("2027-01-02", NZ)).toBe(Date.parse("2027-01-01T11:00:00Z"));
    expect(startOfDay("2027-07-01", NZ)).toBe(Date.parse("2027-06-30T12:00:00Z")); // winter
    expect(startOfDay("2027-04-04", NZ)).toBe(Date.parse("2027-04-03T11:00:00Z")); // the day the clocks change
  });

  it("rejects days that do not exist", () => {
    expect(isDay("2027-02-29")).toBe(false);
    expect(isDay("2027-1-2")).toBe(false);
    expect(isDay("2028-02-29")).toBe(true);
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(relativeDay("2027-01-04", "2027-01-05")).toBe("Yesterday");
  });

  it("moves from countdown to challenge to complete", () => {
    expect(challengeProgress(challenge, "2026-12-30")).toMatchObject({ phase: "before", daysToStart: 3, dayNumber: 0 });
    expect(challengeProgress(challenge, "2027-01-02")).toMatchObject({ phase: "active", dayNumber: 1, daysLeft: 12 });
    expect(challengeProgress(challenge, "2027-01-14")).toMatchObject({ phase: "active", dayNumber: 13, daysLeft: 0 });
    expect(challengeProgress(challenge, "2027-01-15")).toMatchObject({ phase: "complete", dayNumber: 13, daysLeft: 0 });
  });
});

describe("figures", () => {
  it("tells sessions, workouts and minutes apart", () => {
    const s = familyStats(people, [act(day(2), ["a", "b", "c", "d"], { minutes: 45 }), act(day(2), ["a"], { type: "running" }), act(day(3), ["a"])]);
    expect(s).toMatchObject({ sessions: 3, familySessions: 1, workouts: 6, minutes: 45 * 4 + 60 });
    expect(s.people.get("a")).toMatchObject({ workouts: 3, activeDays: 2, minutes: 105, types: ["walking", "running"] });
    expect(s.activeByDay.get(day(2))?.size).toBe(4);
    expect(s.workoutsByDay.get(day(2))).toBe(5);
    expect(s.typesByWorkouts[0]).toEqual({ type: "walking", workouts: 5, minutes: 210 });
    const sum = [...s.people.values()].reduce((n, p) => n + p.minutes, 0);
    expect(sum).toBe(s.minutes);
  });

  it("writes times and names plainly", () => {
    expect([5, 60, 135, 600].map(duration)).toEqual(["5 min", "1 h", "2 h 15", "10 h"]);
    expect(nameList(["A"], 6)).toBe("A");
    expect(nameList(["A", "B", "C"], 6)).toBe("A, B and C");
    expect(nameList(["A", "B", "C", "D", "E", "F"], 6)).toBe("The whole family");
  });

  it("orders the feed by day, then by when it was recorded", () => {
    const first = act(day(4), ["a"]);
    const late = act(day(2), ["a"]);
    const second = act(day(4), ["b"]);
    expect(newestFirst([first, late, second]).map((a) => a.id)).toEqual([second.id, first.id, late.id]);
  });

  it("notices the same outing recorded twice", () => {
    const walk = act(day(2), ["a", "b"], { minutes: 45 });
    const same = { date: day(2), type: "walking" as const, minutes: 45, participantIds: ["b"] };
    expect(likelyDuplicate(same, [walk])).toBe(walk);
    expect(likelyDuplicate(same, [walk], walk.id)).toBeNull();
    expect(likelyDuplicate({ ...same, participantIds: ["c"] }, [walk])).toBeNull();
    expect(likelyDuplicate({ ...same, minutes: 30 }, [walk])).toBeNull();
  });
});

describe("achievements", () => {
  const keys = (acts: Activity[], who: string | null, ps = people, today = "2027-01-10"): AchievementKey[] =>
    earnedAchievements(challenge, ps, acts, nz(`${today}T12:00:00`), today)
      .filter((e) => e.participantId === who)
      .map((e) => e.key)
      .sort();

  it("gives First Move on the first record and nothing before it", () => {
    expect(keys([], "a")).toEqual([]);
    expect(keys([act(day(2), ["a"])], "a")).toEqual(["first-move"]);
    expect(keys([act(day(2), ["a"])], "b")).toEqual([]);
  });

  it("gives On a Roll for three days in a row, in whatever order they were recorded", () => {
    expect(keys([act(day(2), ["a"]), act(day(3), ["a"]), act(day(5), ["a"])], "a")).not.toContain("on-a-roll");
    expect(keys([act(day(4), ["a"]), act(day(2), ["a"]), act(day(3), ["a"])], "a")).toContain("on-a-roll");
    expect(keys([act(day(2), ["a"]), act(day(2), ["a"]), act(day(2), ["a"])], "a")).not.toContain("on-a-roll");
  });

  it("gives Mix It Up for three types and Halfway Hero for seven days", () => {
    const mixed = [act(day(2), ["a"]), act(day(2), ["a"], { type: "running" }), act(day(2), ["a"], { type: "swimming" })];
    expect(keys(mixed, "a")).toContain("mix-it-up");
    expect(keys(mixed.slice(1), "a")).not.toContain("mix-it-up");
    const days = [2, 4, 6, 8, 10, 12, 14].map((n) => act(day(n), ["a"]));
    expect(keys(days, "a")).toEqual(["first-move", "halfway-hero"]);
    expect(keys(days.slice(1), "a")).toEqual(["first-move"]);
  });

  it("gives Goal Crusher against the person's own goal, and only theirs", () => {
    const setAt = nz("2027-01-01T09:00:00");
    const withGoal = people.map((p) => (p.id === "a" ? { ...p, goal: { type: "minutes" as const, target: 60, setAt } } : p));
    expect(keys([act(day(2), ["a", "b"])], "a", withGoal)).not.toContain("goal-crusher");
    const both = [act(day(2), ["a", "b"]), act(day(3), ["a", "b"])];
    expect(keys(both, "a", withGoal)).toContain("goal-crusher");
    expect(keys(both, "b", withGoal)).not.toContain("goal-crusher");
  });

  it("dates a goal met by earlier workouts from when it was set", () => {
    const setAt = nz("2027-01-09T09:00:00");
    const late = people.map((p) => (p.id === "a" ? { ...p, goal: { type: "days" as const, target: 1, setAt } } : p));
    const all = earnedAchievements(challenge, late, [act(day(2), ["a"])], nz("2027-01-10T12:00:00"), "2027-01-10");
    expect(all.find((e) => e.key === "goal-crusher")?.at).toBe(setAt);
  });

  it("gives the family's own", () => {
    expect(keys([act(day(2), ["a", "b"])], null)).toEqual(["family-time"]);
    expect(keys([act(day(2), ["a", "b", "c", "d", "e"]), act(day(3), ["f"])], null)).not.toContain("all-in");
    expect(keys([act(day(2), ["a", "b", "c", "d", "e"]), act(day(2), ["f"])], null)).toContain("all-in");
    const all = (n: number) => Array.from({ length: n }, (_, i) => act(day(2 + (i % 9)), ["a"]));
    expect(keys(all(24), null)).not.toContain("stronger-together");
    expect(keys(all(25), null)).toEqual(["stronger-together"]);
    expect(keys(all(49), null)).not.toContain("team-fifty");
    expect(keys(all(50), null)).toEqual(["stronger-together", "team-fifty"]);
    expect(keys([], null, people, "2027-01-14")).toEqual([]);
    expect(keys([], null, people, "2027-01-15")).toEqual(["challenge-complete"]);
  });

  it("takes an achievement away with the workout that earned it", () => {
    const three = [act(day(2), ["a"]), act(day(3), ["a"]), act(day(4), ["a"])];
    expect(keys(three, "a")).toContain("on-a-roll");
    expect(keys(three.slice(0, 2), "a")).not.toContain("on-a-roll");
  });
});

describe("rules", () => {
  it("lets those in a workout, or its recorder, correct it", () => {
    const a = act(day(2), ["b", "c"], { recordedBy: "a" });
    expect(["a", "b", "c", "d", null].map((id) => mayCorrect(a, id))).toEqual([true, true, true, false, false]);
  });

  it("explains each problem in words", () => {
    const ok = { date: day(2), type: "walking" as const, minutes: 30, mode: "individual" as const, participantIds: ["a"], effort: null, note: null };
    expect(inputProblem(ok, challenge, day(2))).toBeNull();
    expect(inputProblem({ ...ok, mode: "family" }, challenge, day(2))).toBe("Choose at least two people.");
    expect(inputProblem({ ...ok, date: day(3) }, challenge, day(2))).toBe("That day has not happened yet.");
  });

  it("reads a code however it was copied", () => {
    expect(tidyCode(" 7k4m-q2xp-9htr ")).toBe("7K4MQ2XP9HTR");
    expect(tidyCode("OIL")).toBe("011");
  });
});

describe("spreadsheet", () => {
  const snapshot = {
    challenge,
    meId: "a",
    participants: people,
    activities: [
      act(day(3), ["b", "a"], { minutes: 45, type: "strength", effort: "hard", note: 'Hills, "big" ones', recordedBy: "b" }),
      act(day(2), ["c"], { note: "=HYPERLINK(1)", createdAt: nz("2027-01-02T18:05:00") }),
    ],
  };
  const csv = activityCsv(snapshot);

  it("keeps a description of several lines in one cell", () => {
    const rows = activityCsv({ ...snapshot, activities: [act(day(2), ["a"], { note: "3 × 10 press-ups\n3 × 10 lunges" })] });
    expect(rows).toContain('"3 × 10 press-ups\n3 × 10 lunges"');
    expect(rows.trim().split("\r\n")).toHaveLength(2);
  });

  it("opens in Excel: UTF-8 mark, CRLF, quoted text, no formulas", () => {
    expect(csv.startsWith("\uFEFFDate,Day,Participant,")).toBe(true);
    expect(csv.split("\r\n")).toHaveLength(5);
    expect(csv).toContain('"Hills, ""big"" ones"');
    expect(csv).toContain("'=HYPERLINK(1)");
  });

  it("has a row for each person, in day order, that sums to the app's totals", () => {
    const rows = csv.trim().split("\r\n").slice(1);
    expect(rows[0]).toBe("2027-01-02,Saturday,C,Walking,30,,'=HYPERLINK(1),No,1,1,C,2027-01-02 18:05");
    expect(rows[1]?.split(",").slice(-5, -4)).toEqual(["Yes"]);
    expect(rows[1]?.startsWith("2027-01-03,Sunday,A,Strength training,45,Hard,")).toBe(true);
    expect(rows[2]?.startsWith("2027-01-03,Sunday,B,Strength training,45,Hard,")).toBe(true);
    const stats = familyStats(people, snapshot.activities);
    expect(rows).toHaveLength(stats.workouts);
    expect(rows.reduce((n, r) => n + Number(r.split(",")[4]), 0)).toBe(stats.minutes);
  });
});

describe("what people read", () => {
  it("counts activities in everyday words", () => {
    expect([activities(0), activities(1), activities(2)]).toEqual(["0 activities", "1 activity", "2 activities"]);
    expect([activityLabel(1), activityLabel(4)]).toEqual(["Activity", "Activities"]);
    expect([sharedLabel(1), sharedLabel(3)]).toEqual(["Shared activity", "Shared activities"]);
  });

  it("offers short times as well as long ones", () => {
    expect([...QUICK_MINUTES]).toEqual([5, 10, 15, 30, 45, 60, 90]);
  });
});

describe("what did you do", () => {
  it("keeps the words and their lines, and drops what is only space", () => {
    expect(tidyNote("  3 × 10 press-ups  \r\n3 × 10 lunges\n\n\n\nPlank 45 s \n")).toBe("3 × 10 press-ups\n3 × 10 lunges\n\nPlank 45 s");
    expect(tidyNote("   \n  ")).toBeNull();
    expect(tidyNote(null)).toBeNull();
  });

  it("is optional, and has room for a set of exercises but not an essay", () => {
    const ok = { date: day(2), type: "strength" as const, minutes: 30, mode: "individual" as const, participantIds: ["a"], effort: null, note: null };
    expect(inputProblem(ok, challenge, day(5))).toBeNull();
    expect(inputProblem({ ...ok, note: "x".repeat(MAX_NOTE) }, challenge, day(5))).toBeNull();
    expect(inputProblem({ ...ok, note: "x".repeat(MAX_NOTE + 1) }, challenge, day(5))).toMatch(/280 characters/);
  });

  it("has an example for every activity, short enough to show on one line of a phone", () => {
    for (const type of ACTIVITY_TYPES) {
      expect(NOTE_EXAMPLE[type], type).toMatch(/^e\.g\. \S/);
      expect(NOTE_EXAMPLE[type].length, type).toBeLessThanOrEqual(37);
    }
    expect(NOTE_EXAMPLE.strength).toBe("e.g. 3 × 10 press-ups, 3 × 10 lunges");
  });
});

describe("lining up a picture", () => {
  const tall = { width: 900, height: 1600 };

  it("starts wide, a little above the middle of a tall photo", () => {
    expect(firstCrop(tall)).toEqual({ x: 450, y: 672, zoom: 1 });
    expect(firstCrop({ width: 1600, height: 900 })).toEqual({ x: 800, y: 450, zoom: 1 });
  });

  it("never shows past the edge, or closer than it can stay sharp", () => {
    expect(within(tall, { x: -50, y: 9999, zoom: 2 })).toEqual({ x: 225, y: 1375, zoom: 2 });
    expect(within(tall, { x: 450, y: 800, zoom: 40 }).zoom).toBe(4);
    expect(within(tall, { x: 0, y: 0, zoom: 0.2 })).toEqual({ x: 450, y: 450, zoom: 1 });
  });

  it("keeps what is under the fingers under them", () => {
    // One finger, a third of the way across the window: the picture moves by as much.
    expect(drag(tall, { x: 450, y: 800, zoom: 1 }, 300, { x: 150, y: 150, spread: 0 }, { x: 150, y: 50, spread: 0 })).toEqual({ x: 450, y: 1100, zoom: 1 });
    // Two, twice as far apart, about a point that is not the middle.
    const before = { x: 450, y: 800, zoom: 1 };
    const after = drag(tall, before, 300, { x: 200, y: 150, spread: 50 }, { x: 200, y: 150, spread: 100 });
    expect(after.zoom).toBe(2);
    expect(before.x + (200 - 150) * (900 / 300)).toBe(after.x + (200 - 150) * (450 / 300));
  });
});
