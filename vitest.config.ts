import { defineConfig } from "vitest/config";

// Backend tests run convex-test in the edge runtime, like Convex itself.
// The global setup hands the decision tables of specs/ to tests.
export default defineConfig({
  test: {
    include: [
      "convex/**/*.test.ts",
      "src/**/*.test.ts",
      "scripts/**/*.test.ts",
    ],
    environment: "edge-runtime",
    globalSetup: ["scripts/specs/vitest-setup.ts"],
    server: { deps: { inline: ["convex-test", "@convex-dev/rate-limiter"] } },
  },
});
