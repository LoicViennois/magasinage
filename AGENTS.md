# AGENTS.md

<!-- intent-skills:start -->

## Skill Loading

Before editing files for a substantial task:

- Run `pnpm dlx @tanstack/intent@latest list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `pnpm dlx @tanstack/intent@latest load <package>#<skill>` before changing
  files.
- Use the loaded `SKILL.md` guidance while making the change.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional
  skills only when the task spans multiple packages or concerns.

<!-- intent-skills:end -->

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->

## Architecture

Read [ARCHITECTURE.md](ARCHITECTURE.md) before adding a feature. In short: scope data by
`groupId`, use `authedQuery`/`authedMutation` and `requireMember`, bound every read, add
strings to `src/i18n/en.ts` and `fr.ts`, and cover authorization in `convex/*.test.ts`.
Run `pnpm run typecheck && pnpm test && pnpm specs:check && pnpm test:e2e:parallel` before pushing.
`pnpm test:e2e:parallel` spins up isolated local Convex + Vite stacks scaled automatically to the machine's CPUs and RAM (capped at 6 shards, override with `E2E_SHARDS=<n>`). Use `pnpm test:e2e` only for targeted single-test runs (e.g. `pnpm test:e2e -g "pattern"`).

## Specs

The owner reads specs and test reports, not code. Follow [specs/README.md](specs/README.md):

- A new feature starts with its requirements in `specs/*.md`. Write the tests from the spec,
  tagged with the requirement ids in their titles (`@EXP-001`), and show them failing before
  writing the code.
- Every requirement has an e2e test, or ends with `Vérifiée sans e2e : <raison>` (never for an
  action someone can do). `pnpm specs:reach`, run by `pnpm test:e2e:parallel` and CI, fails when a
  public mutation is never called from a screen; one the app calls by itself says
  `@noscreen <reason>` in its JSDoc.
- Never modify or delete a test tagged `@ID` to make it pass. If a tagged test must change,
  declare why in the PR description (`test-change: EXP-001 bugfix|refactor|spec|weak-test`);
  CI checks the proof. A bug fix starts with a test that fails on `main`.
- If the expected behavior changes, change the spec first, in the same PR.
- Specs describe the expected behavior, never the bugs to avoid (no "the page no longer
  shows…"). A bug fix makes the spec more precise only if the expected behavior was missing.
- Never delete a requirement or reuse its id: mark it `Statut : obsolète` with the date and its
  replacement, and remove or reassign the tests that cite it.
- Use the business terms of `specs/01-lexique.md` with their icon, as in `👥 _groupe_`; add a new term
  to the glossary before using it.
- Run `pnpm specs:check` before pushing.

## Languages

- `specs/` is in French: file names, requirements and business terms.
- Everything else is in English: code, tests, commit messages, PR titles and descriptions, PR
  comments and CI output.

## Commits & Push

- Always work on a branch, create one if on main branch
- Use gitmoji exclusively for commit messages (https://gitmoji.dev/)
- Always commit and push when finishing a task
- Always run `pnpm run format` before pushing
- Never merge: no `git merge`, no merge commits, no "Update branch" merge button.
  To bring a branch up to date, rebase it on the target branch
  (`git fetch origin main && git rebase origin/main`), resolve each conflict as
  the rebase stops on it (`git rebase --continue`), rerun the checks, then push
  with `git push --force-with-lease`

## Pull Requests

- Always create a PR if none exists for current branch
- Use gitmoji for PR title
- Assign myself when creating a PR

## TypeScript Best Practices

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid the `any` type; use `unknown` when type is uncertain

## Accessibility Requirements

- It must pass all AXE checks.
- It must follow all WCAG AA minimums, including focus management, color contrast, and ARIA attributes.
