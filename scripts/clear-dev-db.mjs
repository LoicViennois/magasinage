// Empties every table of the local development deployment (app tables and
// component tables such as Better Auth users and sessions) so local
// development can start fresh. Environment variables and deployed functions
// are kept.
//
// Guards, in order: never in CI, only in an interactive terminal, no deploy
// key or self-hosted URL that could redirect the Convex CLI, only a
// `dev:`, `local:` or `anonymous:` deployment, and the developer must type
// the deployment name to confirm.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";

const DEV_PREFIXES = ["dev:", "local:", "anonymous:"];
// Variables that make the Convex CLI ignore CONVEX_DEPLOYMENT.
const OVERRIDE_VARS = [
  "CONVEX_DEPLOY_KEY",
  "CONVEX_SELF_HOSTED_URL",
  "CONVEX_SELF_HOSTED_ADMIN_KEY",
];

function fail(message) {
  process.stderr.write(`\n✖ ${message}\nNothing was cleared.\n`);
  process.exit(1);
}

function readEnvFile(path) {
  if (!existsSync(path)) return {};
  return Object.fromEntries(
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .map((line) => /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line))
      .filter(Boolean)
      // Unquoted values end at an inline `#` comment, as in dotenv.
      .map(([, key, value]) => [
        key,
        /^(["'])(.*)\1$/.exec(value)?.[2] ?? value.replace(/\s+#.*$/, ""),
      ]),
  );
}

if (process.env.CI) fail("Refusing to run in CI.");
if (!process.stdin.isTTY || !process.stdout.isTTY) {
  fail("Refusing to run without an interactive terminal.");
}

const envLocal = readEnvFile(".env.local");
const envFiles = { ".env.local": envLocal, ".env": readEnvFile(".env") };

for (const name of OVERRIDE_VARS) {
  if (process.env[name]) fail(`${name} is set in the shell environment.`);
  for (const [file, values] of Object.entries(envFiles)) {
    if (values[name]) fail(`${name} is set in ${file}.`);
  }
}

const deployment = process.env.CONVEX_DEPLOYMENT ?? envLocal.CONVEX_DEPLOYMENT;
if (!deployment) {
  fail("No CONVEX_DEPLOYMENT found. Run `pnpm dev` once to create .env.local.");
}
if (!DEV_PREFIXES.some((prefix) => deployment.startsWith(prefix))) {
  fail(
    `CONVEX_DEPLOYMENT is "${deployment}". Only ${DEV_PREFIXES.join(", ")} deployments can be cleared.`,
  );
}
if (
  process.env.CONVEX_DEPLOYMENT &&
  envLocal.CONVEX_DEPLOYMENT &&
  process.env.CONVEX_DEPLOYMENT !== envLocal.CONVEX_DEPLOYMENT
) {
  fail(
    `The shell sets CONVEX_DEPLOYMENT=${process.env.CONVEX_DEPLOYMENT} but .env.local uses ${envLocal.CONVEX_DEPLOYMENT}.`,
  );
}

const [type, name] = deployment.split(":", 2);
const url = envLocal.VITE_CONVEX_URL ?? "(unknown)";
if (type === "dev" && !url.includes(name)) {
  fail(`VITE_CONVEX_URL (${url}) does not belong to ${deployment}.`);
}

// Child CLI calls target exactly the deployment validated above.
const childEnv = { ...process.env, CONVEX_DEPLOYMENT: deployment };
for (const name of OVERRIDE_VARS) delete childEnv[name];
const targetArgs = type === "dev" ? ["--deployment", name] : [];

function convex(args, stdio = "pipe") {
  return execFileSync("pnpm", ["exec", "convex", ...args, ...targetArgs], {
    encoding: "utf8",
    env: childEnv,
    stdio,
  });
}

// Components (including nested ones) own their tables; list them so the
// summary shows everything that will be emptied. The CLI has no listing
// command, but it prints every mounted component when asked for one that does
// not exist.
function listComponents() {
  try {
    convex(["run", "--component", "__list__", "--inline-query", "null"]);
  } catch (error) {
    const output = `${error.stdout ?? ""}${error.stderr ?? ""}`.replace(
      /\x1b\[[0-9;]*m/g,
      "",
    );
    if (output.includes("has no mounted components")) return [];
    if (output.includes("Available components:")) {
      return [...output.matchAll(/^• (\S+)$/gm)].map(([, path]) => path);
    }
    process.stderr.write(output);
  }
  fail("Could not list the deployment's components.");
}
const scopes = [undefined, ...listComponents()];

const tablesByScope = scopes.map((component) => {
  const output = convex(
    component ? ["data", "--component", component] : ["data"],
  );
  return {
    component,
    tables: output.split(/\s+/).filter((table) => /^\w+$/.test(table)),
  };
});

const labelWidth = Math.max(12, ...scopes.map((c) => (c ?? "").length + 2));
process.stdout.write(
  [
    "",
    "⚠  This will permanently delete every document in:",
    "",
    `   ${"Deployment".padEnd(labelWidth)}${deployment}`,
    `   ${"Type".padEnd(labelWidth)}${type}`,
    `   ${"URL".padEnd(labelWidth)}${url}`,
    "",
    ...tablesByScope.map(
      ({ component, tables }) =>
        `   ${(component ?? "app").padEnd(labelWidth)}${tables.join(", ") || "(no tables)"}`,
    ),
    "",
    "Environment variables and deployed functions are kept.",
    "",
  ].join("\n"),
);

const prompt = createInterface({
  input: process.stdin,
  output: process.stdout,
});
const answer = await prompt.question(`Type "${name}" to confirm: `);
prompt.close();
if (answer.trim() !== name) fail("Confirmation did not match.");

// An empty ZIP (end-of-central-directory record only) imported with
// --replace-all empties every table, including component tables.
const tempDir = mkdtempSync(join(tmpdir(), "convex-clear-"));
const emptySnapshot = join(tempDir, "empty.zip");
writeFileSync(
  emptySnapshot,
  Buffer.from([0x50, 0x4b, 0x05, 0x06, ...Array(18).fill(0)]),
);
try {
  convex(["import", "--replace-all", "--yes", emptySnapshot], "inherit");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

process.stdout.write(`\n✔ Cleared ${deployment}.\n`);
