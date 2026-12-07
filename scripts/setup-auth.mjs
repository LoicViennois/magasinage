import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const previewKey = process.env.CONVEX_DEPLOY_KEY?.startsWith("preview:");
const previewName = process.env.VERCEL_GIT_COMMIT_REF;
if (previewKey && !previewName) {
  throw new Error("A Convex preview key requires VERCEL_GIT_COMMIT_REF.");
}
const deploymentArgs = [
  ...(process.env.CONVEX_ENV_FILE
    ? ["--env-file", process.env.CONVEX_ENV_FILE]
    : []),
  ...(previewKey ? ["--preview-name", previewName] : []),
];

async function convexEnv(
  args,
  input,
  { maxRetries = 5, initialDelayMs = 1000 } = {},
) {
  let delay = initialDelayMs;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return execFileSync(
        "pnpm",
        ["exec", "convex", "env", ...args, ...deploymentArgs],
        {
          encoding: "utf8",
          input,
          stdio: ["pipe", "pipe", "pipe"],
        },
      ).trim();
    } catch {
      if (attempt === maxRetries) {
        // Convex CLI errors may contain secret values; avoid printing its output.
        throw new Error(
          `Convex env ${args[0]} failed. Check the target deployment and environment-variable permissions.`,
        );
      }
      process.stdout.write(
        `Convex env ${args[0]} attempt ${attempt} failed (deployment may still be provisioning). Retrying in ${delay / 1000}s...\n`,
      );
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 1.5, 5000);
    }
  }
}

const siteHost =
  process.env.APP_URL ??
  (process.env.VERCEL_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : process.env.VERCEL_BRANCH_URL) ??
  process.env.VERCEL_URL;
const siteUrlInput = siteHost
  ? siteHost.startsWith("http")
    ? siteHost
    : `https://${siteHost}`
  : process.env.CI
    ? undefined
    : "http://localhost:3000";

if (!siteUrlInput) {
  throw new Error(
    "Could not infer SITE_URL in CI. Set APP_URL to the public frontend URL.",
  );
}

const parsedUrl = new URL(siteUrlInput);
if (
  !["http:", "https:"].includes(parsedUrl.protocol) ||
  parsedUrl.pathname !== "/" ||
  parsedUrl.search ||
  parsedUrl.hash ||
  parsedUrl.username ||
  parsedUrl.password
) {
  throw new Error("APP_URL must be an http(s) origin without a path.");
}
const siteUrl = parsedUrl.origin;

const names = new Set(
  (await convexEnv(["list", "--names-only"])).split(/\s+/).filter(Boolean),
);

if (!names.has("BETTER_AUTH_SECRET")) {
  await convexEnv(
    ["set", "BETTER_AUTH_SECRET"],
    randomBytes(32).toString("base64"),
  );
  process.stdout.write("Initialized Better Auth secret.\n");
} else {
  process.stdout.write("Better Auth secret already configured.\n");
}

if (!names.has("SITE_URL")) {
  await convexEnv(["set", "SITE_URL"], siteUrl);
  process.stdout.write(`Configured Better Auth site URL: ${siteUrl}\n`);
} else if (
  process.env.APP_URL &&
  siteUrl !== (await convexEnv(["get", "SITE_URL"]))
) {
  // An explicit domain override is intentional; never rotate the auth secret.
  await convexEnv(["set", "SITE_URL"], siteUrl);
  process.stdout.write(`Updated Better Auth site URL: ${siteUrl}\n`);
}

// Email runs in Convex functions, which only see the Convex deployment's
// environment, not Vercel's. Copy the Resend settings from the build
// environment so they can be managed in Vercel. Values are never printed.
for (const name of ["AUTH_RESEND_KEY", "AUTH_RESEND_FROM"]) {
  const value = process.env[name]?.trim();
  if (!value) {
    continue;
  }
  if (!names.has(name) || value !== (await convexEnv(["get", name]))) {
    await convexEnv(["set", name], value);
    process.stdout.write(`Synced ${name} to Convex.\n`);
  }
}

// Migrate any legacy `items.kind = "store"` rows into the `stores` table.
// Idempotent: a fast no-op once all legacy rows have been converted.
execFileSync(
  "pnpm",
  [
    "exec",
    "convex",
    "run",
    "migrations:migrateLegacyStores",
    ...deploymentArgs,
  ],
  { stdio: "inherit" },
);

// Preview deployments start empty: mark them as demo deployments and seed
// two accounts sharing a group (see convex/seed.ts). Their password comes from
// DEMO_PASSWORD in Vercel's Preview environment, so the public repository
// holds none; without it, the preview builds without demo data.
if (previewKey) {
  const demoPassword = process.env.DEMO_PASSWORD?.trim();
  if (!demoPassword) {
    process.stdout.write(
      "DEMO_PASSWORD is not set: skipped the demo accounts. Set it in Vercel's Preview environment.\n",
    );
  } else {
    if (
      !names.has("DEMO_PASSWORD") ||
      demoPassword !== (await convexEnv(["get", "DEMO_PASSWORD"]))
    ) {
      await convexEnv(["set", "DEMO_PASSWORD"], demoPassword);
    }
    if (!names.has("SEED_DEMO_DATA")) {
      await convexEnv(["set", "SEED_DEMO_DATA"], "true");
    }
    execFileSync(
      "pnpm",
      ["exec", "convex", "run", "seed:preview", ...deploymentArgs],
      { stdio: "inherit" },
    );
    process.stdout.write(
      "Seeded demo accounts alice@loicviennois.dev and bob@loicviennois.dev (password: DEMO_PASSWORD).\n",
    );
  }
}
