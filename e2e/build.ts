import { execFileSync } from "node:child_process";

/** Builds the app once, pointed at the name each worker's browser maps to its own backend. */
export default function build(): void {
  execFileSync("npx", ["vite", "build", "--outDir", "dist-e2e", "--emptyOutDir", "--logLevel", "error"], {
    stdio: "inherit",
    env: { ...process.env, VITE_CONVEX_URL: "http://backend.localhost" },
  });
}
