import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import type { RateLimitConfig } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";
import type { MutationCtx } from "../_generated/server";
import { appError } from "./errors";

// Per-user limits for app mutations. Better Auth limits its own endpoints
// separately (see betterAuth/auth.ts). Add a named limit here and call
// `enforceRateLimit` at the top of any mutation that can be abused.
const limits = {
  createGroup: { kind: "token bucket", rate: 30, period: HOUR, capacity: 10 },
  createInvitation: {
    kind: "token bucket",
    rate: 20,
    period: HOUR,
    capacity: 5,
  },
  acceptInvitation: {
    kind: "token bucket",
    rate: 10,
    period: MINUTE,
    capacity: 5,
  },
  write: { kind: "token bucket", rate: 120, period: MINUTE, capacity: 30 },
} satisfies Record<string, RateLimitConfig>;

export type RateLimitName = keyof typeof limits;

export const rateLimiter = new RateLimiter(components.rateLimiter, limits);

export async function enforceRateLimit(
  ctx: MutationCtx,
  name: RateLimitName,
  key: string,
) {
  const { ok, retryAfter } = await rateLimiter.limit(ctx, name, { key });
  if (!ok) {
    const seconds = Math.ceil(retryAfter / 1000);
    throw appError(
      "RATE_LIMITED",
      `Too many requests. Try again in ${seconds} seconds.`,
    );
  }
}
