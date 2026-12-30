import { useSyncExternalStore } from "react";
import { read, KEYS } from "./storage";
import { addressFor } from "./invite";
import type { Activity } from "../../shared/model";

/**
 * Four pages and one sheet over them. Both live in the browser's history, so the phone's own back
 * gesture closes a sheet or returns to the last page, as people expect.
 */

export const PATHS = ["/", "/activity", "/progress", "/family"] as const;
export type Path = (typeof PATHS)[number];

export type SheetName =
  | { name: "log"; edit?: Activity; day?: string }
  | { name: "session"; id: string }
  | { name: "day"; personId: string; day: string }
  | { name: "profile" }
  | { name: "picture" }
  | { name: "goal" }
  | { name: "install" }
  | { name: "waiting" };

interface State {
  sheet: SheetName | null;
  /** Whose progress is showing; null for your own. */
  person: string | null;
  /** True when closing the sheet should step back, false when it was the first page opened. */
  stacked?: boolean;
}

export interface View extends State {
  path: Path;
}

const pathNow = (): Path => (PATHS as readonly string[]).includes(location.pathname) ? (location.pathname as Path) : "/";

const stateNow = (): State => {
  const state = history.state as Partial<State> | null;
  return { sheet: state?.sheet ?? null, person: state?.person ?? null, stacked: state?.stacked ?? false };
};

let view: View = { path: pathNow(), ...stateNow() };
const listeners = new Set<() => void>();
const changed = (): void => {
  view = { path: pathNow(), ...stateNow() };
  listeners.forEach((l) => l());
};
window.addEventListener("popstate", changed);

const address = (path: string): string => addressFor(path, read<string>(KEYS.code));

export const go = (path: Path, person: string | null = null): void => {
  const same = view.path === path && view.person === person && !view.sheet;
  const state: State = { sheet: null, person };
  if (view.sheet || same) history.replaceState(state, "", address(path));
  else history.pushState(state, "", address(path));
  changed();
  window.scrollTo(0, 0);
};

export const openSheet = (sheet: SheetName): void => {
  const state: State = { sheet, person: view.person, stacked: true };
  if (view.sheet) history.replaceState({ ...state, stacked: view.stacked }, "", address(view.path));
  else history.pushState(state, "", address(view.path));
  changed();
};

export const closeSheet = (): void => {
  if (!view.sheet) return;
  if (view.stacked) {
    history.back();
    return;
  }
  history.replaceState({ sheet: null, person: view.person } satisfies State, "", address(view.path));
  changed();
};

/** Back to the front door, with nothing left over. */
export const resetView = (): void => {
  history.replaceState(null, "", "/");
  changed();
};

/** Tidy the address once the family code in it has been used. */
export const tidyAddress = (): void => {
  history.replaceState(history.state, "", address(view.path));
};

export const useView = (): View =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => view,
  );
