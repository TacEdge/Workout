import { useSyncExternalStore } from "react";
import { isInstalled, isIos } from "./platform";

/** Chrome and Edge hand over their own "add to home screen" prompt; an iPhone needs showing how. */
interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

let offered: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const changed = (): void => listeners.forEach((l) => l());

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  offered = event as InstallPrompt;
  changed();
});
window.addEventListener("appinstalled", () => {
  offered = null;
  changed();
});

export type InstallWay = "installed" | "prompt" | "iphone" | "menu";

const way = (): InstallWay => (isInstalled() ? "installed" : offered ? "prompt" : isIos ? "iphone" : "menu");

export const useInstall = (): InstallWay =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    way,
  );

export const askToInstall = async (): Promise<void> => {
  const event = offered;
  offered = null;
  await event?.prompt();
  changed();
};
