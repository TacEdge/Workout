import { execFileSync } from "node:child_process";

/** Builds the app once, pointed at the name each worker's browser maps to its own backend. */
export default function build(): void {
  execFileSync("npx", ["vite", "build", "--outDir", "dist-e2e", "--emptyOutDir", "--logLevel", "error"], {
    stdio: "inherit",
    // Safari's engine cannot map names, so there it is one worker at a time, on the first worker's own port.
    env: { ...process.env, VITE_CONVEX_URL: process.env.ENGINE === "webkit" ? "http://127.0.0.1:3300" : "http://backend.localhost" },
  });
}
