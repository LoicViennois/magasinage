# Magasinage

Liste de magasinage & comptabilité entre chums: shared shopping lists and shared expenses for friends and family.

Built with TanStack Start, Convex (realtime database and functions) and Better Auth. See [ARCHITECTURE.md](ARCHITECTURE.md) for the security model and how to add a feature.

## Develop locally

Use Node 24 and pnpm 12:

```bash
pnpm install
pnpm dev
```

`pnpm dev` creates a Convex dev deployment and its auth secret on first run.

```bash
pnpm run lint && pnpm run check && pnpm run typecheck
pnpm test              # unit and authorization tests (parallel across CPUs)
pnpm test:e2e:parallel # full Playwright + axe suite across isolated local stacks (auto-scaled to CPUs & RAM; override with E2E_SHARDS=<n>)
pnpm test:e2e          # single-stack Playwright + axe (useful for targeted runs with -g)
pnpm specs:check       # every requirement in specs/ is traced to its tests
pnpm test:e2e:report   # e2e with videos and traces, opens the HTML report
```

What the app must do is written in [specs/](specs/README.md). Each pull request gets a comment with the compliance matrix: which requirements pass, fail or have no test, and which kinds of tests cover them.

`pnpm test:e2e` refuses to run while `.env.local` points to a cloud deployment: move it aside, or rely on CI. Install the browser once with `pnpm exec playwright install chromium`.

Email works in the e2e tests as in production, but nothing leaves the machine: `scripts/fake-resend.mjs` stands in for the Resend API on port 3221, and `scripts/e2e-email.mjs` points the local backend at it (`AUTH_RESEND_URL`). Tests read the emails with `linkFromEmail` from `e2e/helpers.ts`. No Resend key or GitHub secret is needed.

- Demo data: `pnpm exec convex env set SEED_DEMO_DATA true` and `pnpm exec convex env set DEMO_PASSWORD <password>`, then `pnpm exec convex run seed:preview`.
- Reset: `pnpm db:clear` empties every table of a dev or local deployment, after confirmation.

## Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLoicViennois%2Fmagasinage&project-name=magasinage&repository-name=magasinage&products=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22convex%22%2C%22productSlug%22%3A%22convex%22%2C%22protocol%22%3A%22storage%22%7D%5D)

The button sets up Vercel with the Convex integration. Each build deploys Convex, then configures `BETTER_AUTH_SECRET` and `SITE_URL`. Set `APP_URL` in Vercel when using a custom domain.

Preview deployments are seeded with two accounts sharing a group: `alice@loicviennois.dev` (admin) and `bob@loicviennois.dev` (user). Their password is the `DEMO_PASSWORD` environment variable, set in Vercel for the Preview environment only and never committed. Without it, previews build without demo accounts.

The Convex free plan caps how many deployments exist at once, previews included. The `Convex previews` workflow deletes a branch's preview when its pull request closes, and every night deletes the previews of branches with no open pull request (run it by hand with "dry run" to see what it would delete). It needs a Convex team access token (Team Settings, Access Tokens) in the `CONVEX_MANAGEMENT_TOKEN` repository secret, and the `CONVEX_PROJECT` repository variable set to `<team-slug>/<project-slug>` as in the dashboard's URL. Without the secret, the workflow skips.

## Accounts

- **First launch**: `/setup` creates the **admin** account. Do it right after deploying.
- **Group invite links**: visitors join as **guests** with just a first name. Guests can later create an account and keep their groups.
- **Sign-up links**: admin only, from `/account`, single use, valid 7 days.
- Nobody else can sign up.

Optional email features, enabled by setting both variables in Vercel: each build copies them to the Convex deployment, where the email code runs. Setting them directly on the Convex deployment also works.

| Method | Variables                             | Setup                                                                       |
| ------ | ------------------------------------- | --------------------------------------------------------------------------- |
| Email  | `AUTH_RESEND_KEY`, `AUTH_RESEND_FROM` | Verified Resend domain. Enables magic links, email verification and resets. |

Auth endpoints and app mutations are rate limited. The limits stop accidents and casual abuse, not determined attackers.

## Install on a phone

Open the app and use "Add to Home Screen". There is no offline mode: data is realtime.

## License

[MIT](LICENSE)
