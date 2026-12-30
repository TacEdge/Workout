import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { PRODUCT, PRODUCT_SHORT, TAGLINE } from "./shared/product";

/** Where the data lives. The deployment sets it; on this computer it is dev/local-convex.ts. */
const convexUrl = process.env.VITE_CONVEX_URL ?? "http://127.0.0.1:3210";

/** The built page may talk to its own data and nothing else. */
const contentPolicy = (): Plugin => ({
  name: "content-policy",
  apply: "build",
  transformIndexHtml() {
    const data = new URL(convexUrl);
    const socket = `${data.protocol === "http:" ? "ws" : "wss"}://${data.host}`;
    const policy = [
      "default-src 'none'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self' ${data.origin} ${socket}`,
      "manifest-src 'self'",
      "worker-src 'self'",
      "form-action 'none'",
      "base-uri 'none'",
    ].join("; ");
    return [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" }];
  },
});

export default defineConfig({
  define: { "import.meta.env.VITE_CONVEX_URL": JSON.stringify(convexUrl) },
  plugins: [
    react(),
    contentPolicy(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      // File names here carry no dashes: the host keeps anything that looks hashed for a year.
      manifest: {
        id: "/",
        name: PRODUCT,
        short_name: PRODUCT_SHORT,
        description: TAGLINE,
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#112411",
        theme_color: "#112411",
        lang: "en-NZ",
        icons: [
          { src: "/peaks192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/peaks512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/peaksmaskable512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { target: "es2022", assetsInlineLimit: 0 },
  server: { port: 5173 },
});
