import { useSyncExternalStore } from "react";

export interface Toast {
  id: number;
  /** "five" is a high five arriving from someone else. */
  tone: "saved" | "plain" | "problem" | "five";
  title: string;
  detail?: string;
}

let current: Toast | null = null;
let counter = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const changed = (): void => listeners.forEach((l) => l());

export const dismissToast = (): void => {
  clearTimeout(timer);
  current = null;
  changed();
};

export const toast = (tone: Toast["tone"], title: string, detail?: string): void => {
  clearTimeout(timer);
  current = { id: (counter += 1), tone, title, detail };
  timer = setTimeout(dismissToast, tone === "problem" ? 7000 : 4000);
  changed();
};

export const useToast = (): Toast | null =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
