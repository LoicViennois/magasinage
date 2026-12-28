// Runs the Playwright end-to-end suite in parallel on one machine by spinning
// up N completely isolated stacks (convex-local-backend + fake-resend + Vite),
// running N Playwright shards concurrently against them, and merging the blob
// reports into reports/playwright.json.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, homedir, tmpdir, totalmem } from "node:os";
import { join } from "node:path";

// Each isolated stack runs Convex + Vite + Chromium (~1.5-2 GiB peak), so
// scale by both CPUs and RAM (budget ~3 GiB total RAM per shard) and cap at 6.
const GIB = 1024 ** 3;
const DEFAULT_SHARDS = Math.min(
  6,
  Math.max(
    2,
    Math.min(
      Math.floor(availableParallelism() / 2),
      Math.floor(totalmem() / (3 * GIB)),
    ),
  ),
);
const SHARDS = Number(process.env.E2E_SHARDS ?? DEFAULT_SHARDS);
const PROD_PORT = 4101;
const BLOB_DIR = "blob-report";

const children = new Set();
const tempDirs = [];

function findConvexBinary() {
  const cacheHome = process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache");
  const binariesDir = join(cacheHome, "convex", "binaries");
  if (!existsSync(binariesDir)) return null;
  const candidates = readdirSync(binariesDir)
    .map((entry) => join(binariesDir, entry, "convex-local-backend"))
    .filter((bin) => existsSync(bin))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return candidates[0] ?? null;
}

function ensureConvexBinary() {
  let binary = findConvexBinary();
  if (binary) return binary;

  process.stdout.write("Downloading convex-local-backend binary...\n");
  const hadEnvLocal = existsSync(".env.local");
  try {
    execFileSync(
      "pnpm",
      [
        "exec",
        "convex",
        "dev",
        "--once",
        "--typecheck",
        "disable",
        "--codegen",
        "disable",
      ],
      {
        env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" },
        stdio: "inherit",
      },
    );
  } finally {
    if (!hadEnvLocal && existsSync(".env.local")) {
      unlinkSync(".env.local");
    }
  }
  binary = findConvexBinary();
  if (!binary) {
    throw new Error(
      "Could not locate convex-local-backend binary after download.",
    );
  }
  return binary;
}

function spawnManaged(command, args, options = {}) {
  const child = spawn(command, args, {
    stdio: process.env.E2E_DEBUG ? "inherit" : "ignore",
    ...options,
  });
  children.add(child);
  child.on("exit", () => children.delete(child));
  return child;
}

function runAsync(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      ...options,
    });
    children.add(child);
    child.on("error", (err) => {
      children.delete(child);
      reject(err);
    });
    child.on("exit", (code, signal) => {
      children.delete(child);
      resolve(code ?? (signal ? 1 : 0));
    });
  });
}

async function waitForUrl(url, label, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${label} at ${url}`);
}

function cleanup() {
  for (const child of children) {
    try {
      child.kill("SIGTERM");
    } catch {
      // Already exited.
    }
  }
  for (const dir of tempDirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup.
    }
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    cleanup();
    process.exit(130);
  });
}

async function startStack(index, binary) {
  const offset = (index - 1) * 10;
  const convexPort = 4210 + offset;
  const convexSitePort = 4211 + offset;
  const appPort = 4100 + offset;
  const fakeResendPort = 4300 + index;

  const dir = mkdtempSync(join(tmpdir(), `magasinage-e2e-${index}-`));
  tempDirs.push(dir);

  const instanceName = `e2e-shard-${index}`;
  const secret = randomBytes(32).toString("hex");
  const adminKey = execFileSync(
    binary,
    [
      "keygen",
      "admin-key",
      "--instance-name",
      instanceName,
      "--instance-secret",
      secret,
    ],
    { encoding: "utf8" },
  ).trim();

  const convexUrl = `http://127.0.0.1:${convexPort}`;
  const convexSiteUrl = `http://127.0.0.1:${convexSitePort}`;
  const envFile = join(dir, "convex.env");
  writeFileSync(
    envFile,
    `CONVEX_SELF_HOSTED_URL=${convexUrl}\nCONVEX_SELF_HOSTED_ADMIN_KEY=${adminKey}\n`,
  );

  spawnManaged(binary, [
    "--port",
    String(convexPort),
    "--site-proxy-port",
    String(convexSitePort),
    "--instance-name",
    instanceName,
    "--instance-secret",
    secret,
    "--local-storage",
    join(dir, "storage"),
    join(dir, "db.sqlite3"),
  ]);

  spawnManaged("node", ["scripts/fake-resend.mjs"], {
    env: { ...process.env, FAKE_RESEND_PORT: String(fakeResendPort) },
  });

  await Promise.all([
    waitForUrl(`${convexUrl}/version`, `convex-${index}`),
    waitForUrl(
      `http://127.0.0.1:${fakeResendPort}/health`,
      `fake-resend-${index}`,
    ),
  ]);

  const deployCode = await runAsync(
    "pnpm",
    [
      "exec",
      "convex",
      "deploy",
      "--env-file",
      envFile,
      "--yes",
      "--typecheck",
      "disable",
      "--codegen",
      "disable",
    ],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  if (deployCode !== 0) {
    throw new Error(`convex deploy failed for stack ${index}`);
  }

  const stackEnv = {
    ...process.env,
    // The tests send their own client IP (x-forwarded-for, for the rate
    // limiter), which Nitro's dev server takes for another device and blocks.
    NITRO_DEV_ACCESS_CONTROL: "false",
    CONVEX_ENV_FILE: envFile,
    VITE_CACHE_DIR: join(dir, "vite-cache"),
    VITE_CONVEX_URL: convexUrl,
    VITE_CONVEX_SITE_URL: convexSiteUrl,
    APP_URL: `http://localhost:${appPort}`,
    FAKE_RESEND_PORT: String(fakeResendPort),
  };

  const authCode = await runAsync("node", ["scripts/setup-auth.mjs"], {
    env: stackEnv,
    stdio: ["ignore", "ignore", "inherit"],
  });
  if (authCode !== 0) {
    throw new Error(`setup-auth failed for stack ${index}`);
  }

  const emailCode = await runAsync("node", ["scripts/e2e-email.mjs"], {
    env: stackEnv,
    stdio: ["ignore", "ignore", "inherit"],
  });
  if (emailCode !== 0) {
    throw new Error(`e2e-email failed for stack ${index}`);
  }

  spawnManaged(
    "pnpm",
    ["exec", "vite", "dev", "--port", String(appPort), "--strictPort"],
    { env: stackEnv },
  );

  const waits = [
    waitForUrl(`http://localhost:${appPort}/login`, `vite-${index}`),
  ];

  if (index === 1) {
    spawnManaged("node", [".output/server/index.mjs"], {
      env: { ...stackEnv, PORT: String(PROD_PORT) },
    });
    waits.push(
      waitForUrl(`http://localhost:${PROD_PORT}/login`, "prod-server"),
    );
  }

  await Promise.all(waits);
  process.stdout.write(
    `Stack ${index}/${SHARDS} ready (app :${appPort}, convex :${convexPort}, resend :${fakeResendPort})\n`,
  );

  return { index, appPort, fakeResendPort, convexUrl, convexSiteUrl };
}

async function main() {
  rmSync(BLOB_DIR, { recursive: true, force: true });
  mkdirSync(BLOB_DIR, { recursive: true });
  mkdirSync("reports", { recursive: true });

  const binary = ensureConvexBinary();

  process.stdout.write("Building production server once for PWA tests...\n");
  const buildCode = await runAsync("pnpm", ["run", "build"], {
    env: {
      ...process.env,
      VITE_CONVEX_URL: "http://127.0.0.1:4210",
      VITE_CONVEX_SITE_URL: "http://127.0.0.1:4211",
      // Never measured, even from a shell set up like production.
      VERCEL_ENV: "",
    },
  });
  if (buildCode !== 0) {
    throw new Error("Production build failed");
  }

  process.stdout.write(`Starting ${SHARDS} isolated Convex + Vite stacks...\n`);
  const stacks = await Promise.all(
    Array.from({ length: SHARDS }, (_, i) => startStack(i + 1, binary)),
  );

  process.stdout.write(`Running ${SHARDS} Playwright shards in parallel...\n`);
  // The PWA tests sign in on the production server, which only talks to the
  // first stack's backend (the build points to it): they run there, after
  // that stack's shard, instead of in any shard.
  const runPlaywright = (stack, args, report) =>
    runAsync("pnpm", ["exec", "playwright", "test", "--workers=1", ...args], {
      env: {
        ...process.env,
        E2E_EXTERNAL_SERVERS: "1",
        E2E_PORT: String(stack.appPort),
        E2E_PROD_PORT: String(PROD_PORT),
        FAKE_RESEND_PORT: String(stack.fakeResendPort),
        E2E_ADMIN_STATE: `e2e/.auth/admin-${stack.index}.json`,
        PLAYWRIGHT_BLOB_OUTPUT_FILE: join(BLOB_DIR, `report-${report}.zip`),
      },
    });
  const exitCodes = (
    await Promise.all(
      stacks.map(async (stack) => {
        const shard = await runPlaywright(
          stack,
          [
            "--project=mobile",
            `--shard=${stack.index}/${SHARDS}`,
            `--output=test-results/shard-${stack.index}`,
          ],
          stack.index,
        );
        if (stack.index !== 1) {
          return [shard];
        }
        const pwa = await runPlaywright(
          stack,
          ["--project=pwa", "--output=test-results/pwa"],
          "pwa",
        );
        return [shard, pwa];
      }),
    )
  ).flat();

  const mergeCode = await runAsync(
    "pnpm",
    ["exec", "playwright", "merge-reports", "--reporter", "json", BLOB_DIR],
    {
      env: {
        ...process.env,
        PLAYWRIGHT_JSON_OUTPUT_NAME: "reports/playwright.json",
      },
    },
  );
  if (mergeCode !== 0) {
    throw new Error("Merging Playwright blob reports failed");
  }

  const failed = exitCodes.some((code) => code !== 0);
  if (failed) {
    process.stderr.write(
      `One or more shards failed: [${exitCodes.join(", ")}]\n`,
    );
    process.exitCode = 1;
    return;
  }
  process.exitCode = await runAsync("pnpm", ["run", "specs:reach"]);
}

try {
  await main();
} finally {
  cleanup();
}
