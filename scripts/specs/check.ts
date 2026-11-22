/// <reference types="node" />
// Traceability check: every test tag names a current requirement, every
// requirement added or changed on this branch has at least one test, and a
// retired requirement stays in specs/ marked obsolete, so its id is never
// reused.
// Usage: pnpm specs:check   (SPECS_BASE=<ref> to choose the base)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  LEXICON_FILE,
  checkLexicon,
  checkMentions,
  parseLexicon,
} from "./lexicon.ts";
import {
  baseRef,
  changedRequirements,
  readSpecs,
  readSpecsAt,
  readTests,
  specFiles,
} from "./lib.ts";

export type CheckResult = {
  base: string | undefined;
  requirements: Array<{
    id: string;
    title: string;
    file: string;
    tests: Array<{ file: string; title: string }>;
    changed: boolean;
    untestedOnPurpose: boolean;
    obsolete: boolean;
  }>;
  errors: Array<string>;
  /** Terms written without their icon: probably missed mentions. */
  warnings: Array<string>;
};

export function check(): CheckResult {
  const requirements = readSpecs();
  const tests = readTests();
  const base = baseRef();
  const baseRequirements = base ? readSpecsAt(base) : [];
  const changed = changedRequirements(requirements, baseRequirements);
  if (!base) changed.clear();
  const errors: Array<string> = [];

  const currentIds = new Set(requirements.map((r) => r.id));
  for (const removed of baseRequirements) {
    if (!currentIds.has(removed.id)) {
      errors.push(
        `${removed.id} was deleted from specs/. Keep its section and mark it "Statut : obsolète", so its id is never reused.`,
      );
    }
  }

  const seen = new Map<string, string>();
  for (const requirement of requirements) {
    const other = seen.get(requirement.id);
    if (other) {
      errors.push(
        `${requirement.id} is defined twice (${other}, ${requirement.file}).`,
      );
    }
    seen.set(requirement.id, requirement.file);
  }

  const obsolete = new Set(
    requirements.filter((r) => r.obsolete).map((r) => r.id),
  );
  for (const test of tests) {
    for (const id of test.ids) {
      if (!seen.has(id)) {
        errors.push(
          `${test.file}: "${test.title}" cites ${id}, which is not in specs/.`,
        );
      } else if (obsolete.has(id)) {
        errors.push(
          `${test.file}: "${test.title}" cites ${id}, which is obsolete. Delete or reassign this test.`,
        );
      }
    }
  }

  const rows = requirements.map((requirement) => ({
    id: requirement.id,
    title: requirement.title,
    file: requirement.file,
    tests: tests
      .filter((test) => test.ids.includes(requirement.id))
      .map(({ file, title }) => ({ file, title })),
    changed: changed.has(requirement.id),
    untestedOnPurpose: requirement.untestedOnPurpose,
    obsolete: requirement.obsolete,
  }));
  for (const row of rows) {
    if (
      row.changed &&
      row.tests.length === 0 &&
      !row.untestedOnPurpose &&
      !row.obsolete
    ) {
      errors.push(
        `${row.id} is new or changed on this branch but no test cites it (@${row.id}).`,
      );
    }
  }

  // Business terms: the glossary is consistent and specs mention its terms
  // with their icon.
  const warnings: Array<string> = [];
  if (existsSync(LEXICON_FILE)) {
    const terms = parseLexicon(readFileSync(LEXICON_FILE, "utf8"));
    errors.push(...checkLexicon(terms));
    for (const file of [...specFiles(), LEXICON_FILE]) {
      const result = checkMentions(readFileSync(file, "utf8"), file, terms);
      errors.push(...result.errors);
      warnings.push(...result.warnings);
    }
  }

  return { base, requirements: rows, errors, warnings };
}

if (import.meta.main) {
  const result = check();
  mkdirSync("reports", { recursive: true });
  writeFileSync("reports/specs-check.json", JSON.stringify(result, null, 2));

  const active = result.requirements.filter((r) => !r.obsolete);
  const untested = active.filter((r) => r.tests.length === 0);
  const changed = result.requirements.filter((r) => r.changed);
  const retired = result.requirements.length - active.length;
  console.log(
    `${active.length} requirements, ${active.length - untested.length} tested, ${untested.length} untested${retired > 0 ? `, ${retired} obsolete` : ""}.`,
  );
  if (changed.length > 0) {
    console.log(
      `New or changed on this branch: ${changed.map((r) => r.id).join(", ")}`,
    );
  }
  for (const r of untested) {
    console.log(
      `  ⚠️  ${r.id} ${r.title}: no test${r.untestedOnPurpose ? " (known gap, stated in the spec)" : ""}`,
    );
  }
  for (const warning of result.warnings) console.log(`  💬 ${warning}`);
  for (const error of result.errors) console.error(`  ❌ ${error}`);
  process.exitCode = result.errors.length > 0 ? 1 : 0;
}
