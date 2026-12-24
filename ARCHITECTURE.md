# Architecture

How this app is organized and how to add a feature. Written for humans
and coding agents: follow these recipes and the defaults stay secure.

## Map

```
convex/                      Backend (Convex functions, schema, auth)
  schema.ts                  App tables: users, groups, memberships, invitations, items
  lib/functions.ts           authedQuery / authedMutation (inject ctx.user)
  lib/access.ts              requireMember / requireOwner: the only authorization checks
  lib/applyOnce.ts           applyOnce: a change sent twice applies once
  lib/errors.ts              appError(reason, message): why an action is refused
  lib/rateLimit.ts           enforceRateLimit(ctx, name, key)
  lib/validation.ts          cleanText: trim and bound user text
  groups.ts invitations.ts   Sharing model (groups, roles, invite links)
  items.ts stores.ts         Shared checklists, sorted by store
  lists.ts                   Secondary lists; no `listId` on an item or store = main list
  users.ts                   users.me, setup status, sign-up gate, guest merge
  signupInvitations.ts       Admin-only single-use sign-up links
  seed.ts                    Demo data for preview deployments
  betterAuth/                Better Auth component (auth.ts holds all auth options)
  *.test.ts                  convex-test suites (run with `pnpm test`)
src/
  config.ts                  App name, locale, theme color
  i18n/                      Typed dictionaries; `m` holds the current locale's strings
  routes/                    File routes. _authed/ = signed-in pages (guarded)
  features/<feature>/        Components and hooks for one feature
  components/ui/             shadcn/ui (Base UI) primitives
  components/app/            App-wide building blocks (route status, form messages)
  lib/                       env, auth client/server, errors, toasts, token cache
e2e/                         Playwright + axe tests (run with `pnpm test:e2e`)
specs/                       Requirements with stable ids; the source of truth
scripts/specs/               Traceability, protected tests and the PR spec report
```

## Security model

- Accounts: `users.kind` is `admin` (first account, created at `/setup`),
  `user` (created from a sign-up link or by a guest) or `guest` (anonymous
  Better Auth session created from a group invite link). Who may create an
  account is decided in one place: the Better Auth `user.create.before`
  hook in `convex/betterAuth/auth.ts`, backed by `users.canCreateAccount`.
- Call `requireAccount(ctx.user)` for actions guests must not do (create
  groups, invite) and `requireAdmin(ctx.user)` for admin-only actions.
- Every group-scoped document has a `groupId`. Access is granted by a
  `memberships` row, never by knowing an id.
- Public functions that touch private data use `authedQuery` or
  `authedMutation`. They throw `UNAUTHENTICATED` without a session and
  expose the profile as `ctx.user`. Never accept a user id as an argument
  to decide who the caller is.
- Load the document, then call `requireMember(ctx, doc.groupId, ctx.user)`
  (or `requireOwner`). Non-members get `NOT_FOUND`, so ids cannot be probed.
- Bound every read with `.take(n)` or pagination, and enforce the bound on
  writes (see `MAX_ACTIVE_ITEMS`).
- Mutations that can be spammed call `enforceRateLimit`.
- Route guards (`_authed` layout) are UX only. The backend checks above are
  what protect data.

## Recipe: add a feature (example: shared expenses)

0. **Spec first**: describe the feature in `specs/07-depenses.md` (in French) with stable
   ids (`EXP-001 — …`), scenarios, decision tables and invariants, and get
   the spec approved before writing code. See [specs/README.md](specs/README.md).
1. **Schema**: add the table in `convex/schema.ts` with `groupId:
v.id("groups")` and an index starting with `groupId`, named after its
   fields (`by_groupId_and_paidAt`).
2. **Functions**: create `convex/expenses.ts` with `authedQuery` /
   `authedMutation`. Each handler calls `requireMember` first, validates
   input with `cleanText` or explicit checks, throws with `appError`, and
   declares `args` and `returns` validators.
3. **Cleanup**: delete the new table's rows in `groups.deleteGroupData`.
4. **Tests**: add cases to a `convex/expenses.test.ts`, at least "a
   non-member gets NOT_FOUND" and the main happy path. Use `setup()` and
   `createUser()` from `convex/test.setup.ts`. End each test title with the
   ids it verifies (`… @EXP-001`); read decision tables with
   `inject("specTables")["EXP-002"]`.
5. **UI**: add components under `src/features/expenses/` and a route under
   `src/routes/_authed/`. Read data with `useQuery(api.expenses.list, …)`,
   call mutations with `useMutation`, and report failures with
   `notifyError(error)`. To work offline, see "Changes made without network".
6. **Strings**: add keys to `src/i18n/en.ts`; TypeScript then requires them
   in `fr.ts`.
7. **Accessibility**: label every input, give icon-only buttons an
   `aria-label`, use the shadcn components (they handle focus and ARIA),
   and extend `e2e/app.spec.ts` with `expectNoA11yViolations` on the new
   page.
8. **Reach**: each mutation is done on screen by an e2e test
   (`pnpm specs:reach`).
9. Run `pnpm run typecheck && pnpm test && pnpm specs:check && pnpm test:e2e:parallel`.

## Changes made without network

Reading: `useCachedQuery` keeps the last results on the device. Writing (spec
`08-hors-ligne.md`): the list, the stores and the expenses change through an
outbox, online or not, so there is a single path to test.

```
useMakeChange ─► outbox (localStorage) ─► useSendChanges ─► mutation({ …args, changeId })
                    │                                          │ applyOnce: once per changeId
                    ▼                                          ▼
     applyItemChanges / applyStoreChanges /        the live query, which then
     applyExpenseChanges, on top of the saved  ◄── shows the same thing
     or live query results
```

- `src/features/offline/`: `changes.ts` (what can wait), `outbox.ts` (kept on
  the device, per person), `sync.ts` (sent one by one, in order),
  `use-outbox.ts` (the hooks).
- `convex/lib/applyOnce.ts` records each `changeId` in `appliedChanges`, in the
  transaction of the change: sending twice is safe.
- What is created without network is named by its `changeId` (`local-…`) until
  the server answers; the document keeps it as `clientId`. Use
  `clientId ?? _id` as a React key.
- An edited or removed expense carries the `version` it was made from; another
  one on the server refuses it with `CHANGED_MEANWHILE`.
- A refused change is shown by `RefusedChanges` until closed.

To make another mutation work offline: wrap its handler in `applyOnce` with
`...changeIdArg`, add it to `CHANGES`, show its effect in the feature's
`pending.ts`, and call it with `useMakeChange`. Disable its button with
`useCanChange()`; the button of anything else is disabled without
`useIsLive()` (`ConfirmButton` does it by itself), or Convex would queue each
tap and send them all when the network is back. Mutations keep
accepting the arguments of older versions: a phone can send a change weeks
later.

## Conventions

- Imports: `#/…` for `src/`, `#convex/…` for backend types and `api`.
- Forms: TanStack Form with `TextField` (`src/components/form/text-field.tsx`).
- The backend refuses an action with `appError(reason, message)`. The reason
  comes from `refusals` in `convex/lib/errors.ts`, which gives its code, and
  users read `m.refusals[reason]`: TypeScript requires a message for every
  reason in `en.ts` and `fr.ts` (UI-016). The `message` argument is for logs.
- Environment variables: backend ones are declared in
  `convex/convex.config.ts` and read through `env` from `_generated/server`.
  Frontend ones go through `src/lib/env.ts`.
- Queries never read the clock. Pass `now` from the client when needed.
