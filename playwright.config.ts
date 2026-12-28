import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
// A production build, for what only exists there (the service worker).
const productionPort = Number(process.env.E2E_PROD_PORT ?? 3101);
const fakeResendPort = Number(process.env.FAKE_RESEND_PORT ?? 3221);
const externalServers = !!process.env.E2E_EXTERNAL_SERVERS;
const blobOutputFile = process.env.PLAYWRIGHT_BLOB_OUTPUT_FILE;

// The tests send their own client IP (x-forwarded-for, for the rate limiter),
// which Nitro's dev server takes for another device and blocks.
const devServerEnv = { NITRO_DEV_ACCESS_CONTROL: "false" };

const localConvex = {
  siteUrl: "http://127.0.0.1:3211",
  env: {
    CONVEX_AGENT_MODE: "anonymous",
    VITE_CONVEX_URL: "http://127.0.0.1:3210",
    VITE_CONVEX_SITE_URL: "http://127.0.0.1:3211",
  },
};

// `pnpm test:e2e:report` records everything and opens the HTML report.
// CI writes JSON results for the spec report on pull requests, and keeps
// traces and screenshots of failures.
const fullReport = process.env.npm_lifecycle_event === "test:e2e:report";
const ci = !!process.env.CI;

// End-to-end tests run the real app against a local Convex backend
// (anonymous mode, no Convex account needed). Mobile only while prototyping.
export default defineConfig({
  testDir: "./e2e",
  // Each test signs up its own users (unique emails, its own client IP), so
  // tests can run in parallel locally. In CI, running 1 worker against the
  // single local Convex backend avoids Better Auth / shared-session timeouts.
  fullyParallel: true,
  workers: ci ? 1 : undefined,
  // Tests follow several people through a whole journey, emails included:
  // the default 30 s per test is too short on slow CI runners.
  timeout: 90_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: fullReport
    ? [["list"], ["html", { open: "always" }]]
    : blobOutputFile
      ? [[ci ? "github" : "list"], ["blob", { outputFile: blobOutputFile }]]
      : ci
        ? [
            ["github"],
            ["json", { outputFile: "reports/playwright.json" }],
            // Merged across shards into reports/playwright.json (see app.yml).
            ["blob"],
          ]
        : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: fullReport ? "on" : "retain-on-failure",
    video: fullReport ? "on" : "off",
    screenshot: fullReport ? "on" : "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /admin\.setup\.ts/ },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      dependencies: ["setup"],
      testIgnore: /pwa\.spec\.ts/,
    },
    {
      name: "pwa",
      use: {
        ...devices["Pixel 7"],
        baseURL: `http://localhost:${productionPort}`,
      },
      testMatch: /pwa\.spec\.ts/,
      // Signs in as the admin created by the setup project.
      dependencies: ["setup"],
    },
  ],
  // Two processes, so Playwright can stop both: `convex dev --start` would
  // leave Vite running in its own process group and hang the teardown.
  // Skipped when scripts/e2e-parallel.mjs manages isolated stacks externally.
  webServer: externalServers
    ? []
    : [
        {
          // Receives the emails the app sends (password resets, verification).
          command: "node scripts/fake-resend.mjs",
          url: `http://127.0.0.1:${fakeResendPort}/health`,
          reuseExistingServer: !process.env.CI,
          env: { FAKE_RESEND_PORT: String(fakeResendPort) },
        },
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
          command: `node scripts/wait-for.mjs ${localConvex.siteUrl}/api/auth/ok && pnpm run auth:setup && node scripts/e2e-email.mjs && pnpm exec vite dev --port ${port} --strictPort`,
          url: `http://localhost:${port}/login`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: {
            ...localConvex.env,
            ...devServerEnv,
            APP_URL: `http://localhost:${port}`,
            FAKE_RESEND_PORT: String(fakeResendPort),
          },
        },
        {
          command: `pnpm run build && node scripts/wait-for.mjs ${localConvex.siteUrl}/api/auth/ok && node .output/server/index.mjs`,
          url: `http://localhost:${productionPort}/login`,
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
          env: {
            ...localConvex.env,
            PORT: String(productionPort),
            // Never measured, even from a shell set up like production.
            VERCEL_ENV: "",
          },
        },
      ],
});
