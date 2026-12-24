/// <reference types="node" />
// Shared parsing for the spec tooling: requirements in specs/*.md, the
// @ID tags in test titles, and the decision tables tests read.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";

export type Requirement = {
  id: string;
  title: string;
  file: string;
  /** Section text after the heading, used to detect changes. */
  body: string;
  /** Marked "Statut : non testé": a known gap, reported but allowed. */
  untestedOnPurpose: boolean;
  /** Marked "Statut : obsolète": kept so its id is never reused. */
  obsolete: boolean;
  /**
   * Why no end-to-end test covers it, from "Vérifiée sans e2e : …": a server
   * rule that no screen lets anyone reach, for instance.
   */
  noE2eReason?: string;
};

export type TestBlock = {
  file: string;
  title: string;
  ids: Array<string>;
  /** Source of the whole test call, normalized (no comments or spaces). */
  body: string;
  /** Number of expect calls, a rough measure of what the test checks. */
  assertions: number;
};

export type DecisionRow = Record<string, string>;

export const SPECS_DIR = "specs";
/** Files of specs/ that hold no requirements. */
const NOT_REQUIREMENTS = /(^|\/|-)(README|lexique)\.md$/;
const ID = "[A-Z][A-Z0-9]{1,5}-\\d{3}";
const HEADING = new RegExp(`^## (${ID})\\s+[—–-]\\s+(.+)$`);
export const TAG = new RegExp(`@(${ID})\\b`, "g");

/** Parses the requirements of one spec file. */
export function parseSpecText(text: string, file: string): Array<Requirement> {
  const requirements: Array<Requirement> = [];
  let current: Requirement | undefined;
  for (const line of text.split("\n")) {
    const heading = HEADING.exec(line);
    if (heading) {
      current = {
        id: heading[1],
        title: heading[2].trim(),
        file,
        body: "",
        untestedOnPurpose: false,
        obsolete: false,
      };
      requirements.push(current);
    } else if (/^#{1,2} /.test(line)) {
      current = undefined;
    } else if (current) {
      current.body += `${line}\n`;
    }
  }
  for (const requirement of requirements) {
    requirement.body = requirement.body.trim();
    requirement.obsolete = /^Statut\s*:\s*obsolète/im.test(requirement.body);
    requirement.untestedOnPurpose = /^Statut\s*:\s*non testé/im.test(
      requirement.body,
    );
    requirement.noE2eReason = /^Vérifiée sans e2e\s*:[ \t]*(\S.*(?:\n\S.*)*)/im
      .exec(requirement.body)?.[1]
      .replace(/\s+/g, " ");
  }
  return requirements;
}

export function specFiles(root = "."): Array<string> {
  const dir = join(root, SPECS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".md") && !NOT_REQUIREMENTS.test(name))
    .sort()
    .map((name) => join(SPECS_DIR, name));
}

export function readSpecs(root = "."): Array<Requirement> {
  return specFiles(root).flatMap((file) =>
    parseSpecText(readFileSync(join(root, file), "utf8"), file),
  );
}

/**
 * Reads the first markdown table in a requirement, as one object per row
 * keyed by column header. Tests use it so the examples in the spec are the
 * test data.
 */
export function decisionTable(
  requirements: Array<Requirement>,
  id: string,
): Array<DecisionRow> {
  const requirement = requirements.find((r) => r.id === id);
  if (!requirement) throw new Error(`Unknown requirement ${id}`);
  const lines = requirement.body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|"));
  if (lines.length < 3) throw new Error(`${id} has no table`);
  const cells = (line: string) =>
    line
      .slice(1, line.endsWith("|") ? -1 : undefined)
      .split("|")
      .map((cell) => cell.trim().replace(/^`(.*)`$/, "$1"));
  const headers = cells(lines[0]);
  return lines
    .slice(2)
    .map((line) =>
      Object.fromEntries(cells(line).map((cell, i) => [headers[i], cell])),
    );
}

const TEST_GLOBS = [
  { dir: "e2e", match: /\.ts$/ },
  { dir: "convex", match: /\.test\.ts$/ },
  { dir: "src", match: /\.test\.tsx?$/ },
];

/**
 * The kind of test a file holds: e2e drives the app in a browser, int runs
 * Convex functions against an in-memory database, unit tests plain code.
 */
export type TestKind = "e2e" | "int" | "unit";
export function testKind(file: string): TestKind {
  if (file.startsWith("e2e/")) return "e2e";
  if (file.startsWith("convex/")) return "int";
  return "unit";
}

const KIND_ICON: Record<TestKind, string> = {
  e2e: "🌐",
  int: "🗄️",
  unit: "🧩",
};

/** The kinds of tests covering a requirement, e.g. "🌐 e2e, 🗄️ int". */
export function testKinds(tests: Array<{ file: string }>): string {
  const order: Array<TestKind> = ["e2e", "int", "unit"];
  const kinds = new Set(tests.map((test) => testKind(test.file)));
  return (
    order
      .filter((kind) => kinds.has(kind))
      .map((kind) => `${KIND_ICON[kind]} ${kind}`)
      .join(", ") || "—"
  );
}

export function testFiles(root = "."): Array<string> {
  const files: Array<string> = [];
  const walk = (dir: string, match: RegExp) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "_generated") {
        continue;
      }
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path, match);
      else if (match.test(entry.name)) files.push(relative(root, path));
    }
  };
  for (const { dir, match } of TEST_GLOBS) walk(join(root, dir), match);
  return files.sort();
}

// test("title" …), test.only(…), test.for(rows)("title" …), it(…), setup(…)
const TEST_CALL =
  /(\b(?:test|it|setup)(?:\.(?:only|skip|fixme|fail))?(?:\.(?:each|for)\([^)]*\))?\()\s*(["'`])((?:\\.|(?!\2)[^\\])*)\2/g;

/** Finds every test call in a file, with its @ID tags and its source. */
export function parseTests(source: string, file: string): Array<TestBlock> {
  const blocks: Array<TestBlock> = [];
  for (const match of source.matchAll(TEST_CALL)) {
    const title = match[3].replace(/\\(.)/g, "$1");
    const start = match.index;
    const end = callEnd(source, start + match[1].length - 1);
    const code = source.slice(start, end);
    blocks.push({
      file,
      title,
      ids: [...title.matchAll(TAG)].map((m) => m[1]),
      body: normalize(code),
      assertions: (code.match(/\bexpect\w*\s*\(/g) ?? []).length,
    });
  }
  return blocks;
}

export function readTests(root = "."): Array<TestBlock> {
  return testFiles(root).flatMap((file) =>
    parseTests(readFileSync(join(root, file), "utf8"), file),
  );
}

/** Index of the parenthesis closing the call that opens at `open`. */
function callEnd(source: string, open: number): number {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const char = source[i];
    if (char === '"' || char === "'" || char === "`") {
      i = skipString(source, i);
    } else if (char === "/" && source[i + 1] === "/") {
      i = source.indexOf("\n", i);
      if (i === -1) return source.length;
    } else if (char === "/" && source[i + 1] === "*") {
      i = source.indexOf("*/", i) + 1;
    } else if (char === "/" && startsRegex(source, i)) {
      i = skipRegex(source, i);
    } else if (char === "(") {
      depth++;
    } else if (char === ")") {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return source.length;
}

/** A `/` starts a regular expression where a value is expected, not a division. */
function startsRegex(source: string, slash: number): boolean {
  let i = slash - 1;
  while (i >= 0 && /\s/.test(source[i])) i--;
  return i < 0 || /[(,=:[!&|?{};+\-*%<>~^]/.test(source[i]);
}

/** Skips `/…/`, with its escapes and its `[…]` classes, to the closing `/`. */
function skipRegex(source: string, start: number): number {
  let inClass = false;
  for (let i = start + 1; i < source.length; i++) {
    const char = source[i];
    if (char === "\\") i++;
    else if (char === "\n") return i;
    else if (char === "[") inClass = true;
    else if (char === "]") inClass = false;
    else if (char === "/" && !inClass) return i;
  }
  return source.length;
}

function skipString(source: string, start: number): number {
  const quote = source[start];
  for (let i = start + 1; i < source.length; i++) {
    if (source[i] === "\\") i++;
    else if (source[i] === quote) return i;
  }
  return source.length;
}

function normalize(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
    .replace(/\s+/g, "")
    .replace(/,([)\]}])/g, "$1");
}

/** Runs git and returns stdout, or undefined when the command fails. */
export function git(args: Array<string>): string | undefined {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    return undefined;
  }
}

/** The commit to compare against: SPECS_BASE, else the merge base with main. */
export function baseRef(): string | undefined {
  const explicit = process.env.SPECS_BASE;
  if (explicit) return git(["rev-parse", explicit])?.trim();
  for (const ref of ["origin/main", "main"]) {
    const base = git(["merge-base", "HEAD", ref])?.trim();
    if (base) return base;
  }
  return undefined;
}

/** Reads a file as it was at `ref`, or undefined if it did not exist. */
export function readAt(ref: string, file: string): string | undefined {
  return git(["show", `${ref}:${file}`]);
}

export function listAt(ref: string, dir: string): Array<string> {
  return (git(["ls-tree", "-r", "--name-only", ref, "--", dir]) ?? "")
    .split("\n")
    .filter(Boolean);
}

export function readSpecsAt(ref: string): Array<Requirement> {
  return listAt(ref, SPECS_DIR)
    .filter(
      (file) => file.endsWith(".md") && !NOT_REQUIREMENTS.test(basename(file)),
    )
    .flatMap((file) => parseSpecText(readAt(ref, file) ?? "", file));
}

export function readTestsAt(ref: string): Array<TestBlock> {
  const current = new Set(testFiles());
  const files = new Set([
    ...current,
    ...TEST_GLOBS.flatMap(({ dir, match }) =>
      listAt(ref, dir).filter((file) => match.test(file)),
    ),
  ]);
  return [...files].flatMap((file) => {
    const source = readAt(ref, file);
    return source ? parseTests(source, file) : [];
  });
}

/** Requirements added or whose text changed since `base`. */
export function changedRequirements(
  current: Array<Requirement>,
  base: Array<Requirement>,
): Set<string> {
  const before = new Map(base.map((r) => [r.id, r]));
  const changed = new Set<string>();
  for (const requirement of current) {
    const old = before.get(requirement.id);
    if (
      !old ||
      normalizeText(old.body) !== normalizeText(requirement.body) ||
      old.title !== requirement.title
    ) {
      changed.add(requirement.id);
    }
  }
  return changed;
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
