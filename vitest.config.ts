import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // The Convex runtime is closer to an edge worker than to Node.
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
  },
});
