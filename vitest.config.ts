import { defineConfig } from "vitest/config";

// Backend tests run convex-test in the edge runtime, like Convex itself.
export default defineConfig({
  test: {
    include: ["convex/**/*.test.ts", "src/**/*.test.ts"],
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test", "@convex-dev/rate-limiter"] } },
  },
});
