/// <reference types="node" />
// Protected tests: a test tagged @ID may be added freely, but changing or
// deleting one needs a reason declared in the pull request description,
// and each reason comes with a proof.
//
//   test-change: GRP-002 bugfix     the test fails on the base, passes here
//   test-change: GRP-002 refactor   same or more assertions
//   test-change: GRP-002 spec       the requirement changed in specs/
//   test-change: GRP-002 weak-test  approved with the label
//                                   "test-change-approved"
//
// Env: SPECS_BASE (base ref), PR_BODY, PR_LABELS (comma separated).
// Writes reports/test-guard.json; exits 1 when a change lacks its proof.
import { mkdirSync, writeFileSync } from "node:fs";
import {
  baseRef,
  changedRequirements,
  readSpecs,
  readSpecsAt,
  readTests,
  readTestsAt,
} from "./lib.ts";
import type { TestBlock } from "./lib.ts";

export const REASONS = ["bugfix", "refactor", "spec", "weak-test"] as const;
export type Reason = (typeof REASONS)[number];
export const APPROVAL_LABEL = "test-change-approved";

export type TestChange = {
  file: string;
  title: string;
  ids: Array<string>;
  kind: "modified" | "deleted";
  reason?: Reason;
  verdict: "ok" | "pending" | "refused";
  message: string;
};

export type GuardResult = {
  changes: Array<TestChange>;
  /** Tests to run against the base code: they must fail there. */
  bugfix: Array<{ file: string; title: string }>;
};

export function parseDeclarations(body: string): Map<string, Reason> {
  const declarations = new Map<string, Reason>();
  const pattern = /test-change:\s*([A-Z][A-Z0-9]{1,5}-\d{3})\s+([a-z-]+)/gi;
  for (const match of body.matchAll(pattern)) {
    const reason = match[2].toLowerCase() as Reason;
    if (REASONS.includes(reason)) {
      declarations.set(match[1].toUpperCase(), reason);
    }
  }
  return declarations;
}

/** Compares the tagged tests of two versions and judges each change. */
export function judge(
  before: Array<TestBlock>,
  after: Array<TestBlock>,
  changedIds: Set<string>,
  removedIds: Set<string>,
  declarations: Map<string, Reason>,
  approved: boolean,
): GuardResult {
  const result: GuardResult = { changes: [], bugfix: [] };
  const key = (t: TestBlock) => `${t.file}\u0000${t.title}`;
  const byKey = new Map(after.map((t) => [key(t), t]));
  const withoutTitle = (t: TestBlock) =>
    t.body.replace(t.title.replace(/\s+/g, ""), "");

  for (const old of before) {
    if (old.ids.length === 0) continue;
    let next = byKey.get(key(old));
    if (!next) {
      // Renamed or moved: same code under another title or file.
      next = after.find((t) => withoutTitle(t) === withoutTitle(old));
    }
    const keepsIds = next && old.ids.every((id) => next.ids.includes(id));
    if (next && keepsIds && withoutTitle(next) === withoutTitle(old)) continue;

    const kind = next ? "modified" : "deleted";
    const reasonId = old.ids.find((id) => declarations.has(id));
    const reason = reasonId ? declarations.get(reasonId) : undefined;
    const change: TestChange = {
      file: old.file,
      title: old.title,
      ids: old.ids,
      kind,
      reason,
      verdict: "refused",
      message: "",
    };

    if (!reason) {
      change.message = `No reason declared. Add "test-change: ${old.ids[0]} <reason>" to the PR description.`;
    } else if (reason === "spec") {
      const specMoved = old.ids.some(
        (id) => changedIds.has(id) || removedIds.has(id),
      );
      change.verdict = specMoved ? "ok" : "refused";
      change.message = specMoved
        ? "The requirement changed in specs/."
        : `Reason "spec", but ${old.ids.join(", ")} did not change in specs/.`;
    } else if (reason === "refactor") {
      if (!next) {
        change.message = "A refactor cannot delete a test.";
      } else if (next.assertions < old.assertions) {
        change.message = `The test checks less: ${old.assertions} → ${next.assertions} assertions.`;
      } else {
        change.verdict = "ok";
        change.message = `Assertions: ${old.assertions} → ${next.assertions}.`;
      }
    } else if (reason === "bugfix") {
      if (!next) {
        change.message = "A bug fix cannot delete a test.";
      } else {
        change.verdict = "pending";
        change.message = "The test must fail on the base branch and pass here.";
        result.bugfix.push({ file: next.file, title: next.title });
      }
    } else {
      change.verdict = approved ? "ok" : "refused";
      change.message = approved
        ? `Approved with the "${APPROVAL_LABEL}" label.`
        : `Waiting for approval: add the "${APPROVAL_LABEL}" label.`;
    }
    result.changes.push(change);
  }
  return result;
}

if (import.meta.main) {
  const base = baseRef();
  if (!base) {
    console.error("No base to compare with (SPECS_BASE or origin/main).");
    process.exit(1);
  }
  const specs = readSpecs();
  const baseSpecs = readSpecsAt(base);
  const currentIds = new Set(specs.map((r) => r.id));
  const removedIds = new Set(
    baseSpecs.map((r) => r.id).filter((id) => !currentIds.has(id)),
  );
  const labels = (process.env.PR_LABELS ?? "").split(",").map((l) => l.trim());
  const result = judge(
    readTestsAt(base),
    readTests(),
    changedRequirements(specs, baseSpecs),
    removedIds,
    parseDeclarations(process.env.PR_BODY ?? ""),
    labels.includes(APPROVAL_LABEL),
  );

  mkdirSync("reports", { recursive: true });
  writeFileSync("reports/test-guard.json", JSON.stringify(result, null, 2));
  if (result.changes.length === 0) {
    console.log("No protected test changed or deleted.");
  }
  for (const change of result.changes) {
    const icon = { ok: "✅", pending: "⏳", refused: "❌" }[change.verdict];
    console.log(
      `${icon} ${change.ids.join(" ")} "${change.title}" (${change.kind}, ${change.reason ?? "no reason"}): ${change.message}`,
    );
  }
  process.exitCode = result.changes.some((c) => c.verdict === "refused")
    ? 1
    : 0;
}
