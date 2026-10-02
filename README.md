# Magasinage

Liste de magasinage & comptabilité entre chums: shared shopping lists (à la Listonic) and shared expenses (à la Tricount) for friends and family. It combines TanStack Start (server rendering, file-based routing), Convex (realtime database and functions) and Better Auth, with users and data stored in Convex.

The demo app shows the pattern every app built from this template needs: **groups** with owners and members, **invite links**, and a **realtime shared list** per group. See [ARCHITECTURE.md](ARCHITECTURE.md) for the security model and a step-by-step recipe to add a feature.

## Start a new app from this template

1. Click **Use this template** on GitHub (or clone the repository).
2. Rename it: `pnpm run init:app --name "My app" --repo you/my-app` (also accepts `--short-name`, `--description`, `--locale fr|en`, `--theme-color`).
3. Replace `public/icon.svg` and run `pnpm run icons`.
4. Deploy with the button below from your own repository.

## Deploy on Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLoicViennois%2Fmagasinage&project-name=magasinage&repository-name=magasinage&products=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22convex%22%2C%22productSlug%22%3A%22convex%22%2C%22protocol%22%3A%22storage%22%7D%5D)

The button requests the Convex Marketplace integration while creating the Vercel project. Link or create a Convex project and grant the integration the required permissions. The build runs `convex deploy --cmd 'pnpm run build'`, then `auth:setup` configures `BETTER_AUTH_SECRET` and `SITE_URL` on that Convex deployment. The deploy key must be allowed to read and set Convex environment variables. Vercel production and branch URLs are detected automatically; set `APP_URL` in Vercel when using a custom frontend domain.

Then open the app right away: the first account created becomes the administrator (see [Accounts, guests and invitations](#accounts-guests-and-invitations)).

The first deploy must use a Convex deployment or preview deploy key provided by the integration. Each preview deployment gets its own auth secret and frontend URL when the build completes. A preview key needs to be scoped to the corresponding Convex project. Check the Convex integration settings if Vercel did not supply `CONVEX_DEPLOY_KEY`.

## Develop locally

Use Node 24 and pnpm 12, then:

```bash
pnpm install
pnpm dev
```

The Convex CLI creates or selects a development deployment. Before Vite starts, `auth:setup` creates a secret if absent and sets `SITE_URL` to `http://localhost:3000` if absent. The script is safe to rerun: it never rotates an existing secret. The generated `.env.local` supplies `CONVEX_DEPLOYMENT` and `VITE_CONVEX_URL`. If your Convex deployment uses a custom domain, set `VITE_CONVEX_SITE_URL` too. To change the frontend origin deliberately, set `APP_URL` when running `pnpm auth:setup`.

```bash
pnpm run lint        # ESLint
pnpm run check       # Prettier
pnpm run typecheck   # app and Convex functions
pnpm test            # convex-test authorization and unit tests
pnpm test:e2e        # Playwright + axe, starts its own local Convex backend
pnpm run build
```

The end-to-end tests start their own anonymous local Convex backend, so they need no Convex account. Install the browser once with `pnpm exec playwright install chromium`, and stop `pnpm dev` first. Because `convex dev` records its deployment in `.env.local`, the tests refuse to run when `.env.local` points to a cloud deployment: move it aside while they run, or rely on CI. The tests create their own admin on first launch, so they need a local deployment without another admin: move `.convex/local` aside if you use the local backend for development.

To get demo data locally, run `pnpm exec convex env set SEED_DEMO_DATA true` then `pnpm exec convex run seed:preview`.

To start fresh, run `pnpm db:clear`. It empties every table, including Better Auth accounts and sessions, of the deployment in `.env.local` and keeps environment variables. It lists the deployment and its tables, then asks you to type the deployment name. It refuses to run in CI, without an interactive terminal, when a deploy key or self-hosted URL is set, or when the deployment is not a `dev:`, `local:` or `anonymous:` deployment.

## Authentication

Better Auth handles the session through the TanStack Start `/api/auth/*` route. Its Convex component stores users, sessions, credentials and keys in Convex, and triggers mirror each user into the app `users` table. `BETTER_AUTH_SECRET` is generated inside the selected Convex deployment; preserve it across redeployments so existing keys and sessions remain valid.

When Resend is configured (see below), password accounts must verify their email address, and "forgot password" sends a reset link. Without Resend, accounts work unverified, which is only acceptable for local development.

### Accounts, guests and invitations

Nothing to configure:

- **First launch**: until an account exists, `/login` redirects to `/setup`. The account created there becomes the **admin**. Create it right after deploying, since the first visitor gets that role.
- **Group invite links** (any account, from a group's Members tab): a signed-out visitor can join as a **guest** with just a first name. Guests use the group's list in realtime but cannot create groups or invite. Their session is tied to that browser and lasts 30 days without use.
- **Guest to account**: from the banner or `/account`, a guest creates an account (password, Google or magic link) and keeps their groups. Signing in to an existing account from the same browser merges them too.
- **Sign-up links** (admin only, from `/account`): single-use links, valid for 7 days, to create an account without joining a group first.
- Nobody else can create an account: `/login` only signs in.

### Rate limiting

Better Auth stores its rate limit counters in Convex, with stricter limits on sign-in, sign-up, magic links and password resets. Limits are keyed by the client IP that Vercel sends in `x-forwarded-for`. The Convex HTTP endpoint (`*.convex.site/api/auth`) is public too, and a client calling it directly can choose that header, so treat these limits as protection against accidents and casual abuse, not determined attackers. App mutations are limited per user with `@convex-dev/rate-limiter` (see `convex/lib/rateLimit.ts`).

Better Auth supports [two factor authentication](https://www.better-auth.com/docs/plugins/2fa), which can be enabled when the app adds enrollment and recovery flows. It is not enabled by this starter.

### Optional sign-in methods

Set the following variables on the Convex deployment. The corresponding button appears when both values for that method are present:

| Method | Convex environment variables           | External configuration                                                                                                      |
| ------ | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Google | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Create an OAuth web client and register `https://<frontend-origin>/api/auth/callback/google` as an authorized redirect URI. |
| Email  | `AUTH_RESEND_KEY`, `AUTH_RESEND_FROM`  | Verify the sending domain with Resend. Enables magic links, email verification and password resets.                         |

Each preview origin needs its own Google redirect URI. Provider credentials and verified sending domains require setup outside the deploy button. The magic-link email is sent via Resend from the Convex backend.

TanStack Start keeps server rendering and server functions available. TanStack Query remains configured with Convex's query client for server rendering and client cache integration. The shared lists use Convex subscriptions for live updates.

## Install on a phone

The app is a Progressive Web App: open it on a phone and use "Add to Home Screen". The manifest is generated from `src/config.ts`. There is no service worker, because Convex data is realtime and an offline cache would only show stale lists.

## Deployment notes

The build command in `vercel.json` deploys Convex first because a Convex preview deployment does not exist until `convex deploy` has run. It then initializes Better Auth before Vercel publishes the frontend. For preview keys, `auth:setup` selects `preview/<VERCEL_GIT_COMMIT_REF>` explicitly. `SITE_URL` defaults to the first detected frontend URL and is updated automatically only when `APP_URL` is explicitly set. Set `APP_URL` to the preferred stable production origin for custom domains or multiple production aliases.

Each preview deployment is seeded with two demo accounts sharing a group: `ana@demo.example.com` and `bob@demo.example.com`, password `demo-password`. The seed only runs where `SEED_DEMO_DATA=true`, which `auth:setup` sets for preview keys only. The first seeded account (Ana) is the admin of each preview.

The server adapter derives the standard `*.convex.site` HTTP endpoint from `VITE_CONVEX_URL`. Set `VITE_CONVEX_SITE_URL` explicitly for a custom Convex domain.
