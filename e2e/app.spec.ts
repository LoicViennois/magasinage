import { expect, test } from "@playwright/test";
import {
  ADMIN_STATE,
  expectNoA11yViolations,
  fillSignUp,
  newUserPage,
  open,
  uniqueEmail,
} from "./helpers";

test.describe("signed out", () => {
  test("protected pages redirect to an accessible sign-in page", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login\?redirect=%2F/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expectNoA11yViolations(page);
  });

  test("strangers cannot create an account", async ({ page }) => {
    await open(page, "/login");
    await expect(page.getByRole("tab", { name: /Créer/ })).toHaveCount(0);
    await expect(page.getByLabel("Nom", { exact: true })).toHaveCount(0);
    // Setup is closed once the admin exists.
    await open(page, "/setup");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("the app is installable", async ({ page, request }) => {
    await open(page, "/login");
    const href = await page
      .locator('link[rel="manifest"]')
      .getAttribute("href");
    const manifest = (await (await request.get(href ?? "")).json()) as {
      icons: Array<{ src: string }>;
    };
    expect(manifest).toMatchObject({ display: "standalone", start_url: "/" });
    for (const icon of manifest.icons) {
      expect((await request.get(icon.src)).ok()).toBe(true);
    }
  });

  test("forgot password page is accessible", async ({ page }) => {
    await open(page, "/forgot-password");
    await expectNoA11yViolations(page);
  });

  test("unknown invite links are explained", async ({ page }) => {
    await open(page, "/invite/not-a-token");
    await expect(page.getByRole("alert")).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

test("the admin shares a group with a guest, who later creates an account", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await admin.getByLabel("Nom du nouveau groupe").fill("Famille");
  await admin.getByRole("button", { name: "Créer le groupe" }).click();
  await expect(
    admin.getByRole("heading", { level: 1, name: "Famille" }),
  ).toBeVisible();
  await admin.getByLabel("Ajouter un élément").fill("Lait");
  await admin.getByRole("button", { name: "Ajouter" }).click();
  await expect(admin.getByText("Lait")).toBeVisible();
  await expectNoA11yViolations(admin);

  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await admin
    .getByRole("textbox", { name: "Lien d’invitation" })
    .inputValue();
  await expectNoA11yViolations(admin);

  // A guest joins without an account.
  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await expectNoA11yViolations(guest);
  await guest.getByLabel("Votre prénom").fill("Gus");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(guest.getByText("Lait")).toBeVisible();

  // Realtime: the guest checks the item, the admin sees it done.
  await guest.getByRole("checkbox", { name: "Lait" }).click();
  await admin.getByRole("tab", { name: "Liste" }).click();
  await expect(admin.getByRole("heading", { name: "Fait (1)" })).toBeVisible();

  // Guests see their groups but cannot create one.
  await open(guest, "/");
  await expect(guest.getByRole("link", { name: /Famille/ })).toBeVisible();
  await expect(guest.getByLabel("Nom du nouveau groupe")).toHaveCount(0);
  await expectNoA11yViolations(guest);

  // The guest creates an account and keeps the group.
  await guest.getByRole("link", { name: "Créer un compte" }).click();
  await expect(guest.getByLabel("Nom", { exact: true })).toHaveValue("Gus");
  await expectNoA11yViolations(guest);
  await fillSignUp(
    guest,
    { name: "Gus", email: uniqueEmail("gus"), password: "password1234" },
    "Créer le compte",
  );
  await expect(
    guest.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  await expect(guest.getByRole("link", { name: /Famille/ })).toBeVisible();
  await expect(guest.getByLabel("Nom du nouveau groupe")).toBeVisible();
});

test("the admin invites a friend to create an account without a group", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  await admin
    .getByRole("button", { name: "Créer un lien d’inscription" })
    .click();
  const signupLink = await admin
    .getByRole("textbox", { name: "Lien d’inscription" })
    .inputValue();
  await expectNoA11yViolations(admin);

  const friend = await newUserPage(browser);
  await open(friend, signupLink);
  await expectNoA11yViolations(friend);
  await fillSignUp(
    friend,
    { name: "Zoé", email: uniqueEmail("zoe"), password: "password1234" },
    "Créer le compte",
  );
  await expect(
    friend.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  // A real account: no guest banner, and it can create groups.
  await expect(friend.getByLabel("Nom du nouveau groupe")).toBeVisible();

  // The link works only once.
  const stranger = await newUserPage(browser);
  await open(stranger, signupLink);
  await expect(stranger.getByRole("alert")).toBeVisible();
});
