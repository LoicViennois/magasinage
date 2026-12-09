import type { Page } from "@playwright/test";
import {
  ADMIN,
  addItems,
  createGroup,
  expect,
  expectNoA11yViolations,
  newUserPage,
  open,
  test,
} from "./helpers";

// Runs against a production build (the "pwa" project of
// playwright.config.ts): the service worker only exists there.

test("the app shows an offline page without network, then recovers @UI-007 @UI-002 @UI-003", async ({
  page,
  context,
}) => {
  // A first visit installs the service worker and stores the app's files.
  await open(page, "/login");
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration())?.active?.state,
      ),
    )
    .toBe("activated");

  await context.setOffline(true);
  await page.goto("/forgot-password");
  await expect(
    page.getByRole("heading", { level: 1, name: "Hors connexion" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expectNoA11yViolations(page);

  // Wait for the reload to finish: the offline page only listens for the
  // network coming back once loaded, and the heading of the page being
  // replaced would satisfy the next assertion too early.
  await Promise.all([
    page.waitForEvent("load"),
    page.getByRole("button", { name: "Réessayer" }).click(),
  ]);
  await expect(
    page.getByRole("heading", { level: 1, name: "Hors connexion" }),
  ).toBeVisible();

  // The page reloads by itself when the network is back.
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(
    page.getByRole("heading", { name: "Hors connexion" }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: /lien/ })).toBeVisible();
});

/** Signs the e2e admin in and waits until the service worker controls the page. */
async function signInWithServiceWorker(page: Page) {
  await open(page, "/login");
  await page.getByLabel("E-mail", { exact: true }).first().fill(ADMIN.email);
  await page.getByLabel("Mot de passe").fill(ADMIN.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration())?.active?.state,
      ),
    )
    .toBe("activated");
}

/** Opens a new group whose list holds "Lait", and returns its address. */
async function openListWithMilk(page: Page) {
  await createGroup(page, `Hors ligne ${Date.now()}`);
  await addItems(page, "Lait");
  await expect(page.getByRole("checkbox", { name: "Lait" })).toBeVisible();
  return page.url();
}

test("a signed-in person opens their list without network, read-only until it is back @UI-007 @UI-002 @UI-003", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  const listUrl = await openListWithMilk(page);

  await page.context().setOffline(true);
  await page.goto(listUrl);
  const milk = page.getByRole("checkbox", { name: "Lait" });
  await expect(milk).toBeVisible();
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(banner).toBeVisible();
  await expect(milk).toBeDisabled();
  await expectNoA11yViolations(page);

  // The list is live again once the network answers.
  await page.context().setOffline(false);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await expect(milk).toBeEnabled();
  await milk.click();
  await expect(milk).toBeHidden();
});

test("a signed-in person who loses the network with the list open can no longer change it, even after a reload @UI-007", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await openListWithMilk(page);
  const milk = page.getByRole("checkbox", { name: "Lait" });
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(milk).toBeEnabled();

  await page.context().setOffline(true);
  await expect(banner).toBeVisible();
  await expect(milk).toBeDisabled();

  await page.reload();
  await expect(milk).toBeVisible();
  await expect(banner).toBeVisible();
  await expect(milk).toBeDisabled();

  await page.context().setOffline(false);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await expect(milk).toBeEnabled();
});

test("a signed-in person who reopens the app stays signed in while going back and forth @UI-007 @ACC-007", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  const listUrl = await openListWithMilk(page);
  const groups = page.getByRole("heading", { level: 1, name: "Vos groupes" });

  // Reopened, the app starts from the shell kept by the service worker.
  await page.goto("/");
  await expect(groups).toBeVisible();
  await page.locator(`a[href="${new URL(listUrl).pathname}"]`).click();
  await expect(page.getByRole("checkbox", { name: "Lait" })).toBeVisible();
  await page.goBack();
  await expect(groups).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("checkbox", { name: "Lait" })).toBeVisible();
  await page.goBack();
  await expect(groups).toBeVisible();
  await expect(page).not.toHaveURL(/\/login/);
});

test("signing out removes the lists from the device @UI-007", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  const listUrl = await openListWithMilk(page);

  await page.getByRole("button", { name: "Menu du compte" }).click();
  await page.getByRole("menuitem", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.context().setOffline(true);
  await page.goto(listUrl);
  await expect(
    page.getByRole("heading", { level: 1, name: "Hors connexion" }),
  ).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Lait" })).toHaveCount(0);
});

test("a signed-in person recovers automatically after transient auth token failures @UI-007", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  const listUrl = await openListWithMilk(page);

  // Fail the first 6 token requests (beyond immediate retries, simulating a
  // dead spot while the phone still reports online), then let them through.
  let failedTokens = 0;
  await page.route("**/api/auth/convex/token*", async (route) => {
    if (failedTokens < 6) {
      failedTokens += 1;
      await route.abort("failed");
      return;
    }
    await route.continue();
  });

  // Reopen from the precached app shell so Convex must fetch a fresh token.
  await page.goto(listUrl);
  const milk = page.getByRole("checkbox", { name: "Lait" });
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(milk).toBeVisible();

  // Without refreshing, auth recovers on its own and the list becomes live.
  await expect(milk).toBeEnabled({ timeout: 20_000 });
  await expect(banner).toBeHidden();
  await milk.click();
  await expect(milk).toBeHidden();
});

test("a signed-in person recovers automatically after a transient session fetch failure @UI-007", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  const listUrl = await openListWithMilk(page);

  // Fail get-session requests for 1.5 s at launch while navigator.onLine stays
  // true (longer than the WebSocket handshake), simulating a brief blip when
  // reopening the installed app.
  const failUntil = Date.now() + 1500;
  await page.route("**/api/auth/get-session*", async (route) => {
    if (Date.now() < failUntil) {
      await route.abort("failed");
      return;
    }
    await route.continue();
  });

  await page.goto(listUrl);
  const milk = page.getByRole("checkbox", { name: "Lait" });
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(milk).toBeVisible();

  // Without refreshing or switching tabs, the session recovers and goes live.
  await expect(milk).toBeEnabled({ timeout: 15_000 });
  await expect(banner).toBeHidden();
});
