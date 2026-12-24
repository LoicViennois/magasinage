/// <reference types="node" />
// Reach check: every public Convex mutation or action is done from the app's
// screens by at least one end-to-end test. The tests note the calls their
// pages make and the server accepts (e2e/helpers.ts), so a function that no
// screen offers, or that no test tries, fails here.
//
// A function that nobody triggers from a screen says why in its JSDoc:
// `@noscreen <reason>`.
//
// Usage: pnpm specs:reach, after a full end-to-end run. Reads
// reports/playwright.json, writes reports/reach.json.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";

/** Annotation type under which a test lists the functions its pages called. */
export const CALL_ANNOTATION = "convex-call";

export type WriteFunction = {
  /** As Convex names it, e.g. "groups:rename". */
  name: string;
  /** Why no screen triggers it. */
  noScreen?: string;
};

export type ReachResult = {
  reached: Array<string>;
  missing: Array<string>;
  noScreen: Array<{ name: string; reason: string }>;
  errors: Array<string>;
};

const EXPORT =
  /(?:\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*)?^export const (\w+) = (\w+)\(/gm;
const PUBLIC_WRITE = /^(?!internal)\w*(?:mutation|action)$/i;

/** The public mutations and actions a Convex module exports. */
export function writeFunctions(
  source: string,
  module: string,
): Array<WriteFunction> {
  return [...source.matchAll(EXPORT)]
    .filter(([, , , builder]) => PUBLIC_WRITE.test(builder))
    .map(([, doc, name]) => ({
      name: `${module}:${name}`,
      noScreen: /@noscreen[ \t]+(\S[\s\S]*)/
        .exec(doc)?.[1]
        .replace(/\n\s*\*/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    }));
}

type Suite = {
  specs?: Array<{
    tests: Array<{
      status: string;
      annotations?: Array<{ type: string; description?: string }>;
    }>;
  }>;
  suites?: Array<Suite>;
};

/** Functions called in the end-to-end tests that passed. */
export function calledFunctions(json: { suites?: Array<Suite> }): Set<string> {
  const called = new Set<string>();
  const visit = (suite: Suite) => {
    for (const { tests } of suite.specs ?? []) {
      for (const test of tests) {
        if (test.status !== "expected" && test.status !== "flaky") continue;
        for (const { type, description } of test.annotations ?? []) {
          if (type === CALL_ANNOTATION && description) called.add(description);
        }
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  };
  for (const suite of json.suites ?? []) visit(suite);
  return called;
}

export function reach(
  functions: Array<WriteFunction>,
  called: Set<string>,
): ReachResult {
  const result: ReachResult = {
    reached: [],
    missing: [],
    noScreen: [],
    errors: [],
  };
  if (functions.length === 0) {
    result.errors.push("No public mutation found in convex/.");
  }
  for (const { name, noScreen } of functions) {
    if (noScreen) result.noScreen.push({ name, reason: noScreen });
    else if (called.has(name)) result.reached.push(name);
    else result.missing.push(name);
  }
  return result;
}

if (import.meta.main) {
  const report = "reports/playwright.json";
  if (!existsSync(report)) {
    console.error(`${report} is missing: run pnpm test:e2e:parallel.`);
    process.exit(1);
  }
  const functions = readdirSync("convex")
    .filter((file) => /^\w+\.ts$/.test(file))
    .sort()
    .flatMap((file) =>
      writeFunctions(
        readFileSync(`convex/${file}`, "utf8"),
        file.replace(/\.ts$/, ""),
      ),
    );
  const result = reach(
    functions,
    calledFunctions(JSON.parse(readFileSync(report, "utf8")) as Suite),
  );
  mkdirSync("reports", { recursive: true });
  writeFileSync("reports/reach.json", JSON.stringify(result, null, 2));

  console.log(
    `${result.reached.length} of ${functions.length} public mutations done from the app's screens.`,
  );
  for (const { name, reason } of result.noScreen) {
    console.log(`  ⚙️  ${name}: no screen, ${reason}`);
  }
  for (const name of result.missing) {
    console.error(
      `  ❌ ${name}: no end-to-end test does it on screen. Add the screen or the test, or write "@noscreen <reason>" in its JSDoc.`,
    );
  }
  for (const error of result.errors) console.error(`  ❌ ${error}`);
  process.exitCode =
    result.missing.length > 0 || result.errors.length > 0 ? 1 : 0;
}
