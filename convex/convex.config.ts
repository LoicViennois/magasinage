import { defineApp } from "convex/server";
import { v } from "convex/values";
import rateLimiter from "@convex-dev/rate-limiter/convex.config";
import betterAuth from "./betterAuth/convex.config";

// Every environment variable the backend reads is declared here and read
// through the typed `env` export of `./_generated/server`.
const app = defineApp({
  env: {
    // Managed by `pnpm run auth:setup`. Optional so the very first
    // `convex deploy` succeeds before the setup script has run.
    BETTER_AUTH_SECRET: v.optional(v.string()),
    SITE_URL: v.optional(v.string()),
    // Set to "true" on preview deployments only; enables seed:preview.
    SEED_DEMO_DATA: v.optional(v.string()),
    // Password of the demo accounts seeded on previews. Kept out of the
    // repository: set it in Vercel's Preview environment.
    DEMO_PASSWORD: v.optional(v.string()),
    AUTH_RESEND_KEY: v.optional(v.string()),
    AUTH_RESEND_FROM: v.optional(v.string()),
    // Tests only: sends email to a fake Resend server instead of the real
    // API (see scripts/fake-resend.mjs). Never set it in production.
    AUTH_RESEND_URL: v.optional(v.string()),
    // Tests only: multiplies every app rate limit, so the end-to-end suite,
    // which runs as one admin, is not throttled. Never set it in production.
    RATE_LIMIT_SCALE: v.optional(v.string()),
  },
});

app.use(betterAuth);
app.use(rateLimiter);

export default app;
