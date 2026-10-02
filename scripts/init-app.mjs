// Turns a fresh copy of the template into a named app.
//
//   pnpm run init:app --name "Tricount maison" --repo me/tricount \
//     [--short-name Tricount] [--description "…"] [--locale fr|en] \
//     [--theme-color "#0f766e"]
//
// It rewrites src/config.ts, the Better Auth app name, package.json and
// the README deploy button. Run it once, review the diff, then commit.
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    name: { type: "string" },
    "short-name": { type: "string" },
    description: { type: "string" },
    locale: { type: "string" },
    "theme-color": { type: "string" },
    repo: { type: "string" },
  },
});

if (!values.name) {
  process.stderr.write(
    'Usage: pnpm run init:app --name "My app" [--repo owner/name] [--short-name …] [--description …] [--locale fr|en] [--theme-color "#rrggbb"]\n',
  );
  process.exit(1);
}
if (values.locale && !["fr", "en"].includes(values.locale)) {
  throw new Error(
    "--locale must be fr or en (add a dictionary in src/i18n for more).",
  );
}
if (values["theme-color"] && !/^#[0-9a-f]{6}$/i.test(values["theme-color"])) {
  throw new Error("--theme-color must look like #0f766e.");
}
if (values.repo && !/^[\w.-]+\/[\w.-]+$/.test(values.repo)) {
  throw new Error("--repo must look like owner/name.");
}

const name = values.name.trim();
const slug =
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "app";

async function edit(file, transform) {
  const path = new URL(`../${file}`, import.meta.url);
  const before = await readFile(path, "utf8");
  const after = transform(before);
  if (after === before) {
    process.stdout.write(`unchanged  ${file}\n`);
    return;
  }
  await writeFile(path, after);
  process.stdout.write(`updated    ${file}\n`);
}

const setConfig = (source, key, value) =>
  source.replace(
    new RegExp(`(\\n  ${key}: )"[^"\\n]*"`),
    `$1${JSON.stringify(value)}`,
  );

await edit("src/config.ts", (source) => {
  let next = setConfig(source, "name", name);
  next = setConfig(
    next,
    "shortName",
    values["short-name"] ?? name.slice(0, 12),
  );
  if (values.description) {
    next = setConfig(next, "description", values.description);
  }
  if (values["theme-color"]) {
    next = setConfig(next, "themeColor", values["theme-color"]);
  }
  if (values.locale) {
    next = next.replace(/(\n  locale: )"[a-z]+"/, `$1"${values.locale}"`);
  }
  return next;
});

await edit("convex/betterAuth/auth.ts", (source) =>
  source.replace(/appName: "[^"]*"/, `appName: ${JSON.stringify(name)}`),
);

await edit("package.json", (source) =>
  source.replace(/^  "name": "[^"]*"/m, `  "name": "${slug}"`),
);

if (values.repo) {
  await edit("README.md", (source) =>
    source.replace(
      /repository-url=[^&]*&project-name=[^&]*&repository-name=[^&]*/,
      `repository-url=${encodeURIComponent(`https://github.com/${values.repo}`)}&project-name=${slug}&repository-name=${slug}`,
    ),
  );
}

process.stdout.write(
  "\nNext: replace public/icon.svg, run `pnpm run icons`, then `pnpm dev`.\n",
);
