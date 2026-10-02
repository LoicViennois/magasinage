import { defineConfig, devices } from "@playwright/test";

const port = 3100;

const localConvex = {
  siteUrl: "http://127.0.0.1:3211",
  env: {
    CONVEX_AGENT_MODE: "anonymous",
    VITE_CONVEX_URL: "http://127.0.0.1:3210",
    VITE_CONVEX_SITE_URL: "http://127.0.0.1:3211",
  },
};

// End-to-end tests run the real app against a local Convex backend
// (anonymous mode, no Convex account needed).
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /admin\.setup\.ts/ },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      dependencies: ["setup"],
    },
  ],
  // Two processes, so Playwright can stop both: `convex dev --start` would
  // leave Vite running in its own process group and hang the teardown.
  webServer: [
    {
      command: "node scripts/e2e-convex.mjs",
      // Better Auth's health route answers once the functions are deployed.
      url: `${localConvex.siteUrl}/api/auth/ok`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: localConvex.env,
    },
    {
      // Waits for the backend, since Playwright may start both at once.
      command: `node scripts/wait-for.mjs ${localConvex.siteUrl}/api/auth/ok && pnpm run auth:setup && pnpm exec vite dev --port ${port} --strictPort`,
      url: `http://localhost:${port}/login`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { ...localConvex.env, APP_URL: `http://localhost:${port}` },
    },
  ],
});
