import { useSyncExternalStore } from "react";
import { KEYS, forget, read, write } from "../lib/storage";
import { outbox } from "./outbox";
import { pictures } from "./pictures";

/** The key this phone holds, and the family code it came in with (so it can invite someone else). */

let token: string | null = read<string>(KEYS.token);
/** Why the phone is back at the front door, if it was sent there. */
let notice: string | null = null;
const listeners = new Set<() => void>();
const changed = (): void => listeners.forEach((l) => l());

export const session = {
  token: (): string | null => token,
  code: (): string | null => read<string>(KEYS.code),
  notice: (): string | null => notice,
  start: (nextToken: string, code: string): void => {
    if (token && token !== nextToken) {
      forget(KEYS.snapshot, KEYS.draft, KEYS.seen);
      pictures.clear();
    }
    token = nextToken;
    notice = null;
    write(KEYS.token, nextToken);
    write(KEYS.code, code);
    changed();
  },
  end: (reason: string | null): void => {
    token = null;
    notice = reason;
    forget(KEYS.token, KEYS.code, KEYS.snapshot, KEYS.draft, KEYS.seen);
    pictures.clear();
    // A workout still waiting is only given up when the person chose to leave.
    if (reason === null) outbox.clear();
    changed();
  },
};

export const useToken = (): string | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => token,
  );
