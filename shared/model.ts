/** The words and limits every part of the app shares: the form, the server and the spreadsheet. */

export const ACTIVITY_TYPES = [
  "walking",
  "running",
  "cycling",
  "swimming",
  "strength",
  "fitness",
  "sports",
  "hiking",
  "stretching",
  "other",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  walking: "Walking",
  running: "Running",
  cycling: "Cycling",
  swimming: "Swimming",
  strength: "Strength training",
  fitness: "Workout / fitness",
  sports: "Sports and games",
  hiking: "Hiking",
  stretching: "Mobility and stretching",
  other: "Other",
};

/** The same types in a word or two, for tiles and tight rows. */
export const ACTIVITY_SHORT: Record<ActivityType, string> = {
  walking: "Walk",
  running: "Run",
  cycling: "Cycle",
  swimming: "Swim",
  strength: "Strength",
  fitness: "Fitness",
  sports: "Sports, games",
  hiking: "Hike",
  stretching: "Stretch",
  other: "Other",
};

export const EFFORTS = ["easy", "moderate", "hard"] as const;
export type Effort = (typeof EFFORTS)[number];
export const EFFORT_LABEL: Record<Effort, string> = {
  easy: "Easy",
  moderate: "Moderate",
  hard: "Hard",
};

/** "individual" is one person; "family" is one shared session done by two or more. */
export const MODES = ["individual", "family"] as const;
export type Mode = (typeof MODES)[number];

export const QUICK_MINUTES = [5, 10, 15, 30, 45, 60, 90] as const;
export const MIN_MINUTES = 1;
export const MAX_MINUTES = 720;
/** Room for a set of exercises or a route, short enough to read in a feed. */
export const MAX_NOTE = 280;

/**
 * "What did you do?" is free text, never a structure. These only show the kind of thing worth
 * keeping: sets and reps, distance, lengths, a route, a score, a first.
 */
export const NOTE_EXAMPLE: Record<ActivityType, string> = {
  walking: "e.g. Beach loop with the dog, 4 km",
  running: "e.g. 5 km around the park, 28 min",
  cycling: "e.g. Rail trail to the café, 18 km",
  swimming: "e.g. 20 lengths, then a wharf jump",
  strength: "e.g. 3 × 10 press-ups, 3 × 10 lunges",
  fitness: "e.g. 3 rounds: squats, plank, burpees",
  sports: "e.g. Backyard cricket, won by 2 runs",
  hiking: "e.g. Summit track, 2 h return",
  stretching: "e.g. 10 min yoga, hamstrings, back",
  other: "e.g. Kayak to the island and back",
};
export const NOTE_EXAMPLE_ANY = NOTE_EXAMPLE.strength;

/** A description as it is kept: no space around it or trailing its lines, and no runs of empty lines. */
export const tidyNote = (typed: string | null | undefined): string | null =>
  (typed ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim() || null;

export const GOAL_TYPES = ["days", "workouts", "minutes"] as const;
export type GoalType = (typeof GOAL_TYPES)[number];
export interface Goal {
  type: GoalType;
  target: number;
  /** When it was set, so a goal met by earlier workouts is dated fairly. */
  setAt: number;
}

export const goalLimits = (type: GoalType, challengeDays: number): { min: number; max: number } => {
  if (type === "days") return { min: 1, max: challengeDays };
  if (type === "workouts") return { min: 1, max: 60 };
  return { min: 15, max: 6000 };
};

export const AVATARS = ["kiwi", "orca", "ruru", "gecko", "korora", "kea"] as const;
export type AvatarKey = (typeof AVATARS)[number];
export const ANIMAL: Record<AvatarKey, string> = { kiwi: "Kiwi", orca: "Orca", ruru: "Ruru", gecko: "Gecko", korora: "Kororā", kea: "Kea" };

export interface Challenge {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  timeZone: string;
}

export interface Participant {
  id: string;
  name: string;
  avatar: AvatarKey;
  /** Which picture of their own is showing, if any. It changes when the picture does. */
  picture: string | null;
  goal: Goal | null;
  /** True once someone has picked this profile on a phone. */
  joined: boolean;
}

/**
 * One recorded session. A family workout is ONE of these with several people on it, so it can never
 * be half-edited or leave an orphan: a person's workouts are the sessions that name them.
 */
export interface Activity {
  id: string;
  date: string;
  type: ActivityType;
  minutes: number;
  mode: Mode;
  participantIds: string[];
  effort: Effort | null;
  note: string | null;
  recordedBy: string;
  createdAt: number;
  /** The entry's own key from the phone that made it: how a waiting entry knows it has arrived. */
  clientKey: string;
  highFives: string[];
}

export interface Snapshot {
  challenge: Challenge;
  meId: string | null;
  participants: Participant[];
  activities: Activity[];
}

export interface ActivityInput {
  date: string;
  type: ActivityType;
  minutes: number;
  mode: Mode;
  participantIds: string[];
  effort: Effort | null;
  note: string | null;
}

/** Why an entry cannot be saved, in words a person can act on; null when it can. */
export const inputProblem = (
  input: ActivityInput,
  challenge: Pick<Challenge, "startDate" | "endDate">,
  today: string,
): string | null => {
  if (!Number.isInteger(input.minutes) || input.minutes < MIN_MINUTES) return "Choose how long it took.";
  if (input.minutes > MAX_MINUTES) return `The longest single activity is ${MAX_MINUTES / 60} hours.`;
  if (input.date < challenge.startDate || input.date > challenge.endDate) {
    return "Choose a day within the challenge.";
  }
  if (input.date > today) return "That day has not happened yet.";
  if (new Set(input.participantIds).size !== input.participantIds.length) return "Someone is listed twice.";
  if (input.mode === "individual" && input.participantIds.length !== 1) return "Choose who did it.";
  if (input.mode === "family" && input.participantIds.length < 2) return "Choose at least two people.";
  if ((input.note ?? "").length > MAX_NOTE) return `Keep what you did to ${MAX_NOTE} characters.`;
  return null;
};

/** A session may be corrected by anyone who was in it, or by whoever recorded it. */
export const mayCorrect = (
  activity: Pick<Activity, "participantIds" | "recordedBy">,
  meId: string | null,
): boolean => meId !== null && (activity.recordedBy === meId || activity.participantIds.includes(meId));

/**
 * The family code as typed: capitals, spaces and dashes do not matter, and neither do the letters
 * people misread (O for 0, I or L for 1).
 */
export const tidyCode = (typed: string): string =>
  typed
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");

/** At least twelve characters: about 60 bits, so it cannot be guessed over the network. */
export const MIN_CODE = 12;
