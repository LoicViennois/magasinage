import { expect, test as setup } from "@playwright/test";
import {
  ADMIN,
  ADMIN_STATE,
  expectNoA11yViolations,
  fillSignUp,
  linkFromEmail,
  newUserPage,
  open,
} from "./helpers";

// Runs before the other projects: creates the admin on first launch, or
// signs it in when the deployment already has it.
setup("admin account", async ({ browser }) => {
  const page = await newUserPage(browser);
  await open(page, "/login");

  if (new URL(page.url()).pathname === "/setup") {
    await expectNoA11yViolations(page);
    await fillSignUp(page, ADMIN, "Créer le compte administrateur");
    // Email is on, as in production: the address must be confirmed.
    await open(page, await linkFromEmail(ADMIN.email, /Confirm/));
  } else {
    await page.getByLabel("E-mail", { exact: true }).first().fill(ADMIN.email);
    await page.getByLabel("Mot de passe").fill(ADMIN.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    const failed = page.getByRole("alert");
    if (await failed.isVisible({ timeout: 3000 }).catch(() => false)) {
      throw new Error(
        "This deployment already has an admin that is not the e2e one. " +
          "Run the e2e tests on a fresh deployment (CI does), for example by " +
          "moving .convex/local aside while they run.",
      );
    }
  }

  await expect(
    page.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  await page.context().storageState({ path: ADMIN_STATE });
});
