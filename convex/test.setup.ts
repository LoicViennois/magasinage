/// <reference types="vite/client" />
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import type { UserKind } from "./lib/profiles";
import schema from "./schema";

// The Better Auth component is not loaded: tests create `users` rows
// directly and authenticate with an identity whose subject is the authId.
export const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./betterAuth/**",
]);

declare module "vitest" {
  // Decision tables from specs/, provided by scripts/specs/vitest-setup.ts.
  export interface ProvidedContext {
    specTables: Record<string, Array<Record<string, string>>>;
  }
}

export function setup() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}

export type TestConvex = ReturnType<typeof setup>;

export async function createUser(
  t: TestConvex,
  name: string,
  kind: UserKind = "user",
) {
  const authId = `auth-${name.toLowerCase()}`;
  const userId = await t.run(async (ctx) =>
    ctx.db.insert("users", {
      authId,
      name,
      email: `${name.toLowerCase()}@example.com`,
      kind,
    }),
  );
  return { userId, authId, as: t.withIdentity({ subject: authId, name }) };
}
