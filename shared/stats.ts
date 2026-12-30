import { dayRange, daysBetween } from "./dates";
import type { Activity, ActivityType, Challenge, Goal, Participant } from "./model";
import { activities } from "./words";

/**
 * Every figure in the app comes from here, worked out from the recorded sessions each time. Nothing
 * is stored as a running total, so an edit or a deletion can never leave a figure behind.
 *
 *   session  one recorded entry, however many people were in it
 *   workout  one person in one session: a walk for four is one session and four workouts
 *   minutes  always each person's own: a 45 minute walk for four is 180 minutes
 *
 * People see a workout as "an activity" and a family session as "a shared activity" (words.ts).
 */

export type Phase = "before" | "active" | "complete";

export interface Progress {
  phase: Phase;
  days: string[];
  /** 1 on the first day; 0 before it; the last day's number once complete. */
  dayNumber: number;
  /** Days still to come after today. */
  daysLeft: number;
  /** Days until the first day; 0 once started. */
  daysToStart: number;
}

export const challengeProgress = (challenge: Challenge, today: string): Progress => {
  const days = dayRange(challenge.startDate, challenge.endDate);
  if (today < challenge.startDate) {
    return {
      phase: "before",
      days,
      dayNumber: 0,
      daysLeft: days.length,
      daysToStart: daysBetween(today, challenge.startDate),
    };
  }
  if (today > challenge.endDate) {
    return { phase: "complete", days, dayNumber: days.length, daysLeft: 0, daysToStart: 0 };
  }
  return {
    phase: "active",
    days,
    dayNumber: daysBetween(challenge.startDate, today) + 1,
    daysLeft: daysBetween(today, challenge.endDate),
    daysToStart: 0,
  };
};

export interface PersonStats {
  workouts: number;
  minutes: number;
  activeDays: number;
  types: ActivityType[];
  /** The person's sessions by day. */
  byDay: Map<string, Activity[]>;
}

export interface FamilyStats {
  workouts: number;
  minutes: number;
  sessions: number;
  familySessions: number;
  people: Map<string, PersonStats>;
  /** Workouts recorded for each day, everyone together. */
  workoutsByDay: Map<string, number>;
  /** Who was active on each day. */
  activeByDay: Map<string, Set<string>>;
  /** Activity types by the number of workouts, most popular first. */
  typesByWorkouts: { type: ActivityType; workouts: number; minutes: number }[];
}

export const familyStats = (participants: Participant[], activities: Activity[]): FamilyStats => {
  const people = new Map<string, PersonStats>(
    participants.map((p) => [
      p.id,
      { workouts: 0, minutes: 0, activeDays: 0, types: [], byDay: new Map<string, Activity[]>() },
    ]),
  );
  const workoutsByDay = new Map<string, number>();
  const activeByDay = new Map<string, Set<string>>();
  const types = new Map<ActivityType, { workouts: number; minutes: number }>();
  let workouts = 0;
  let minutes = 0;
  let familySessions = 0;

  for (const activity of activities) {
    if (activity.mode === "family") familySessions += 1;
    for (const id of activity.participantIds) {
      const person = people.get(id);
      if (!person) continue;
      workouts += 1;
      minutes += activity.minutes;
      person.workouts += 1;
      person.minutes += activity.minutes;
      if (!person.types.includes(activity.type)) person.types.push(activity.type);
      const list = person.byDay.get(activity.date);
      if (list) list.push(activity);
      else person.byDay.set(activity.date, [activity]);
      person.activeDays = person.byDay.size;

      workoutsByDay.set(activity.date, (workoutsByDay.get(activity.date) ?? 0) + 1);
      const active = activeByDay.get(activity.date) ?? new Set<string>();
      active.add(id);
      activeByDay.set(activity.date, active);

      const type = types.get(activity.type) ?? { workouts: 0, minutes: 0 };
      type.workouts += 1;
      type.minutes += activity.minutes;
      types.set(activity.type, type);
    }
  }

  return {
    workouts,
    minutes,
    sessions: activities.length,
    familySessions,
    people,
    workoutsByDay,
    activeByDay,
    typesByWorkouts: [...types.entries()]
      .map(([type, t]) => ({ type, ...t }))
      .sort((a, b) => b.workouts - a.workouts || b.minutes - a.minutes),
  };
};

export const goalValue = (goal: Pick<Goal, "type">, stats: PersonStats): number => {
  if (goal.type === "days") return stats.activeDays;
  if (goal.type === "workouts") return stats.workouts;
  return stats.minutes;
};

/** "45 min", "2 h", "2 h 15" */
export const duration = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest}`;
};

export const goalAmount = (goal: Pick<Goal, "type">, amount: number): string => {
  if (goal.type === "days") return `${amount} active ${amount === 1 ? "day" : "days"}`;
  if (goal.type === "workouts") return activities(amount);
  return duration(amount);
};

/** "Aroha", "Aroha and Ben", "Aroha, Ben and Tess": never the whole list when it is everyone. */
export const nameList = (names: string[], everyone: number): string => {
  if (names.length === everyone && everyone > 2) return "The whole family";
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

/** Newest day first; within a day, the latest entry first. */
export const newestFirst = (activities: Activity[]): Activity[] =>
  [...activities].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));

/** An entry that looks like the same outing recorded twice: same day, type and length, and a person in common. */
export const likelyDuplicate = (
  input: { date: string; type: ActivityType; minutes: number; participantIds: string[] },
  activities: Activity[],
  ignoreId?: string,
): Activity | null =>
  activities.find(
    (a) =>
      a.id !== ignoreId &&
      a.date === input.date &&
      a.type === input.type &&
      a.minutes === input.minutes &&
      a.participantIds.some((id) => input.participantIds.includes(id)),
  ) ?? null;
