/// <reference types="node" />
// Builds the pull request comment: the compliance matrix, the failing
// requirements with their errors, the new or changed requirements, and the
// verdicts on modified tests.
//
// Reads reports/specs-check.json, reports/vitest.json, reports/playwright.json
// and, when present, reports/test-guard.json, reports/bugfix-proof.json and
// reports/reach.json.
// Writes reports/comment.md. Env: RUN_URL (link to the workflow run).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { TAG, testKinds } from "./lib.ts";
import type { CheckResult } from "./check.ts";
import type { GuardResult } from "./guard.ts";
import type { ProofResult } from "./proof.ts";
import type { ReachResult } from "./reach.ts";

export const MARKER = "<!-- spec-report -->";

export type TestRun = {
  runner: "vitest" | "playwright";
  file: string;
  title: string;
  ids: Array<string>;
  status: "passed" | "failed" | "skipped";
  error?: string;
};

type VitestJson = {
  testResults?: Array<{
    name: string;
    assertionResults: Array<{
      title: string;
      status: string;
      failureMessages?: Array<string>;
    }>;
  }>;
};

type PlaywrightSuite = {
  specs?: Array<{
    title: string;
    file: string;
    tags?: Array<string>;
    tests: Array<{
      status: string;
      results: Array<{ status: string; error?: { message?: string } }>;
    }>;
  }>;
  suites?: Array<PlaywrightSuite>;
};

const cleanTitle = (title: string) =>
  title.replace(TAG, "").replace(/\s+/g, " ").trim();
const idsOf = (text: string) => [...text.matchAll(TAG)].map((m) => m[1]);
const ANSI_COLOR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
const stripAnsi = (text: string) => text.replace(ANSI_COLOR, "");

export function vitestRuns(json: VitestJson, root: string): Array<TestRun> {
  return (json.testResults ?? []).flatMap((file) =>
    file.assertionResults.map((test) => ({
      runner: "vitest" as const,
      file: file.name.startsWith(root)
        ? file.name.slice(root.length + 1)
        : file.name,
      title: test.title,
      ids: idsOf(test.title),
      status:
        test.status === "passed"
          ? ("passed" as const)
          : test.status === "failed"
            ? ("failed" as const)
            : ("skipped" as const),
      error: test.failureMessages?.[0],
    })),
  );
}

export function playwrightRuns(json: { suites?: Array<PlaywrightSuite> }) {
  const runs: Array<TestRun> = [];
  const visit = (suite: PlaywrightSuite) => {
    for (const spec of suite.specs ?? []) {
      const tags = (spec.tags ?? []).map((t) => `@${t.replace(/^@/, "")}`);
      for (const test of spec.tests) {
        runs.push({
          runner: "playwright",
          file: `e2e/${spec.file}`,
          title: spec.title,
          ids: [...new Set([...idsOf(spec.title), ...idsOf(tags.join(" "))])],
          status:
            test.status === "expected" || test.status === "flaky"
              ? "passed"
              : test.status === "skipped"
                ? "skipped"
                : "failed",
          error: test.results.at(-1)?.error?.message,
        });
      }
    }
    for (const child of suite.suites ?? []) visit(child);
  };
  for (const suite of json.suites ?? []) visit(suite);
  return runs;
}

type Status = "ok" | "okNoE2e" | "ko" | "untested" | "notrun" | "obsolete";
const LABEL: Record<Status, string> = {
  ok: "✅ compliant",
  okNoE2e: "☑️ compliant, no e2e",
  ko: "❌ failing",
  untested: "⚠️ untested",
  notrun: "⏸️ not run",
  obsolete: "🪦 obsolete",
};

export function buildReport(input: {
  check: CheckResult;
  runs: Array<TestRun>;
  guard?: GuardResult;
  proof?: ProofResult;
  reach?: ReachResult;
  runUrl?: string;
}): string {
  const { check, runs, guard, proof, reach } = input;
  const lines: Array<string> = [MARKER, "## Spec compliance", ""];

  const rows = check.requirements.map((requirement) => {
    const tests = runs.filter((run) => run.ids.includes(requirement.id));
    let status: Status;
    if (requirement.obsolete) status = "obsolete";
    else if (requirement.tests.length === 0) status = "untested";
    else if (tests.some((t) => t.status === "failed")) status = "ko";
    else if (
      tests.some((t) => t.status === "passed" && t.runner === "playwright")
    )
      status = "ok";
    else if (tests.some((t) => t.status === "passed")) status = "okNoE2e";
    else status = "notrun";
    return { ...requirement, runs: tests, status };
  });
  const count = (status: Status) =>
    rows.filter((row) => row.status === status).length;
  lines.push(
    [
      `✅ **${count("ok")}** compliant`,
      count("okNoE2e") > 0
        ? `☑️ **${count("okNoE2e")}** compliant, no e2e`
        : "",
      `❌ **${count("ko")}** failing`,
      `⚠️ **${count("untested")}** untested`,
      count("notrun") > 0 ? `⏸️ **${count("notrun")}** not run` : "",
      count("obsolete") > 0 ? `🪦 ${count("obsolete")} obsolete` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    "",
  );

  const failing = rows.filter((row) => row.status === "ko");
  if (failing.length > 0) {
    lines.push(
      "### ❌ Failing",
      "",
      "| ID | Requirement | Type |",
      "| --- | --- | --- |",
      ...failing.map(
        (row) => `| ${row.id} | ${row.title} | ${testKinds(row.tests)} |`,
      ),
      "",
    );
    const failedRuns = runs.filter(
      (run) => run.status === "failed" && run.ids.length > 0,
    );
    for (const run of failedRuns) {
      lines.push(
        `**${cleanTitle(run.title)}** · ${run.ids.join(", ")} · \`${run.file}\``,
        "",
      );
      if (run.error) {
        const error = stripAnsi(run.error).split("\n").slice(0, 8);
        lines.push("```", ...error, "```", "");
      }
    }
  }

  const changed = rows.filter((row) => row.changed && row.status !== "ko");
  if (changed.length > 0) {
    lines.push(
      "### 🆕 New or changed in this PR",
      "",
      "| ID | Requirement | Type | Status |",
      "| --- | --- | --- | --- |",
      ...changed.map(
        (row) =>
          `| ${row.id} | ${row.title} | ${testKinds(row.tests)} | ${LABEL[row.status]} |`,
      ),
      "",
    );
  }

  if (guard && guard.changes.length > 0) {
    lines.push(
      "### 🛡️ Protected tests changed",
      "",
      "| Requirement | Test | Change | Reason | Verdict |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const change of guard.changes) {
      const icon = { ok: "✅", pending: "⏳", refused: "❌" }[change.verdict];
      let verdict = `${icon} ${change.message}`;
      const proven = proof?.find((p) => p.title === change.title);
      if (change.reason === "bugfix" && proven) {
        verdict = `${proven.proven ? "✅" : "❌"} ${proven.message}`;
      }
      lines.push(
        `| ${change.ids.join(" ")} | ${change.title} | ${change.kind} | ${change.reason ?? "—"} | ${verdict} |`,
      );
    }
    lines.push("");
  }

  if (reach && (reach.missing.length > 0 || reach.errors.length > 0)) {
    lines.push("### 📱 Not reached from the app", "");
    for (const name of reach.missing) {
      lines.push(`- ❌ \`${name}\`: no end-to-end test does it on screen`);
    }
    for (const error of reach.errors) lines.push(`- ❌ ${error}`);
    lines.push("");
  }

  if (check.errors.length > 0) {
    lines.push("### 🔗 Traceability", "");
    for (const error of check.errors) lines.push(`- ❌ ${error}`);
    lines.push("");
  }

  const active = rows.filter((row) => row.status !== "obsolete");
  const retired = rows.filter((row) => row.status === "obsolete");
  lines.push(
    `<details><summary>Full matrix (${active.length} requirements)</summary>`,
    "",
    "| ID | Requirement | Tests | Type | Status |",
    "| --- | --- | --- | --- | --- |",
    ...active.map(
      (row) =>
        `| ${row.id} | ${row.title} | ${row.tests.length} | ${testKinds(row.tests)} | ${LABEL[row.status]} |`,
    ),
    "",
    "</details>",
  );
  const noE2e = active.filter((row) => row.noE2eReason);
  if (noE2e.length > 0) {
    lines.push(
      "",
      `<details><summary>☑️ Verified without an end-to-end test (${noE2e.length})</summary>`,
      "",
      ...noE2e.map((row) => `- ${row.id} — ${row.title}: ${row.noE2eReason}`),
      "",
      "</details>",
    );
  }
  if (retired.length > 0) {
    lines.push(
      "",
      `<details><summary>🪦 Obsolete requirements (${retired.length})</summary>`,
      "",
      ...retired.map((row) => `- ${row.id} — ${row.title}`),
      "",
      "</details>",
    );
  }
  if (input.runUrl) lines.push("", `[Run details](${input.runUrl})`);
  return `${lines.join("\n")}\n`;
}

function readJson<T>(path: string): T | undefined {
  return existsSync(path)
    ? (JSON.parse(readFileSync(path, "utf8")) as T)
    : undefined;
}

if (import.meta.main) {
  const check = readJson<CheckResult>("reports/specs-check.json");
  if (!check) {
    console.error("reports/specs-check.json is missing: run pnpm specs:check.");
    process.exit(1);
  }
  const markdown = buildReport({
    check,
    runs: [
      ...vitestRuns(
        readJson<VitestJson>("reports/vitest.json") ?? {},
        process.cwd(),
      ),
      ...playwrightRuns(readJson("reports/playwright.json") ?? {}),
    ],
    guard: readJson<GuardResult>("reports/test-guard.json"),
    proof: readJson<ProofResult>("reports/bugfix-proof.json"),
    reach: readJson<ReachResult>("reports/reach.json"),
    runUrl: process.env.RUN_URL,
  });
  writeFileSync("reports/comment.md", markdown);
  console.log(markdown);
}
