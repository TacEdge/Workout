import { addDays, startOfDay } from "./dates";
import type { Activity, Challenge, Participant } from "./model";
import { challengeProgress, goalValue, type PersonStats } from "./stats";

/**
 * Achievements are worked out from the records, never stored, so they are always true: delete the
 * workout that earned one and it goes; record it again and it returns.
 */

export type PersonalKey = "first-move" | "on-a-roll" | "mix-it-up" | "halfway-hero" | "goal-crusher";
export type FamilyKey = "all-in" | "family-time" | "stronger-together" | "team-fifty" | "challenge-complete";
export type AchievementKey = PersonalKey | FamilyKey;

export interface AchievementInfo {
  key: AchievementKey;
  title: string;
  /** What it is for, said the same way before and after it is earned. */
  how: string;
}

export const MILESTONES = [25, 50] as const;

export const PERSONAL: AchievementInfo[] = [
  { key: "first-move", title: "First Move", how: "Log your first activity" },
  { key: "on-a-roll", title: "On a Roll", how: "Three days in a row" },
  { key: "mix-it-up", title: "Mix It Up", how: "Three different activity types" },
  { key: "halfway-hero", title: "Halfway Hero", how: "Seven active days" },
  { key: "goal-crusher", title: "Goal Crusher", how: "Reach your own goal" },
];

export const FAMILY: AchievementInfo[] = [
  { key: "family-time", title: "Family Time", how: "Do an activity together" },
  { key: "all-in", title: "All In", how: "Everyone active on the same day" },
  { key: "stronger-together", title: "Stronger Together", how: "25 activities between us" },
  { key: "team-fifty", title: "Team Fifty", how: "50 activities between us" },
  { key: "challenge-complete", title: "Challenge Complete", how: "Reach the end of the challenge" },
];

export const ACHIEVEMENT_INFO: Record<AchievementKey, AchievementInfo> = Object.fromEntries(
  [...PERSONAL, ...FAMILY].map((a) => [a.key, a]),
) as Record<AchievementKey, AchievementInfo>;

export interface Earned {
  key: AchievementKey;
  /** Null for the family's own. */
  participantId: string | null;
  /** When the entry that completed it was recorded. */
  at: number;
}

const ROLL_DAYS = 3;
const MIX_TYPES = 3;
const HALFWAY_DAYS = 7;

const inARow = (days: Set<string>, day: string): boolean => {
  // The new day may close a gap, so look both ways from it.
  let run = 1;
  for (let d = addDays(day, -1); days.has(d); d = addDays(d, -1)) run += 1;
  for (let d = addDays(day, 1); days.has(d); d = addDays(d, 1)) run += 1;
  return run >= ROLL_DAYS;
};

export const earnedAchievements = (
  challenge: Challenge,
  participants: Participant[],
  activities: Activity[],
  now: number,
  today: string,
): Earned[] => {
  const earned = new Map<string, Earned>();
  const earn = (key: AchievementKey, participantId: string | null, at: number): void => {
    const id = `${key}:${participantId ?? ""}`;
    if (!earned.has(id)) earned.set(id, { key, participantId, at });
  };

  const running = new Map<string, PersonStats & { days: Set<string> }>(
    participants.map((p) => [
      p.id,
      { workouts: 0, minutes: 0, activeDays: 0, types: [], byDay: new Map(), days: new Set<string>() },
    ]),
  );
  const activeOn = new Map<string, Set<string>>();
  let workouts = 0;

  // Replay the records in the order they were made, to date each achievement by the entry that earned it.
  for (const activity of [...activities].sort((a, b) => a.createdAt - b.createdAt)) {
    const at = activity.createdAt;
    if (activity.mode === "family") earn("family-time", null, at);
    for (const id of activity.participantIds) {
      const person = running.get(id);
      const participant = participants.find((p) => p.id === id);
      if (!person || !participant) continue;
      workouts += 1;
      person.workouts += 1;
      person.minutes += activity.minutes;
      person.days.add(activity.date);
      person.activeDays = person.days.size;
      if (!person.types.includes(activity.type)) person.types.push(activity.type);

      earn("first-move", id, at);
      if (inARow(person.days, activity.date)) earn("on-a-roll", id, at);
      if (person.types.length >= MIX_TYPES) earn("mix-it-up", id, at);
      if (person.activeDays >= HALFWAY_DAYS) earn("halfway-hero", id, at);
      if (participant.goal && goalValue(participant.goal, person) >= participant.goal.target) {
        earn("goal-crusher", id, Math.max(at, participant.goal.setAt));
      }

      const active = activeOn.get(activity.date) ?? new Set<string>();
      active.add(id);
      activeOn.set(activity.date, active);
      if (participants.length > 1 && active.size === participants.length) earn("all-in", null, at);
      if (workouts >= MILESTONES[0]) earn("stronger-together", null, at);
      if (workouts >= MILESTONES[1]) earn("team-fifty", null, at);
    }
  }

  if (challengeProgress(challenge, today).phase === "complete") {
    earn("challenge-complete", null, Math.min(now, startOfDay(addDays(challenge.endDate, 1), challenge.timeZone)));
  }

  return [...earned.values()].sort((a, b) => b.at - a.at);
};
