import { expect, test, expectNoA11yViolations, open } from "./helpers";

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
