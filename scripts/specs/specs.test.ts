// @vitest-environment node
import { describe, expect, test } from "vitest";
import { judge, parseDeclarations } from "./guard.ts";
import {
  LEXICON_FILE,
  checkLexicon,
  checkMentions,
  parseLexicon,
} from "./lexicon.ts";
import {
  changedRequirements,
  decisionTable,
  parseSpecText,
  parseTests,
  testKinds,
} from "./lib.ts";
import { playwrightOutcome, titlePattern, vitestOutcome } from "./proof.ts";
import { buildReport } from "./report.ts";
import { missingE2e } from "./check.ts";
import type { CheckResult } from "./check.ts";
import { calledFunctions, reach, writeFunctions } from "./reach.ts";

const SPEC = `# Dépenses

## EXP-001 — Ajouter une dépense

Un membre ajoute une dépense.

## EXP-002 — Répartition

| Montant | Parts       |
| ------- | ----------- |
| 100.00  | \`33.34\` |
| 0.01    | 0.01        |

## EXP-003 — Rembourser

Statut : non testé

## EXP-004 — Exporter en CSV

Statut : obsolète depuis le 2026-11-17. Remplacée par EXP-005.
`;

describe("specs", () => {
  test("reads requirements, their tables and known gaps", () => {
    const requirements = parseSpecText(SPEC, "specs/expenses.md");
    expect(requirements.map((r) => [r.id, r.title])).toEqual([
      ["EXP-001", "Ajouter une dépense"],
      ["EXP-002", "Répartition"],
      ["EXP-003", "Rembourser"],
      ["EXP-004", "Exporter en CSV"],
    ]);
    expect(decisionTable(requirements, "EXP-002")).toEqual([
      { Montant: "100.00", Parts: "33.34" },
      { Montant: "0.01", Parts: "0.01" },
    ]);
    expect(requirements.map((r) => r.untestedOnPurpose)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(requirements.map((r) => r.obsolete)).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  test("detects added and reworded requirements, not reformatted ones", () => {
    const before = parseSpecText(SPEC, "a.md");
    const after = parseSpecText(
      SPEC.replace(
        "Un membre ajoute une dépense.",
        "Un membre ajoute\nune dépense.",
      )
        .replace("Rembourser", "Rembourser un ami")
        .concat("\n## EXP-005 — Archiver\n\nUn membre archive.\n"),
      "a.md",
    );
    expect([...changedRequirements(after, before)]).toEqual([
      "EXP-003",
      "EXP-005",
    ]);
  });
});

const TESTS = `
test("adds an expense @EXP-001", async () => {
  // a comment (with a parenthesis
  expect(add("x")).toBe(1);
  expect(total()).toBe(1);
});

test.for(rows)(
  "splits $amount @EXP-002",
  async ({ amount }) => {
    expect(split(amount)).toBeDefined();
  },
);

test("untagged", () => {});
`;

describe("tests", () => {
  test("finds titles, tags and assertions, including table-driven tests", () => {
    const blocks = parseTests(TESTS, "a.test.ts");
    expect(blocks.map((b) => [b.title, b.ids, b.assertions])).toEqual([
      ["adds an expense @EXP-001", ["EXP-001"], 2],
      ["splits $amount @EXP-002", ["EXP-002"], 1],
      ["untagged", [], 0],
    ]);
  });

  test("a test ends at its own call, past regular expressions", () => {
    const source = [
      'test("checks a link @INV-007", () => {',
      "  expect(link).toMatch(/\\/invite\\//);",
      "  expect(text).toMatch(/[)(]/ );",
      "  const half = total / 2 / count;",
      "});",
      'test("next", () => {});',
      "",
    ].join("\n");
    const [first, second] = parseTests(source, "a.test.ts");
    expect(first.body).not.toContain("next");
    expect(first.assertions).toBe(2);
    expect(second.title).toBe("next");
  });
});

describe("protected tests", () => {
  const before = parseTests(TESTS, "a.test.ts");
  const weaker = parseTests(
    TESTS.replace("  expect(total()).toBe(1);\n", ""),
    "a.test.ts",
  );
  const run = (
    after: typeof before,
    body: string,
    options: { changed?: Array<string>; approved?: boolean } = {},
  ) =>
    judge(
      before,
      after,
      new Set(options.changed ?? []),
      new Set(),
      parseDeclarations(body),
      options.approved ?? false,
    );

  test("ignore reformatting, renames and added tests", () => {
    const reformatted = parseTests(
      TESTS.replace("async () => {", "async () =>   {").replace(
        '"untagged"',
        '"untagged, renamed"',
      ),
      "a.test.ts",
    );
    const added = parseTests(
      `${TESTS}\ntest("new @EXP-001", () => { expect(1).toBe(1); });`,
      "a.test.ts",
    );
    expect(run(reformatted, "").changes).toEqual([]);
    expect(run(added, "").changes).toEqual([]);
  });

  test("refuse a change without a declared reason", () => {
    const { changes } = run(weaker, "");
    expect(changes).toMatchObject([{ ids: ["EXP-001"], verdict: "refused" }]);
  });

  test("refuse a refactor that removes assertions", () => {
    const { changes } = run(weaker, "test-change: EXP-001 refactor");
    expect(changes).toMatchObject([{ reason: "refactor", verdict: "refused" }]);
  });

  test("accept a spec change only when the requirement changed", () => {
    const body = "test-change: EXP-001 spec";
    expect(run(weaker, body).changes[0].verdict).toBe("refused");
    expect(run(weaker, body, { changed: ["EXP-001"] }).changes[0].verdict).toBe(
      "ok",
    );
  });

  test("send bug fixes to the proof job and refuse deletions", () => {
    const stronger = parseTests(
      TESTS.replace(
        "toBe(1);\n});",
        "toBe(1);\n  expect(left()).toBe(0);\n});",
      ),
      "a.test.ts",
    );
    const fixed = run(stronger, "test-change: EXP-001 bugfix");
    expect(fixed.changes[0].verdict).toBe("pending");
    expect(fixed.bugfix).toEqual([
      { file: "a.test.ts", title: "adds an expense @EXP-001" },
    ]);

    const deleted = parseTests(TESTS, "a.test.ts").slice(1);
    expect(run(deleted, "test-change: EXP-001 bugfix").changes[0].verdict).toBe(
      "refused",
    );
  });

  test("need the label for a weak test fix", () => {
    const body = "test-change: EXP-001 weak-test";
    expect(run(weaker, body).changes[0].verdict).toBe("refused");
    expect(run(weaker, body, { approved: true }).changes[0].verdict).toBe("ok");
  });
});

describe("report", () => {
  const check: CheckResult = {
    base: "abc",
    errors: [],
    warnings: [],
    requirements: [
      {
        id: "EXP-001",
        title: "Ajouter",
        file: "x",
        tests: [{ file: "a", title: "t1" }],
        changed: true,
        untestedOnPurpose: false,
        obsolete: false,
      },
      {
        id: "EXP-002",
        title: "Répartir",
        file: "x",
        tests: [{ file: "a", title: "t2" }],
        changed: false,
        untestedOnPurpose: false,
        obsolete: false,
      },
      {
        id: "EXP-003",
        title: "Rembourser",
        file: "x",
        tests: [],
        changed: false,
        untestedOnPurpose: true,
        obsolete: false,
      },
    ],
  };

  test("counts statuses and lists failures and new requirements", () => {
    const markdown = buildReport({
      check,
      runs: [
        {
          runner: "vitest",
          file: "a",
          title: "t1 @EXP-001",
          ids: ["EXP-001"],
          status: "passed",
        },
        {
          runner: "vitest",
          file: "a",
          title: "t2 @EXP-002",
          ids: ["EXP-002"],
          status: "failed",
          error: "expected 1",
        },
      ],
    });
    expect(markdown).toContain(
      "✅ **0** compliant · ☑️ **1** compliant, no e2e · ❌ **1** failing · ⚠️ **1** untested",
    );
    expect(markdown).toContain("### ❌ Failing");
    expect(markdown).toContain("expected 1");
    expect(markdown).toContain(
      "| EXP-001 | Ajouter | 🧩 unit | ☑️ compliant, no e2e |",
    );
  });

  test("counts obsolete requirements apart and lists them at the bottom", () => {
    const markdown = buildReport({
      check: {
        ...check,
        requirements: [
          ...check.requirements,
          {
            id: "EXP-004",
            title: "Exporter en CSV",
            file: "x",
            tests: [],
            changed: false,
            untestedOnPurpose: false,
            obsolete: true,
          },
        ],
      },
      runs: [],
    });
    expect(markdown).toContain(
      "⚠️ **1** untested · ⏸️ **2** not run · 🪦 1 obsolete",
    );
    expect(markdown).toContain("Full matrix (3 requirements)");
    expect(markdown).toContain("- EXP-004 — Exporter en CSV");
  });

  test("names the kinds of tests covering a requirement", () => {
    expect(
      testKinds([
        { file: "convex/groups.test.ts" },
        { file: "e2e/app.spec.ts" },
        { file: "convex/accounts.test.ts" },
      ]),
    ).toBe("🌐 e2e, 🗄️ int");
    expect(testKinds([{ file: "src/lib/money.test.ts" }])).toBe("🧩 unit");
    expect(testKinds([])).toBe("—");
  });
});

describe("end-to-end coverage", () => {
  const row = (
    id: string,
    file: string,
    extra: Partial<CheckResult["requirements"][number]> = {},
  ): CheckResult["requirements"][number] => ({
    id,
    title: id,
    file: "x",
    tests: [{ file, title: "t" }],
    changed: false,
    untestedOnPurpose: false,
    obsolete: false,
    ...extra,
  });

  test("reads why a requirement has no end-to-end test", () => {
    const [ruled, blank] = parseSpecText(
      "## GRP-001 — A\n\nTexte.\n\nVérifiée sans e2e : règle serveur,\nsans écran.\n\n## GRP-002 — B\n\nVérifiée sans e2e :\n\nTexte.\n",
      "x",
    );
    expect(ruled.noE2eReason).toBe("règle serveur, sans écran.");
    expect(blank.noE2eReason).toBeUndefined();
  });

  test("refuses a server test alone, unless the spec says why", () => {
    const errors = missingE2e([
      row("GRP-001", "e2e/app.spec.ts"),
      row("GRP-002", "convex/groups.test.ts"),
      row("GRP-003", "convex/groups.test.ts", { noE2eReason: "règle" }),
      row("GRP-004", "e2e/app.spec.ts", { noE2eReason: "règle" }),
      row("GRP-005", "convex/groups.test.ts", { obsolete: true }),
    ]);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain("GRP-002 has no end-to-end test");
    expect(errors[1]).toContain("GRP-004 says");
  });

  test("lists the public mutations that no passing test calls", () => {
    const functions = writeFunctions(
      [
        "/** Reads. */",
        "export const list = authedQuery({});",
        "/** Renames. */",
        "export const rename = authedMutation({});",
        "export const leave = authedMutation({});",
        "/**",
        " * Repairs.",
        " *",
        " * @noscreen the app",
        " * does it",
        " */",
        "export const repair = mutation({});",
        "export const purge = internalMutation({});",
        "export const send = action({});",
      ].join("\n"),
      "groups",
    );
    const spec = (status: string, description: string) => ({
      tests: [{ status, annotations: [{ type: "convex-call", description }] }],
    });
    const called = calledFunctions({
      suites: [
        {
          specs: [spec("unexpected", "groups:leave")],
          suites: [{ specs: [spec("flaky", "groups:rename")] }],
        },
      ],
    });
    expect(reach(functions, called)).toEqual({
      reached: ["groups:rename"],
      missing: ["groups:leave", "groups:send"],
      noScreen: [{ name: "groups:repair", reason: "the app does it" }],
      errors: [],
    });
  });

  test("the report tells server-only compliance and unreached functions apart", () => {
    const run = (runner: "vitest" | "playwright", id: string) => ({
      runner,
      file: "a",
      title: `t @${id}`,
      ids: [id],
      status: "passed" as const,
    });
    const markdown = buildReport({
      check: {
        base: "abc",
        errors: [],
        warnings: [],
        requirements: [
          row("GRP-001", "e2e/app.spec.ts"),
          row("GRP-002", "convex/groups.test.ts", { noE2eReason: "règle" }),
        ],
      },
      runs: [run("playwright", "GRP-001"), run("vitest", "GRP-002")],
      reach: {
        reached: [],
        missing: ["groups:rename"],
        noScreen: [],
        errors: [],
      },
    });
    expect(markdown).toContain(
      "✅ **1** compliant · ☑️ **1** compliant, no e2e",
    );
    expect(markdown).toContain("- GRP-002 — GRP-002: règle");
    expect(markdown).toContain("- ❌ `groups:rename`");
  });
});

const LEXICON = `# Lexique

## 👥 Groupe

Formes : groupe, groupes

Des personnes qui partagent une 📝 *liste*.

## 📝 Liste

Formes : liste, listes

Ce qu'un 👥 *groupe* doit acheter.
`;

describe("glossary", () => {
  const terms = parseLexicon(LEXICON);
  const mentions = (text: string) => checkMentions(text, "specs/x.md", terms);

  test("reads terms, icons and forms, and refuses ambiguous ones", () => {
    expect(terms).toEqual([
      { icon: "👥", name: "Groupe", forms: ["groupe", "groupes"] },
      { icon: "📝", name: "Liste", forms: ["liste", "listes"] },
    ]);
    expect(checkLexicon(terms)).toEqual([]);
    expect(
      checkLexicon([
        ...terms,
        { icon: "👥", name: "Liste bis", forms: ["listes"] },
      ]),
    ).toHaveLength(2);
    expect(checkMentions(LEXICON, LEXICON_FILE, terms).errors).toEqual([]);
  });

  test("accepts mentions in prose and in scenarios", () => {
    const text = [
      "Un 👥 *groupe* a une 📝 *liste*, et des 👥 *Groupes* existent.",
      "```gherkin",
      'Quand je crée le 👥 groupe "Famille"',
      "```",
      "Le code `👥` et `NOT_FOUND` sont ignorés.",
    ].join("\n");
    expect(mentions(text)).toEqual({ errors: [], warnings: [] });
  });

  test("refuses broken mentions and unknown icons", () => {
    const { errors } = mentions(
      [
        "Un 👥 groupe sans italique.",
        "Un 👥 *liste* au mauvais terme.",
        "Un *groupe* sans icône.",
        "Une 🚀 *fusée*.",
        "```",
        "Le 👥 Famille",
        "```",
      ].join("\n"),
    );
    expect(errors).toEqual([
      "specs/x.md:1: 👥 must be followed by the term in italics, as in 👥 _groupe_.",
      'specs/x.md:2: "liste" is not a form of 👥 Groupe (forms: groupe, groupes).',
      "specs/x.md:3: _groupe_ lacks its icon, write 👥 _groupe_.",
      "specs/x.md:4: icon 🚀 is not in specs/01-lexique.md.",
      "specs/x.md:6: 👥 must be followed by the term (groupe, groupes), as in 👥 groupe.",
    ]);
  });

  test("flags terms written without their icon, outside tables", () => {
    const { warnings } = mentions(
      "Les groupes partagent.\n| groupe | 1 |\nRegroupement.",
    );
    expect(warnings).toEqual([
      'specs/x.md:1: "groupes" without its icon, write 👥 _groupes_ if it is the business term.',
    ]);
  });
});

describe("bug fix proof", () => {
  const vitest = (
    tests: Array<{ title: string; status: string; error?: string }>,
    message = "",
  ) =>
    vitestOutcome(
      {
        testResults: [
          {
            status: "failed",
            message,
            assertionResults: tests.map((t) => ({
              title: t.title,
              status: t.status,
              failureMessages: t.error ? [`${t.error}\n    at x.ts:1`] : [],
            })),
          },
        ],
      },
      "splits $amount @EXP-002",
    );

  test("accept a test that fails on an assertion", () => {
    const outcome = vitest([
      { title: "splits 1 @EXP-002", status: "passed" },
      {
        title: "splits 2 @EXP-002",
        status: "failed",
        error: "AssertionError: expected 1 to be 2",
      },
    ]);
    expect(outcome).toEqual({
      proven: true,
      message:
        "Fails on the base branch on an assertion: AssertionError: expected 1 to be 2",
    });
    expect(
      vitest([
        {
          title: "splits 2 @EXP-002",
          status: "failed",
          error: 'Error: promise resolved "1" instead of rejecting',
        },
      ]).proven,
    ).toBe(true);
  });

  test("refuse a test that passes, does not run or fails for another reason", () => {
    expect(vitest([{ title: "splits 1 @EXP-002", status: "passed" }])).toEqual({
      proven: false,
      message: "Already passes on the base branch: it does not prove the fix.",
    });
    expect(vitest([]).message).toContain("did not run");
    expect(
      vitest([
        {
          title: "splits 1 @EXP-002",
          status: "failed",
          error: "TypeError: split is not a function",
        },
      ]).message,
    ).toBe(
      "Fails on the base branch, but not on an assertion: TypeError: split is not a function",
    );
    expect(vitest([], "Failed to load url ./split").message).toContain(
      "the file does not load",
    );
  });

  test("read Playwright results, last attempt first", () => {
    const run = (status: string, message: string) =>
      playwrightOutcome(
        {
          suites: [
            {
              suites: [
                {
                  specs: [
                    {
                      title: "resets a password @ACC-008",
                      tests: [
                        {
                          results: [
                            { status: "failed", error: { message: "first" } },
                            { status, error: { message } },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        "resets a password @ACC-008",
      );
    expect(
      run("failed", "Error: expect(locator).toBeVisible() failed\n\nLocator")
        .proven,
    ).toBe(true);
    expect(
      run("failed", "TimeoutError: locator.click: Timeout 500ms exceeded.")
        .proven,
    ).toBe(false);
    expect(run("timedOut", "Test timeout of 30000ms exceeded.").proven).toBe(
      false,
    );
    expect(run("passed", "").proven).toBe(false);
  });

  test("match each row of a table-driven test", () => {
    const pattern = titlePattern("splits $amount.value and %s @EXP-002");
    expect(pattern.test("splits 100 and x @EXP-002")).toBe(true);
    expect(pattern.test("splits 100 @EXP-001")).toBe(false);
  });
});
