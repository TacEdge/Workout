/** This phone's own memory. Private browsing can refuse it, so every use must survive its absence. */

export const KEYS = {
  token: "workout.token",
  code: "workout.code",
  snapshot: "workout.snapshot",
  outbox: "workout.outbox",
  draft: "workout.draft",
  seen: "workout.seen",
  fives: "workout.fives",
  pictures: "workout.pictures",
} as const;

export const read = <T>(key: string): T | null => {
  try {
    const text = localStorage.getItem(key);
    return text === null ? null : (JSON.parse(text) as T);
  } catch {
    return null;
  }
};

/** False when it could not be kept. */
export const write = (key: string, value: unknown): boolean => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

export const forget = (...keys: string[]): void => {
  for (const key of keys) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing was kept, so there is nothing to forget.
    }
  }
};
