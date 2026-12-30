import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { registerSW } from "virtual:pwa-register";
import "@fontsource/play/latin-700.css";
import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/latin-500.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "@fontsource/be-vietnam-pro/latin-700.css";
import "@fontsource/be-vietnam-pro/latin-ext-400.css";
import "@fontsource/be-vietnam-pro/latin-ext-600.css";
import "./styles/brand-tokens.css";
import "./styles/workout-tokens.css";
import "./styles/base.css";
import "./styles/parts.css";
import "./styles/screens.css";
import "./styles/sheets.css";
import { App } from "./App";
import { keepCodeInAddress } from "./lib/invite";

// On an iPhone the home-screen app must open at the address showing now, which lets it in by
// itself. A manifest would override that with its own start address (see lib/invite.ts).
if (keepCodeInAddress) document.querySelector('link[rel="manifest"]')?.remove();

const client = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string, {
  // A new workout is already kept on this phone, so closing the app part-way loses nothing.
  unsavedChangesWarning: false,
});

// A new release waits until the app is put away, so it never interrupts someone part-way. The camera and the
// photo library put the app away too, so it also waits for whoever is changing their picture.
const update = registerSW({
  // An app on the home screen can stay open for days, so it looks again each time it is picked up.
  onRegisteredSW(_address, registration) {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && navigator.onLine) void registration?.update().catch(() => undefined);
    });
  },
  onNeedRefresh() {
    const apply = (): void => {
      if (document.visibilityState === "hidden" && !document.querySelector(".sheet input[type=file], .cropper")) void update(true);
    };
    document.addEventListener("visibilitychange", apply);
    apply();
  },
});

const root = document.getElementById("root");
if (!root) throw new Error("The page has no root");
createRoot(root).render(
  <StrictMode>
    <ConvexProvider client={client}>
      <App />
    </ConvexProvider>
  </StrictMode>,
);
