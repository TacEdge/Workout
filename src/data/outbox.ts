import { useSyncExternalStore } from "react";
import type { ActivityInput } from "../../shared/model";
import { KEYS, read, write } from "../lib/storage";

/**
 * Workouts on their way to the family's record.
 *
 * Every new workout is written here, on the phone, before the first attempt to send it, and leaves
 * only when the server has said it is saved. So a lost signal, a closed app or a flat battery never
 * loses one, and nothing here is ever shown or counted as saved. Each carries its own key, so
 * sending it twice records it once.
 */

export interface Waiting {
  clientKey: string;
  /** Who was using the phone, which may have changed hands before it is sent. */
  recordedBy: string;
  challengeId: string;
  input: ActivityInput;
  queuedAt: number;
  /** Why the server would not take it. It then waits for a person rather than trying again. */
  problem: string | null;
  /** True once it has taken long enough that the person should be told it is not saved yet. */
  late: boolean;
}

// Anything still here when the app opens is late by definition.
let items: Waiting[] = (read<Waiting[]>(KEYS.outbox) ?? []).map((i) => ({ ...i, late: true }));
const listeners = new Set<() => void>();

const set = (next: Waiting[]): boolean => {
  items = next;
  const kept = write(KEYS.outbox, next);
  listeners.forEach((l) => l());
  return kept;
};

// Another tab of the app may send or add one.
window.addEventListener("storage", (event) => {
  if (event.key !== KEYS.outbox) return;
  items = read<Waiting[]>(KEYS.outbox) ?? [];
  listeners.forEach((l) => l());
});

export const outbox = {
  all: (): Waiting[] => items,
  /** False when the phone would not keep it: the caller must then not promise that it is kept. */
  put: (item: Waiting): boolean => set([...items.filter((i) => i.clientKey !== item.clientKey), item]),
  remove: (clientKey: string): void => {
    if (items.some((i) => i.clientKey === clientKey)) set(items.filter((i) => i.clientKey !== clientKey));
  },
  flag: (clientKey: string, problem: string | null): void => {
    set(items.map((i) => (i.clientKey === clientKey ? { ...i, problem } : i)));
  },
  markLate: (clientKey: string): void => {
    set(items.map((i) => (i.clientKey === clientKey ? { ...i, late: true } : i)));
  },
  clear: (): void => {
    set([]);
  },
};

export const useOutbox = (): Waiting[] =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => items,
  );
