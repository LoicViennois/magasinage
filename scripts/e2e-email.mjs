// Points the local Convex backend of the end-to-end tests at the fake
// Resend server (scripts/fake-resend.mjs), so email features are on, as in
// production, and tests can read the emails. Also raises the app rate
// limits (RATE_LIMIT_SCALE). Refuses any other deployment.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const envFile = process.env.CONVEX_ENV_FILE ?? ".env.local";
const envContent = readFileSync(envFile, "utf8");
const deployment = /^CONVEX_DEPLOYMENT=(.*)$/m.exec(envContent)?.[1]?.trim();
const selfHosted = /^CONVEX_SELF_HOSTED_URL=(.*)$/m
  .exec(envContent)?.[1]
  ?.trim();
const isLocalE2e =
  deployment?.startsWith("anonymous:") ||
  selfHosted?.startsWith("http://127.0.0.1:");
if (!isLocalE2e) {
  throw new Error(
    "e2e-email only configures a local backend of the e2e tests.",
  );
}

const envArgs = process.env.CONVEX_ENV_FILE
  ? ["--env-file", process.env.CONVEX_ENV_FILE]
  : [];

const port = process.env.FAKE_RESEND_PORT ?? "3221";
const values = {
  AUTH_RESEND_KEY: "re_e2e_fake_key",
  AUTH_RESEND_FROM: "Magasinage <noreply@example.com>",
  AUTH_RESEND_URL: `http://127.0.0.1:${port}`,
  // The suite runs as one admin: without this, it would be throttled.
  RATE_LIMIT_SCALE: "100",
};
for (const [name, value] of Object.entries(values)) {
  execFileSync(
    "pnpm",
    ["exec", "convex", "env", ...envArgs, "set", name, value],
    {
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
}
process.stdout.write("Email is on, sent to the fake Resend server.\n");
