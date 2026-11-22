/// <reference types="node" />
// The business glossary (specs/01-lexique.md) and how specs mention its terms:
// the term's icon, then the term in italics, as in 👥 _groupe_ (Prettier
// writes italics with underscores; asterisks are accepted too). In code
// blocks (Gherkin scenarios), where italics do not render: 👥 groupe.

export const LEXICON_FILE = "specs/01-lexique.md";

/** Italic text, _like this_ or *like this*; group 2 is the text. */
const ITALIC = /([*_])([^*_\s][^*_]*)\1/g;
const ITALIC_AT_START = /^ ([*_])([^*_]+)\1/;

export type Term = {
  icon: string;
  name: string;
  /** Accepted spellings, lower case: singular, plural, short forms. */
  forms: Array<string>;
};

const TERM_HEADING = /^## (\S+) (.+)$/;
const FORMS_LINE = /^Formes\s*:\s*(.+)$/;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;

export function parseLexicon(text: string): Array<Term> {
  const terms: Array<Term> = [];
  for (const line of text.split("\n")) {
    const heading = TERM_HEADING.exec(line);
    if (heading && PICTOGRAPH.test(heading[1])) {
      terms.push({ icon: heading[1], name: heading[2].trim(), forms: [] });
      continue;
    }
    const forms = FORMS_LINE.exec(line.trim());
    if (forms && terms.length > 0) {
      terms[terms.length - 1].forms = forms[1]
        .split(",")
        .map((form) => form.trim().toLowerCase())
        .filter(Boolean);
    }
  }
  return terms;
}

export function checkLexicon(terms: Array<Term>): Array<string> {
  const errors: Array<string> = [];
  const icons = new Map<string, string>();
  const forms = new Map<string, string>();
  for (const term of terms) {
    const other = icons.get(term.icon);
    if (other) {
      errors.push(
        `Icon ${term.icon} is used by "${other}" and "${term.name}".`,
      );
    }
    icons.set(term.icon, term.name);
    if (term.forms.length === 0) {
      errors.push(`${term.icon} ${term.name} has no "Formes :" line.`);
    }
    for (const form of term.forms) {
      const owner = forms.get(form);
      if (owner) {
        errors.push(
          `The form "${form}" belongs to "${owner}" and "${term.name}".`,
        );
      }
      forms.set(form, term.name);
    }
  }
  return errors;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const LETTER = "[\\p{L}\\p{N}]";

/**
 * Checks the mentions in one markdown file. Errors: an icon without its
 * term, a term in italics without its icon, an unknown icon. Warnings: a
 * term written in plain text, which should probably be a mention.
 */
export function checkMentions(
  text: string,
  file: string,
  terms: Array<Term>,
): { errors: Array<string>; warnings: Array<string> } {
  const errors: Array<string> = [];
  const warnings: Array<string> = [];
  if (terms.length === 0) return { errors, warnings };

  // Longest icons first, so a composite emoji is not read as its parts.
  const byIcon = [...terms].sort((a, b) => b.icon.length - a.icon.length);
  const iconPattern = new RegExp(
    byIcon.map((t) => escape(t.icon)).join("|"),
    "gu",
  );
  const allForms = terms
    .flatMap((term) => term.forms.map((form) => ({ form, term })))
    .sort((a, b) => b.form.length - a.form.length);
  const plainForm = new RegExp(
    `(?<!${LETTER})(${allForms.map((f) => escape(f.form)).join("|")})(?!${LETTER})`,
    "giu",
  );

  let inCode = false;
  text.split("\n").forEach((raw, index) => {
    const where = `${file}:${index + 1}`;
    if (raw.trim().startsWith("```")) {
      inCode = !inCode;
      return;
    }
    if (
      file === LEXICON_FILE &&
      (TERM_HEADING.test(raw) || FORMS_LINE.test(raw.trim()))
    ) {
      return;
    }
    // Inline code holds identifiers (`NOT_FOUND`, `/setup`), not prose.
    let line = inCode ? raw : raw.replace(/`[^`]*`/g, "");
    const isTable = line.trim().startsWith("|");

    for (const match of line.matchAll(iconPattern)) {
      const term = terms.find((t) => t.icon === match[0]) as Term;
      const rest = line.slice(match.index + match[0].length);
      const formsList = term.forms.join(", ");
      if (inCode) {
        // Scenarios: icon, space, then one of the forms as a whole word.
        const lower = rest.toLowerCase();
        const ok = term.forms.some(
          (form) =>
            lower.startsWith(` ${form}`) &&
            !new RegExp(`^${LETTER}`, "u").test(lower.slice(form.length + 1)),
        );
        if (!ok) {
          errors.push(
            `${where}: ${term.icon} must be followed by the term (${formsList}), as in ${term.icon} ${term.forms[0]}.`,
          );
        }
        continue;
      }
      const mention = ITALIC_AT_START.exec(rest);
      if (!mention) {
        errors.push(
          `${where}: ${term.icon} must be followed by the term in italics, as in ${term.icon} _${term.forms[0]}_.`,
        );
      } else if (!term.forms.includes(mention[2].toLowerCase())) {
        errors.push(
          `${where}: "${mention[2]}" is not a form of ${term.icon} ${term.name} (forms: ${formsList}).`,
        );
      }
    }

    // What is left once the mentions are removed.
    line = line.replace(
      new RegExp(`(?:${iconPattern.source}) (?:\\*[^*]+\\*|_[^_]+_)?`, "gu"),
      " ",
    );
    if (!inCode) {
      for (const match of line.matchAll(ITALIC)) {
        const owner = allForms.find((f) => f.form === match[2].toLowerCase());
        if (owner) {
          errors.push(
            `${where}: _${match[2]}_ lacks its icon, write ${owner.term.icon} _${match[2]}_.`,
          );
        }
      }
    }
    const unknown = PICTOGRAPH.exec(line);
    if (unknown) {
      errors.push(`${where}: icon ${unknown[0]} is not in ${LEXICON_FILE}.`);
    }
    if (!inCode && !isTable && !/^#\s/.test(line)) {
      const plain = line.replace(ITALIC, " ");
      for (const match of plain.matchAll(plainForm)) {
        const owner = allForms.find((f) => f.form === match[1].toLowerCase());
        if (owner) {
          warnings.push(
            `${where}: "${match[1]}" without its icon, write ${owner.term.icon} _${match[1]}_ if it is the business term.`,
          );
        }
      }
    }
  });
  return { errors, warnings };
}
