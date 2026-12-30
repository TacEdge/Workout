import { useSyncExternalStore } from "react";
import type { Participant } from "../../shared/model";
import { KEYS, forget, read, write } from "../lib/storage";

/**
 * Everyone's own picture, by person. Kept on this phone as well, so faces show at once and without a
 * signal. While a new one is on its way the one before stays.
 */

type Pictured = Pick<Participant, "id" | "picture">;
type Kept = Record<string, { id: string; src: string }>;

let kept: Kept = read<Kept>(KEYS.pictures) ?? {};
const listeners = new Set<() => void>();
const set = (next: Kept): void => {
  kept = next;
  if (Object.keys(next).length > 0) write(KEYS.pictures, next);
  else forget(KEYS.pictures);
  listeners.forEach((l) => l());
};

export const pictures = {
  /** Null when they use an animal, or theirs has not reached this phone. */
  of: (person: Pictured): string | null => (person.picture && kept[person.id]?.src) || null,
  has: (personId: string, id: string): boolean => kept[personId]?.id === id,
  keep: (personId: string, id: string, jpeg: ArrayBuffer): void => {
    let text = "";
    for (const byte of new Uint8Array(jpeg)) text += String.fromCharCode(byte);
    set({ ...kept, [personId]: { id, src: `data:image/jpeg;base64,${btoa(text)}` } });
  },
  /** Lets go of pictures taken down. */
  only: (people: Pictured[]): void => {
    const still = new Set(people.filter((p) => p.picture).map((p) => p.id));
    const entries = Object.entries(kept);
    if (entries.some(([id]) => !still.has(id))) set(Object.fromEntries(entries.filter(([id]) => still.has(id))));
  },
  clear: (): void => set({}),
};

export const usePicture = (person: Pictured): string | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pictures.of(person),
  );
