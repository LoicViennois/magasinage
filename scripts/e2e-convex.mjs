// Starts the anonymous local Convex backend used by the end-to-end tests.
// `convex dev` writes the deployment it uses to .env.local, so this script
// refuses to run when .env.local points to another deployment, rather than
// silently replacing a developer's configuration.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

if (existsSync(".env.local")) {
  const deployment = /^CONVEX_DEPLOYMENT=(.*)$/m
    .exec(readFileSync(".env.local", "utf8"))?.[1]
    ?.trim();
  if (deployment && !deployment.startsWith("anonymous:")) {
    process.stderr.write(
      `End-to-end tests need the anonymous local backend, but .env.local uses ${deployment}.\n` +
        "Move .env.local aside while running `pnpm test:e2e` (or rely on CI), then restore it.\n",
    );
    process.exit(1);
  }
}

const child = spawn("pnpm", ["exec", "convex", "dev"], {
  env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" },
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code) => process.exit(code ?? 0));
