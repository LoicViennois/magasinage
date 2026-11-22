/// <reference types="node" />
// Bug fix proof: runs the tests declared "bugfix" against the base code
// (with the new test files copied in). Each must fail there on an
// assertion, which shows the test catches the bug the branch fixes. A
// failure for another reason (a file that does not load, a function that
// does not exist yet, a timeout, an error thrown outside expect) proves
// nothing, so it is refused.
// Usage, from a checkout of the base: node proof.ts <guard.json> <out.json>
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import type { GuardResult } from "./guard.ts";

export type Proof = {
  file: string;
  title: string;
  /** The test fails on the base branch on an assertion. */
  proven: boolean;
  message: string;
};
export type ProofResult = Array<Proof>;

type Outcome = Omit<Proof, "file" | "title">;

const ANSI_COLOR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const firstLine = (text: string) =>
  text.replace(ANSI_COLOR, "").trim().split("\n")[0];

const NOT_RUN: Outcome = {
  proven: false,
  message: "The test did not run on the base branch: check its title.",
};
const PASSED: Outcome = {
  proven: false,
  message: "Already passes on the base branch: it does not prove the fix.",
};
const ASSERTION = (error: string): Outcome => ({
  proven: true,
  message: `Fails on the base branch on an assertion: ${error}`,
});
const OTHER = (error: string): Outcome => ({
  proven: false,
  message: `Fails on the base branch, but not on an assertion: ${error}`,
});

// Vitest: expect(...) throws AssertionError; .resolves and .rejects throw
// "promise rejected/resolved ... instead of resolving/rejecting".
const VITEST_ASSERTION =
  /^(AssertionError|Error: promise (rejected|resolved) .* instead of (resolving|rejecting))/;

type VitestJson = {
  testResults?: Array<{
    status: string;
    message?: string;
    assertionResults: Array<{
      title: string;
      status: string;
      failureMessages?: Array<string>;
    }>;
  }>;
};

/**
 * The test titles a declared title stands for: a table-driven title
 * ("splits $amount", "splits %s") stands for one test per row.
 */
export function titlePattern(title: string): RegExp {
  const pattern = escapeRegExp(title).replace(
    /\\\$\w+(?:\\\.\w+)*|%[sdifjoc#%]/g,
    ".*",
  );
  return new RegExp(`^${pattern}$`);
}

export function vitestOutcome(json: VitestJson, title: string): Outcome {
  const files = json.testResults ?? [];
  const broken = files.find((f) => f.message);
  if (broken?.message) {
    return OTHER(`the file does not load: ${firstLine(broken.message)}`);
  }
  const pattern = titlePattern(title);
  const tests = files
    .flatMap((f) => f.assertionResults)
    .filter((t) => pattern.test(t.title) && t.status !== "skipped");
  if (tests.length === 0) return NOT_RUN;
  // For a table, one failing row is enough, as long as every failure is
  // an assertion.
  const errors = tests
    .filter((t) => t.status === "failed")
    .map((t) => firstLine(t.failureMessages?.[0] ?? "unknown error"));
  if (errors.length === 0) return PASSED;
  const other = errors.find((error) => !VITEST_ASSERTION.test(error));
  return other ? OTHER(other) : ASSERTION(errors[0]);
}

// Playwright: a failed expect reads "Error: expect(...)"; a locator action
// that times out reads "TimeoutError: locator.click: ...".
const PLAYWRIGHT_ASSERTION = /^Error: expect[.(]/;

type PlaywrightSuite = {
  specs?: Array<{
    title: string;
    tests: Array<{
      results: Array<{ status: string; error?: { message?: string } }>;
    }>;
  }>;
  suites?: Array<PlaywrightSuite>;
};

export function playwrightOutcome(
  json: {
    suites?: Array<PlaywrightSuite>;
    errors?: Array<{ message?: string }>;
  },
  title: string,
): Outcome {
  const loadError = json.errors?.[0]?.message;
  if (loadError) {
    return OTHER(`the file does not load: ${firstLine(loadError)}`);
  }
  const specs: NonNullable<PlaywrightSuite["specs"]> = [];
  const visit = (suite: PlaywrightSuite) => {
    specs.push(...(suite.specs ?? []));
    (suite.suites ?? []).forEach(visit);
  };
  (json.suites ?? []).forEach(visit);
  // The last attempt counts: CI retries a failed test once.
  const result = specs
    .find((s) => s.title === title)
    ?.tests.at(-1)
    ?.results.at(-1);
  if (!result || result.status === "skipped") return NOT_RUN;
  if (result.status === "passed") return PASSED;
  const error = firstLine(result.error?.message ?? result.status);
  if (result.status === "timedOut") return OTHER(error);
  return PLAYWRIGHT_ASSERTION.test(error) ? ASSERTION(error) : OTHER(error);
}

function readJson(path: string): unknown {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
}

function prove(file: string, title: string): Outcome {
  // Unanchored: runners match the full name, describe blocks included.
  const filter = titlePattern(title).source.slice(1, -1);
  if (file.startsWith("e2e/")) {
    // playwright.config.ts writes reports/playwright.json on CI.
    const report = "reports/playwright.json";
    rmSync(report, { force: true });
    const args = ["exec", "playwright", "test", file, "--grep", filter];
    console.log(`▶ pnpm ${args.join(" ")}`);
    spawnSync("pnpm", args, { stdio: "inherit" });
    return playwrightOutcome(readJson(report) as never, title);
  }
  const report = "reports/proof-vitest.json";
  rmSync(report, { force: true });
  const args = [
    ...["exec", "vitest", "run", file, "-t", filter, "--passWithNoTests"],
    ...["--reporter=default", "--reporter=json", `--outputFile.json=${report}`],
  ];
  console.log(`▶ pnpm ${args.join(" ")}`);
  spawnSync("pnpm", args, { stdio: "inherit" });
  return vitestOutcome(readJson(report) as never, title);
}

if (import.meta.main) {
  const [guardPath, outPath] = process.argv.slice(2);
  const guard = JSON.parse(readFileSync(guardPath, "utf8")) as GuardResult;
  const results: ProofResult = guard.bugfix.map(({ file, title }) => {
    const outcome = prove(file, title);
    console.log(
      `${outcome.proven ? "✅" : "❌"} "${title}": ${outcome.message}`,
    );
    return { file, title, ...outcome };
  });
  writeFileSync(outPath, JSON.stringify(results, null, 2));
  process.exitCode = results.every((r) => r.proven) ? 0 : 1;
}
