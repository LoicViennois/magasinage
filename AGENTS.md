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
Run `pnpm run typecheck && pnpm test && pnpm test:e2e` before pushing.

## Commits & Push

- Always work on a branch, create one if on main branch
- Use gitmoji exclusively for commit messages (https://gitmoji.dev/)
- Always commit and push when finishing a task
- Always run `pnpm run format` before pushing

## Pull Requests

- Always create a PR if none exists for current branch
- Use gitmoji for PR title
- Assign myself when creating a PR
- PR description should only contain a "Summary" section

## TypeScript Best Practices

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid the `any` type; use `unknown` when type is uncertain

## Accessibility Requirements

- It must pass all AXE checks.
- It must follow all WCAG AA minimums, including focus management, color contrast, and ARIA attributes.
