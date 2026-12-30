import type { Locator, Page } from "@playwright/test";
import { devices } from "@playwright/test";
import {
  expect,
  test,
  ADMIN,
  ADMIN_STATE,
  addItems,
  addStores,
  doneOrganizing,
  organizeList,
  storeAction,
  copyInviteLink,
  createGroup,
  emailsTo,
  createSignupLink,
  expectNoA11yViolations,
  fillSignUp,
  linkFromEmail,
  newUserPage,
  open,
  swipe,
  uniqueEmail,
} from "./helpers";

test.describe("signed out", () => {
  test("protected pages redirect to an accessible sign-in page @ACC-007 @UI-002 @UI-003", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login\?redirect=%2F/);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expectNoA11yViolations(page);
  });

  test("signing in returns to the requested page without reloading it @ACC-007", async ({
    browser,
  }) => {
    const page = await newUserPage(browser);
    await open(page, "/account");
    await expect(page).toHaveURL(/\/login\?redirect=%2Faccount/);
    // A full page load would drop this marker.
    await page.evaluate(() => {
      document.documentElement.dataset.sameDocument = "true";
    });
    await page.getByLabel("E-mail", { exact: true }).first().fill(ADMIN.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(ADMIN.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Compte" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.locator("html")).toHaveAttribute(
      "data-same-document",
      "true",
    );
  });

  test("going back to the sign-in page once signed in opens the requested page @ACC-007", async ({
    browser,
  }) => {
    const page = await newUserPage(browser);
    await open(page, "/account");
    await page.getByLabel("E-mail", { exact: true }).first().fill(ADMIN.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(ADMIN.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Compte" }),
    ).toBeVisible();

    // A sign-in page left in the history, as after a sign-in link opened
    // in the installed app.
    await open(page, "/login?redirect=%2Faccount");
    await expect(
      page.getByRole("heading", { level: 1, name: "Compte" }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/account$/);
  });

  test("strangers cannot create an account @ACC-001 @ACC-002", async ({
    page,
  }) => {
    await open(page, "/login");
    await expect(page.getByRole("tab", { name: /Créer/ })).toHaveCount(0);
    await expect(page.getByLabel("Nom", { exact: true })).toHaveCount(0);
    // Setup is closed once the admin exists.
    await open(page, "/setup");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("the theme follows the system and remembers the user's choice @UI-001 @UI-002", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await open(page, "/login");
    const html = page.locator("html");
    await expect(html).toHaveClass(/\bdark\b/);
    await expectNoA11yViolations(page);

    await page.getByRole("button", { name: "Thème" }).click();
    await page.getByRole("menuitemradio", { name: "Clair" }).click();
    await expect(html).not.toHaveClass(/\bdark\b/);

    await open(page, "/login");
    await expect(html).not.toHaveClass(/\bdark\b/);

    await page.getByRole("button", { name: "Thème" }).click();
    await page.getByRole("menuitemradio", { name: "Système" }).click();
    await expect(html).toHaveClass(/\bdark\b/);
  });
  test("signed out, the top bar links to the code and the other projects, then the account menu replaces them @UI-013", async ({
    browser,
  }) => {
    const page = await newUserPage(browser);
    await open(page, "/login");
    const banner = page.getByRole("banner");
    const home = banner.getByRole("link", {
      name: "D’autres projets de Loïc Viennois",
    });
    const github = banner.getByRole("link", { name: "Code source sur GitHub" });
    await expect(home).toHaveAttribute("href", "https://www.loicviennois.com/");
    await expect(github).toHaveAttribute(
      "href",
      "https://github.com/LoicViennois/magasinage",
    );
    await expectNoA11yViolations(page);

    await page.getByLabel("E-mail", { exact: true }).first().fill(ADMIN.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(ADMIN.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(
      banner.getByRole("button", { name: "Menu du compte" }),
    ).toBeVisible();
    await expect(home).toHaveCount(0);
    await expect(github).toHaveCount(0);
  });

  test("tapping the page's background drops produce there @UI-014", async ({
    page,
  }) => {
    await open(page, "/login");
    await expect(page.getByTestId("produce-field")).toBeAttached();
    const added = page.getByTestId("added-produce").locator("path");
    await expect(added).toHaveCount(0);

    const viewport = page.viewportSize()!;
    await page.mouse.click(viewport.width / 2, viewport.height - 40);
    await expect(added).toHaveCount(1);

    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(added).toHaveCount(1);
  });

  test("tapping the bottom backdrop of a group page on mobile drops produce @UI-014", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Fond mobile");
    const bar = admin.locator("[data-slot=bottom-tab-bar]");
    await expect(bar).toBeVisible();

    const added = admin.getByTestId("added-produce").locator("path");
    await expect(added).toHaveCount(0);

    // Tap the empty bottom padding inside the tab panel (pb-20 on mobile).
    const panel = admin.locator("[data-slot=tabs-content]:visible");
    const panelBox = await panel.boundingBox();
    expect(panelBox).not.toBeNull();
    await admin.mouse.click(
      panelBox!.x + panelBox!.width / 2,
      panelBox!.y + panelBox!.height - 16,
    );
    await expect(added).toHaveCount(1);

    // Tap the bottom spacer inside the Tabs root (above the bottom tab bar).
    const tabs = admin.locator("[data-slot=tabs]");
    const tabsBox = await tabs.boundingBox();
    expect(tabsBox).not.toBeNull();
    await admin.mouse.click(
      tabsBox!.x + tabsBox!.width / 2,
      tabsBox!.y + tabsBox!.height - 16,
    );
    await expect(added).toHaveCount(2);

    // Tapping a control (a bottom bar tab) still drops nothing.
    await bar.getByRole("tab", { name: "Comptes" }).click();
    await expect(added).toHaveCount(2);
  });

  test("folding the done items by their title drops no produce @UI-014", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Fond et faits");
    await addItems(admin, "Fraises");
    await admin.getByRole("checkbox", { name: "Fraises" }).click();

    const done = admin.getByRole("region", { name: "Fait" });
    const toggle = done.getByRole("button", { name: /^Fait/ });
    const title = done.getByRole("heading", { name: /^Fait/ });
    const added = admin.getByTestId("added-produce").locator("path");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(added).toHaveCount(0);

    await title.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(added).toHaveCount(0);

    await title.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(added).toHaveCount(0);

    // The count, at the other end of the title, folds the items too.
    await done.locator("[data-count]").click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(added).toHaveCount(0);
  });

  test("the top bar opens About, signed out and signed in @UI-015", async ({
    browser,
  }) => {
    const page = await newUserPage(browser);
    await open(page, "/login");
    const banner = page.getByRole("banner");
    const about = banner.getByRole("button", { name: "À propos" });
    await about.click();

    const dialog = page.getByRole("dialog", { name: "À propos" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Magasinage");
    await expect(dialog.getByTestId("commit-link")).toHaveAttribute(
      "href",
      /^https:\/\/github\.com\/LoicViennois\/magasinage/,
    );
    await expect(
      dialog.getByRole("link", { name: "Loïc Viennois" }),
    ).toHaveAttribute("href", "https://www.loicviennois.com/");
    await expect(
      dialog.getByRole("link", { name: "Ouvrir une issue sur GitHub" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/LoicViennois/magasinage/issues/new",
    );
    await expect(
      dialog.getByRole("link", { name: "contact@loicviennois.com" }),
    ).toHaveAttribute("href", /^mailto:contact@loicviennois\.com/);
    await expect(
      dialog.getByRole("link", { name: "Me soutenir sur GitHub Sponsors" }),
    ).toHaveAttribute("href", "https://github.com/sponsors/LoicViennois");
    await expect(
      dialog.getByRole("link", { name: "licence MIT" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/LoicViennois/magasinage/blob/main/LICENSE",
    );
    await expectNoA11yViolations(page);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.getByLabel("E-mail", { exact: true }).first().fill(ADMIN.email);
    await page.getByLabel("Mot de passe", { exact: true }).fill(ADMIN.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(
      banner.getByRole("button", { name: "Menu du compte" }),
    ).toBeVisible();
    await about.click();
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("link", { name: "licence MIT" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

test("the account page puts its title on the awning", async ({ browser }) => {
  const page = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(page, "/");
  await page.getByRole("button", { name: "Menu du compte" }).click();
  await page.getByRole("menuitem", { name: "Compte" }).click();

  const banner = page.getByRole("banner");
  await expect(
    banner.getByRole("heading", { level: 1, name: "Compte" }),
  ).toBeVisible();
  await expect(banner.getByText("Magasinage")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expectNoA11yViolations(page);

  await banner.getByRole("link", { name: "Retour" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  await expect(banner.getByText("Magasinage")).toBeVisible();
});

test("the launch screen uses the app's green in both themes @UI-010", async ({
  page,
}) => {
  await open(page, "/login");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = (await (await page.request.get(href ?? "")).json()) as {
    background_color: string;
    theme_color: string;
  };
  expect(manifest.background_color).toBe("#047857");
  expect(manifest.background_color).toBe(manifest.theme_color);
});

test("the app can be installed on the home screen @UI-006", async ({
  page,
}) => {
  await open(page, "/login");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBeTruthy();
  const response = await page.request.get(href ?? "");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain(
    "application/manifest+json",
  );
  const manifest = (await response.json()) as {
    icons: Array<{ src: string; sizes: string; purpose?: string }>;
  };
  expect(manifest).toMatchObject({
    id: "/",
    short_name: "Magasinage",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#047857",
  });
  const icon = (sizes: string, purpose: string) =>
    manifest.icons.find(
      (i) =>
        i.sizes === sizes && (i.purpose ?? "any").split(" ").includes(purpose),
    );
  const icons = [
    icon("192x192", "any"),
    icon("512x512", "any"),
    icon("512x512", "maskable"),
  ];
  for (const found of icons) {
    expect(found).toBeDefined();
    const image = await page.request.get(found?.src ?? "");
    expect(image.ok()).toBe(true);
    expect(image.headers()["content-type"]).toBe("image/png");
  }

  // iOS reads its icon and title from the page rather than the manifest.
  const touchIcon = await page
    .locator('link[rel="apple-touch-icon"]')
    .getAttribute("href");
  expect((await page.request.get(touchIcon ?? "")).ok()).toBe(true);
  await expect(
    page.locator('meta[name="apple-mobile-web-app-title"]'),
  ).toHaveAttribute("content", "Magasinage");
});

test("the admin shares a group with a guest, who later creates an account @GRP-001 @INV-003 @ITM-001 @ACC-003 @ACC-006 @ACC-009 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Famille");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Famille" }),
  ).toBeVisible();
  await addItems(admin, "Lait");
  await expect(admin.getByText("Lait")).toBeVisible();
  await expectNoA11yViolations(admin);

  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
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
  await expect(
    guest.getByRole("button", { name: "Créer un groupe" }),
  ).toHaveCount(0);
  await expectNoA11yViolations(guest);

  // The guest creates an account and keeps the group.
  await guest.getByRole("link", { name: "Créer un compte" }).click();
  await expect(guest.getByLabel("Nom", { exact: true })).toHaveValue("Gus");
  await expectNoA11yViolations(guest);
  const gusEmail = uniqueEmail("gus");
  await fillSignUp(
    guest,
    { name: "Gus", email: gusEmail, password: "password1234" },
    "Créer le compte",
  );
  // Confirming the address from the same browser keeps the guest's groups.
  await open(guest, await linkFromEmail(gusEmail, /Confirm/));
  await expect(
    guest.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  await expect(guest.getByRole("link", { name: /Famille/ })).toBeVisible();
  await expect(
    guest.getByRole("button", { name: "Créer un groupe" }),
  ).toBeVisible();
});

test("each member of a group has their own color, and the header avatar wears mine @GRP-010 @GRP-013", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Couleurs");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);

  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await guest.getByLabel("Votre prénom").fill("Lola");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(guest.getByRole("tab", { name: "Liste" })).toBeVisible();

  const background = (row: Locator) =>
    row
      .locator('[data-slot="avatar-fallback"]')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  const rowOf = (page: Page, text: string) =>
    page
      .getByRole("region", { name: /membres/i })
      .getByRole("listitem")
      .filter({ hasText: text });
  await expect(rowOf(admin, "Lola")).toBeVisible();
  const mine = await background(rowOf(admin, "(vous)"));
  const lola = await background(rowOf(admin, "Lola"));
  expect(mine).not.toBe(lola);

  // The header avatar is the signed-in member's color in this group, and
  // the guest sees the same colors for the same members.
  expect(
    await background(admin.getByRole("button", { name: "Menu du compte" })),
  ).toBe(mine);
  await guest.getByRole("tab", { name: "Membres" }).click();
  await expect(rowOf(guest, "(vous)")).toBeVisible();
  expect(await background(rowOf(guest, "(vous)"))).toBe(lola);
  expect(await background(rowOf(guest, ADMIN.name))).toBe(mine);
});

test("an owner confirms before removing a member, who loses access at once @GRP-007", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Colocation");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);

  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await guest.getByLabel("Votre prénom").fill("Rémi");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();

  const members = admin.getByRole("region", { name: /membres/i });
  const remove = admin.getByRole("button", {
    name: "Retirer Rémi du groupe",
  });
  await expect(remove).toBeVisible();

  // Cancelling keeps Rémi in the group.
  await remove.click();
  const dialog = admin.getByRole("alertdialog", {
    name: "Retirer Rémi du groupe",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Rémi");
  await expectNoA11yViolations(admin);
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await expect(dialog).toBeHidden();
  await expect(members.getByText("Rémi")).toBeVisible();

  // Confirming removes him.
  await remove.click();
  await expect(guest.getByRole("tab", { name: "Liste" })).toBeVisible();
  await dialog.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(members.getByText("Rémi")).toHaveCount(0);

  // The group closes on Rémi's screen, without a reload.
  await expect(guest.getByText(/vous n’en faites pas partie/)).toBeVisible();
  await expect(guest.getByRole("tab", { name: "Liste" })).toHaveCount(0);
  await open(guest, "/");
  await expect(guest.getByRole("link", { name: /Colocation/ })).toHaveCount(0);
});

test("a member with an account joins, invites, becomes an owner, then the first owner leaves and the group is deleted @INV-001 @INV-005 @GRP-002 @GRP-003 @GRP-004 @GRP-006 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, "Bob");
  const bob = await newUserPage(browser);
  await open(bob, signupLink);
  const email = uniqueEmail("bob");
  await fillSignUp(
    bob,
    { name: "Bob", email, password: "password1234" },
    "Créer le compte",
  );
  await open(bob, await linkFromEmail(email, /Confirm/));
  await expect(
    bob.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();

  const name = `Relais ${Date.now()}`;
  await open(admin, "/");
  await createGroup(admin, name);
  await expect(admin.getByRole("heading", { level: 1, name })).toBeVisible();
  const groupUrl = new URL(admin.url()).pathname;

  // Knowing the address of the group gives Bob nothing.
  await open(bob, groupUrl);
  await expect(bob.getByText(/vous n’en faites pas partie/)).toBeVisible();
  await expect(bob.getByRole("tab", { name: "Liste" })).toHaveCount(0);

  // The invite link does.
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const firstLink = await copyInviteLink(admin);
  await open(bob, firstLink);
  await bob.getByRole("button", { name: "Rejoindre le groupe" }).click();
  await expect(bob.getByRole("heading", { level: 1, name })).toBeVisible();

  // A simple member can invite too: Bob replaces the link with his own.
  await bob.getByRole("tab", { name: "Membres" }).click();
  await bob.getByRole("button", { name: "Supprimer le lien" }).click();
  await bob
    .getByRole("alertdialog")
    .getByRole("button", { name: "Supprimer le lien" })
    .click();
  await bob.getByRole("button", { name: "Créer un lien d’invitation" }).click();
  expect(await copyInviteLink(bob)).not.toBe(firstLink);

  // But he manages neither the group nor its members.
  const deleteGroup = bob.getByRole("button", { name: "Supprimer le groupe" });
  await expect(
    bob.getByRole("button", { name: "Quitter le groupe" }),
  ).toBeVisible();
  await expect(deleteGroup).toHaveCount(0);
  await expect(bob.getByRole("listitem").filter({ hasText: "Bob" })).toHaveText(
    /\(vous\)/,
  );
  await expect(bob.getByRole("button", { name: /^Retirer / })).toHaveCount(0);
  await expect(bob.getByRole("button", { name: /^Nommer / })).toHaveCount(0);

  // The only owner cannot leave.
  const leave = async () => {
    await admin.getByRole("button", { name: "Quitter le groupe" }).click();
    await admin
      .getByRole("alertdialog")
      .getByRole("button", { name: "Quitter le groupe" })
      .click();
  };
  await leave();
  await expect(admin.getByText(/n’est pas possible/)).toBeVisible();
  await open(admin, groupUrl);
  await expect(admin.getByRole("heading", { level: 1, name })).toBeVisible();

  // Once Bob is an owner, the admin can.
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin.getByRole("button", { name: "Nommer Bob propriétaire" }).click();
  await expect(
    admin.getByRole("listitem").filter({ hasText: "Bob" }),
  ).toContainText("Propriétaire");
  await expectNoA11yViolations(admin);
  await leave();
  await expect(
    admin.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  await expect(admin.getByRole("link", { name })).toHaveCount(0);

  // Bob, now the owner, deletes the group.
  await deleteGroup.click();
  await expectNoA11yViolations(bob);
  await bob
    .getByRole("alertdialog")
    .getByRole("button", { name: "Supprimer le groupe" })
    .click();
  await expect(
    bob.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  await expect(bob.getByRole("link", { name })).toHaveCount(0);
});

test("a group needs a name @GRP-005 @UI-005", async ({ browser }) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "   ");
  await expect(admin.getByText("Saisissez un nom de groupe.")).toBeVisible();
  await expect(admin.getByLabel("Nom du nouveau groupe")).toBeFocused();
  expect(new URL(admin.url()).pathname).toBe("/");
});

test("an invented invite link is refused @INV-002", async ({ browser }) => {
  const page = await newUserPage(browser);
  await open(page, "/invite/inconnu");
  await expect(
    page.getByText("Ce lien d’invitation est invalide ou a expiré."),
  ).toBeVisible();
  await expect(page.getByLabel("Votre prénom")).toHaveCount(0);
});

test("the admin invites a friend to create an account without a group @ACC-004 @ACC-005 @ACC-009 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, "Zoé");
  await expectNoA11yViolations(admin);

  const friend = await newUserPage(browser);
  await open(friend, signupLink);
  await expectNoA11yViolations(friend);
  const zoeEmail = uniqueEmail("zoe");
  await fillSignUp(
    friend,
    { name: "Zoé", email: zoeEmail, password: "password1234" },
    "Créer le compte",
  );
  await open(friend, await linkFromEmail(zoeEmail, /Confirm/));
  await expect(
    friend.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  // A real account: no guest banner, and it can create groups.
  await expect(
    friend.getByRole("button", { name: "Créer un groupe" }),
  ).toBeVisible();

  // The link works only once.
  const stranger = await newUserPage(browser);
  await open(stranger, signupLink);
  await expect(stranger.getByRole("alert")).toBeVisible();
});

test("a guest creates an account from a sign-up link and keeps their groups @ACC-005 @ACC-009", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Voisins");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Voisins" }),
  ).toBeVisible();
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);

  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await guest.getByLabel("Votre prénom").fill("Lou");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(guest.getByRole("tab", { name: "Liste" })).toBeVisible();
  await open(guest, "/");
  await expect(guest.getByRole("link", { name: /Voisins/ })).toBeVisible();

  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, "Lou");

  // The guest signs up from the link, in the browser of their guest session.
  await open(guest, signupLink);
  await expectNoA11yViolations(guest);
  const louEmail = uniqueEmail("lou");
  await fillSignUp(
    guest,
    { name: "Lou", email: louEmail, password: "password1234" },
    "Créer le compte",
  );
  await open(guest, await linkFromEmail(louEmail, /Confirm/));
  await expect(
    guest.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
  await expect(guest.getByRole("link", { name: /Voisins/ })).toBeVisible();
  await expect(
    guest.getByRole("button", { name: "Créer un groupe" }),
  ).toBeVisible();

  // The link is used up, even though the guest did not need it.
  const stranger = await newUserPage(browser);
  await open(stranger, signupLink);
  await expect(stranger.getByRole("alert")).toBeVisible();
});

test("signing up from a sign-up link asks to confirm the email, not that the link is used @ACC-005", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, "Noé");

  const friend = await newUserPage(browser);
  await open(friend, signupLink);
  await fillSignUp(
    friend,
    { name: "Noé", email: uniqueEmail("noe"), password: "password1234" },
    "Créer le compte",
  );

  // Wait until the sign-up has consumed the link.
  const stranger = await newUserPage(browser);
  await open(stranger, signupLink);
  await expect(stranger.getByRole("alert")).toBeVisible();

  // The page that signed up still asks to confirm the email address.
  await expect(
    friend.getByRole("status").filter({ hasText: "confirmez votre adresse" }),
  ).toBeVisible();
  await expect(friend.getByRole("alert")).toHaveCount(0);
});

test("a sign-up link has the buttons of an invite link @ACC-004 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await admin.addInitScript(() => {
    const shared: Array<ShareData> = [];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: (data: ShareData) => {
        shared.push(data);
        return Promise.resolve();
      },
    });
  });
  await open(admin, "/account");

  const linkName = `Léa ${Date.now()}`;
  const signupLink = await createSignupLink(admin, linkName);

  // The link is shown as buttons, not as a text field.
  await expect(admin.getByRole("textbox", { name: /Lien/ })).toHaveCount(0);
  const card = admin.getByRole("region", { name: `Lien pour ${linkName}` });
  await expect(card.getByText(/^Expire le /)).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Copier le lien" }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);

  await card.getByRole("button", { name: "Partager" }).click();
  const shared = await admin.evaluate(
    () => (window as unknown as { shared: Array<ShareData> }).shared,
  );
  expect(shared).toHaveLength(1);
  expect(shared[0].url).toBe(signupLink);

  // Deleting the link asks first, then takes it away.
  await card.getByRole("button", { name: "Supprimer le lien" }).click();
  await admin
    .getByRole("alertdialog")
    .getByRole("button", { name: "Supprimer le lien" })
    .click();
  await expect(card).toHaveCount(0);
  await expect(
    admin.getByRole("listitem").filter({ hasText: linkName }),
  ).toHaveCount(0);
});

test("the admin keeps track of used sign-up links @ACC-013 @ACC-004 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");

  // A link needs a name.
  await admin
    .getByRole("button", { name: "Créer un lien d’inscription" })
    .click();
  await expect(admin.getByText("Donnez un nom au lien.")).toBeVisible();

  const linkName = `Zoé ${Date.now()}`;
  const signupLink = await createSignupLink(admin, linkName);
  const row = admin.getByRole("listitem").filter({ hasText: linkName });
  await expect(row.getByText("En attente")).toBeVisible();
  await expect(
    row.getByRole("button", { name: `Révoquer le lien pour ${linkName}` }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);

  const friend = await newUserPage(browser);
  await open(friend, signupLink);
  const email = uniqueEmail("zoe");
  await fillSignUp(
    friend,
    { name: "Zoé Martin", email, password: "password1234" },
    "Créer le compte",
  );
  await open(friend, await linkFromEmail(email, /Confirm/));
  await expect(
    friend.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();

  // The used link stays listed until the admin deletes it.
  await open(admin, "/account");
  await expect(row.getByText("Utilisé", { exact: true })).toBeVisible();
  await expect(row.getByText(/Par Zoé Martin le/)).toBeVisible();
  await expectNoA11yViolations(admin);
  await row
    .getByRole("button", { name: `Supprimer le lien pour ${linkName}` })
    .click();
  await expect(row).toHaveCount(0);
});

test("a user resets a forgotten password @ACC-008", async ({ browser }) => {
  // Rita gets an account from a sign-up link.
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, "Rita");
  const email = uniqueEmail("rita");
  const rita = await newUserPage(browser);
  await open(rita, signupLink);
  await fillSignUp(
    rita,
    { name: "Rita", email, password: "old-password-1234" },
    "Créer le compte",
  );
  await open(rita, await linkFromEmail(email, /Confirm/));
  await expect(
    rita.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();

  // On another device, she asks for a reset link.
  const device = await newUserPage(browser);
  await open(device, "/login");
  await device.getByRole("link", { name: "Mot de passe oublié ?" }).click();
  await expect(device).toHaveURL(/\/forgot-password/);
  // The URL changes before the page's code has loaded and replaced the login form.
  await expect(
    device.getByRole("heading", {
      level: 1,
      name: "Réinitialiser le mot de passe",
    }),
  ).toBeVisible();
  await device.getByLabel("E-mail", { exact: true }).fill(email);
  await device.getByRole("button", { name: "Envoyer le lien" }).click();
  await expect(device.getByText(/un lien de réinitialisation/)).toBeVisible();
  await expectNoA11yViolations(device);

  // The emailed link lets her choose a new password.
  await open(device, await linkFromEmail(email, /Réinitialisez/));
  await device.getByLabel("Nouveau mot de passe").fill("new-password-5678");
  await device.getByRole("button", { name: "Mettre à jour" }).click();
  await expect(device.getByText(/mot de passe a été mis à jour/)).toBeVisible();
  await expectNoA11yViolations(device);

  // The old password no longer works; the new one does.
  const signIn = async (password: string) => {
    await open(device, "/login");
    await device.getByLabel("E-mail", { exact: true }).first().fill(email);
    await device.getByLabel("Mot de passe", { exact: true }).fill(password);
    await device.getByRole("button", { name: "Se connecter" }).click();
  };
  await signIn("old-password-1234");
  await expect(device.getByRole("alert")).toBeVisible();
  await signIn("new-password-5678");
  await expect(
    device.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
});

test("a sign-in link is only emailed to an existing account @ACC-011", async ({
  browser,
}) => {
  const requestLink = async (page: Page, email: string) => {
    await open(page, "/login");
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page
      .getByRole("button", { name: "Recevoir un lien de connexion" })
      .click();
    await expect(
      page.getByText(/un lien de connexion vous attend/),
    ).toBeVisible();
  };

  // Zoé has no account: same message, but no email. The link is sent
  // before the page answers, so there is nothing to wait for.
  const zoe = await newUserPage(browser);
  const unknown = uniqueEmail("zoe");
  await requestLink(zoe, unknown);
  expect(await emailsTo(unknown)).toEqual([]);

  // Lina gets an account from a sign-up link.
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, "Lina");
  const email = uniqueEmail("lina");
  const signup = await newUserPage(browser);
  await open(signup, signupLink);
  await fillSignUp(
    signup,
    { name: "Lina", email, password: "password-1234" },
    "Créer le compte",
  );
  await open(signup, await linkFromEmail(email, /Confirm/));
  await expect(
    signup.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();

  // On another device, she asks for a link, which signs her in.
  const lina = await newUserPage(browser);
  await requestLink(lina, email);
  await open(lina, await linkFromEmail(email, /lien de connexion/));
  await expect(
    lina.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();
});

test("a guest gets no sign-in link for an address without an account @ACC-011", async ({
  browser,
}) => {
  // Gus joins a group as a guest.
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Voisins");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Voisins" }),
  ).toBeVisible();
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  const gus = await newUserPage(browser);
  await open(gus, inviteLink);
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(
    gus.getByRole("heading", { level: 1, name: "Voisins" }),
  ).toBeVisible();

  // From the same browser, he asks for a link for a new address.
  const email = uniqueEmail("gus");
  await open(gus, "/login?redirect=%2F");
  await gus.getByLabel("E-mail", { exact: true }).fill(email);
  await gus
    .getByRole("button", { name: "Recevoir un lien de connexion" })
    .click();
  await expect(gus.getByText(/un lien de connexion vous attend/)).toBeVisible();
  expect(await emailsTo(email)).toEqual([]);
});

test("the sign-in page has one email field for both ways to sign in @ACC-012 @UI-002", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await open(page, "/login");
  const email = page.getByLabel("E-mail", { exact: true });
  const password = page.getByLabel("Mot de passe", { exact: true });
  await expect(email).toHaveCount(1);
  await expect(email).toHaveAttribute("autocomplete", "username");
  await expect(password).toHaveAttribute("autocomplete", "current-password");

  // The link only needs the address.
  await email.fill(uniqueEmail("lina"));
  await page
    .getByRole("button", { name: "Recevoir un lien de connexion" })
    .click();
  await expect(
    page.getByText(/un lien de connexion vous attend/),
  ).toBeVisible();
  await expect(password).not.toHaveAccessibleDescription(/./);
  await expectNoA11yViolations(page);
});

test("asking for a sign-in link without an address focuses the email field @ACC-012 @UI-005", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await open(page, "/login");
  const email = page.getByLabel("E-mail", { exact: true });
  const password = page.getByLabel("Mot de passe", { exact: true });

  await page
    .getByRole("button", { name: "Recevoir un lien de connexion" })
    .click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(
    /Saisissez une adresse e-mail valide/,
  );
  await expect(password).not.toHaveAccessibleDescription(/./);
  await expect(page.getByText(/un lien de connexion vous attend/)).toHaveCount(
    0,
  );
  await expectNoA11yViolations(page);
});

test("a user changes their name on the account page @ACC-010 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, "Sam");

  const email = uniqueEmail("sam");
  const user = await newUserPage(browser);
  await open(user, signupLink);
  await fillSignUp(
    user,
    { name: "Sam", email, password: "password1234" },
    "Créer le compte",
  );
  await open(user, await linkFromEmail(email, /Confirm/));
  await expect(
    user.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();

  // Create a group so we can verify the new name appears in the members list.
  await createGroup(user, "Courses");
  await expect(
    user.getByRole("heading", { level: 1, name: "Courses" }),
  ).toBeVisible();
  const groupUrl = user.url();

  // Change name from /account.
  await open(user, "/account");
  await expect(user.getByLabel("Nom", { exact: true })).toHaveValue("Sam");
  await expectNoA11yViolations(user);
  await user.getByLabel("Nom", { exact: true }).fill("Samuel");
  await user.getByRole("button", { name: "Enregistrer" }).click();
  await expect(user.getByText("Samuel")).toBeVisible();

  // Persists across reload and shows in the group's members tab.
  await open(user, "/account");
  await expect(user.getByLabel("Nom", { exact: true })).toHaveValue("Samuel");
  await open(user, groupUrl);
  await user.getByRole("tab", { name: "Membres" }).click();
  await expect(user.getByText("Samuel")).toBeVisible();
});

test.describe("autofill", () => {
  // Fills an input from outside React, as browsers and password managers do:
  // no focus, no blur, only the input events. `bypassReact` assigns the value
  // like some extensions do, so React never sees the change.
  async function autofill(
    page: Page,
    label: string,
    value: string,
    { bypassReact = false } = {},
  ) {
    await page
      .getByLabel(label, { exact: true })
      .first()
      .evaluate(
        (input: HTMLInputElement, args) => {
          if (args.bypassReact) {
            input.value = args.value;
          } else {
            Object.getOwnPropertyDescriptor(
              HTMLInputElement.prototype,
              "value",
            )?.set?.call(input, args.value);
          }
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
        },
        { value, bypassReact },
      );
  }

  const emailError = (page: Page) =>
    page.getByText("Saisissez une adresse e-mail valide.");
  const passwordError = (page: Page) =>
    page.getByText("Utilisez au moins 8 caractères.");

  // Leaves an invalid email, so its field shows an error. Sign-in accepts
  // any non-empty password, and an empty field waits for the submit.
  async function typeInvalidSignIn(page: Page) {
    await page.getByLabel("E-mail", { exact: true }).first().fill("rita");
    await page.getByLabel("E-mail", { exact: true }).first().blur();
    await expect(emailError(page)).toBeVisible();
  }

  test("an empty field only shows its error when the form is sent @UI-004", async ({
    browser,
  }) => {
    const page = await newUserPage(browser);
    await open(page, "/login");

    // Password managers on mobile blur the field briefly before filling it.
    await page.getByLabel("E-mail", { exact: true }).first().focus();
    await page.getByLabel("Mot de passe").focus();
    await page.getByLabel("Mot de passe").blur();
    await expect(emailError(page)).toHaveCount(0);
    await expect(passwordError(page)).toHaveCount(0);

    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(emailError(page)).toBeVisible();
    await expect(passwordError(page)).toBeVisible();

    await autofill(page, "E-mail", ADMIN.email);
    await autofill(page, "Mot de passe", ADMIN.password);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Vos groupes" }),
    ).toBeVisible();
  });

  test("filled fields clear their errors and one click signs in @UI-004", async ({
    browser,
  }) => {
    const page = await newUserPage(browser);
    await open(page, "/login");
    await typeInvalidSignIn(page);

    await autofill(page, "E-mail", ADMIN.email);
    await autofill(page, "Mot de passe", ADMIN.password);
    await expect(emailError(page)).toHaveCount(0);
    await expect(passwordError(page)).toHaveCount(0);

    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Vos groupes" }),
    ).toBeVisible();
  });

  test("values filled behind React's back are sent on the first click @UI-004", async ({
    browser,
  }) => {
    const page = await newUserPage(browser);
    await open(page, "/login");
    await typeInvalidSignIn(page);

    await autofill(page, "E-mail", ADMIN.email, { bypassReact: true });
    await autofill(page, "Mot de passe", ADMIN.password, { bypassReact: true });

    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Vos groupes" }),
    ).toBeVisible();
  });

  test("a refused submit focuses the first invalid field @UI-005 @UI-002", async ({
    browser,
  }) => {
    const page = await newUserPage(browser);
    await open(page, "/login");
    const email = page.getByLabel("E-mail", { exact: true }).first();
    const password = page.getByLabel("Mot de passe");
    const signIn = page.getByRole("button", { name: "Se connecter" });

    await signIn.click();
    await expect(email).toBeFocused();
    await expect(email).toHaveAccessibleDescription(
      /Saisissez une adresse e-mail valide/,
    );

    await email.fill(ADMIN.email);
    await signIn.click();
    await expect(password).toBeFocused();
    await expect(password).toHaveAccessibleDescription(
      /Utilisez au moins 8 caractères/,
    );
    await expectNoA11yViolations(page);
  });
});

test("the admin sees the accounts with redacted emails @ACC-014 @ACC-015 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, `Zélie ${Date.now()}`);

  const friend = await newUserPage(browser);
  await open(friend, signupLink);
  const email = uniqueEmail("zelie");
  await fillSignUp(
    friend,
    { name: "Zélie Quark", email, password: "password1234" },
    "Créer le compte",
  );
  await open(friend, await linkFromEmail(email, /Confirm/));
  await expect(
    friend.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();

  await open(admin, "/account");
  const accounts = admin.getByRole("region", { name: "Comptes" });
  const zelie = accounts
    .getByRole("listitem")
    .filter({ hasText: "Zélie Quark" });
  await expect(zelie).toContainText("z•••@e•••.com");
  await expect(zelie).toContainText("Utilisateur");
  await expect(admin.getByText(email)).toHaveCount(0);
  await expectNoA11yViolations(admin);
});

test("the admin deletes an account after confirming @ACC-016 @UI-002", async ({
  browser,
}) => {
  const name = `Zélie ${Date.now()}`;
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/account");
  const signupLink = await createSignupLink(admin, name);

  const friend = await newUserPage(browser);
  await open(friend, signupLink);
  const email = uniqueEmail("zelie");
  const password = "password1234";
  await fillSignUp(friend, { name, email, password }, "Créer le compte");
  await open(friend, await linkFromEmail(email, /Confirm/));
  await expect(
    friend.getByRole("heading", { level: 1, name: "Vos groupes" }),
  ).toBeVisible();

  await open(admin, "/account");
  const accounts = admin.getByRole("region", { name: "Comptes" });
  const row = accounts.getByRole("listitem").filter({ hasText: name });
  // The admin cannot delete their own account.
  await expect(
    accounts
      .getByRole("listitem")
      .filter({ hasText: "Administrateur" })
      .getByRole("button"),
  ).toHaveCount(0);

  await row
    .getByRole("button", { name: `Supprimer le compte de ${name}` })
    .click();
  const dialog = admin.getByRole("alertdialog", {
    name: `Supprimer le compte de ${name}`,
  });
  await expect(dialog).toBeVisible();
  await expectNoA11yViolations(admin);
  await dialog.getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(row).toHaveCount(0);

  // Zélie is signed out and cannot sign in again.
  await open(friend, "/");
  await expect(friend).toHaveURL(/\/login/);
  await friend.getByLabel("E-mail", { exact: true }).first().fill(email);
  await friend.getByLabel("Mot de passe").fill(password);
  await friend.getByRole("button", { name: "Se connecter" }).click();
  await expect(
    friend.getByText("E-mail ou mot de passe incorrect."),
  ).toBeVisible();
});

test.describe("sharing an invite link", () => {
  /** Stands in for the device's share sheet and records what it got. */
  async function stubShare(page: Page) {
    await page.addInitScript(() => {
      const shared: Array<ShareData> = [];
      Object.assign(window, { shared });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: (data: ShareData) => {
          shared.push(data);
          return Promise.resolve();
        },
      });
    });
  }

  async function createInvite(page: Page, groupName: string) {
    await open(page, "/");
    await createGroup(page, groupName);
    await expect(
      page.getByRole("heading", { level: 1, name: groupName }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Membres" }).click();
    await page
      .getByRole("button", { name: "Créer un lien d’invitation" })
      .click();
    return copyInviteLink(page);
  }

  test("the admin sends the invite link with the phone's share sheet @INV-006 @UI-002", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await stubShare(admin);
    const link = await createInvite(admin, "Partage");

    const share = admin.getByRole("button", { name: "Partager" });
    await expect(share).toBeVisible();
    await expect(share.locator("svg")).toHaveAttribute(
      "data-share-icon",
      "android",
    );
    await expect(
      admin.getByRole("button", { name: "Copier le lien" }),
    ).toBeVisible();
    await expectNoA11yViolations(admin);

    await share.click();
    const shared = await admin.evaluate(
      () => (window as unknown as { shared: Array<ShareData> }).shared,
    );
    expect(shared).toHaveLength(1);
    expect(shared[0].url).toBe(link);
    expect(shared[0].text).toContain("Partage");
  });

  test("an iPhone shows Apple's share icon @INV-006", async ({ browser }) => {
    const admin = await newUserPage(browser, {
      storageState: ADMIN_STATE,
      userAgent: devices["iPhone 15"].userAgent,
    });
    await stubShare(admin);
    await createInvite(admin, "Partage iPhone");

    await expect(
      admin.getByRole("button", { name: "Partager" }).locator("svg"),
    ).toHaveAttribute("data-share-icon", "apple");
  });

  test("a device that cannot share only offers to copy the link @INV-006", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await admin.addInitScript(() => {
      // @ts-expect-error -- removes the Web Share API from this page.
      delete Navigator.prototype.share;
    });
    await createInvite(admin, "Sans partage");

    await expect(
      admin.getByRole("button", { name: "Copier le lien" }),
    ).toBeVisible();
    await expect(admin.getByRole("button", { name: "Partager" })).toHaveCount(
      0,
    );
  });
});

test("done items are folded away until shown @UI-002", async ({ browser }) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Repli");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Repli" }),
  ).toBeVisible();
  await addItems(admin, "Lait", "Pain");
  for (const text of ["Lait", "Pain"]) {
    await expect(admin.getByRole("checkbox", { name: text })).toBeVisible();
  }

  await admin.getByRole("checkbox", { name: "Lait" }).click();
  const done = admin.getByRole("button", { name: "Fait (1)" });
  await expect(done).toHaveAttribute("aria-expanded", "false");
  await expect(admin.getByRole("checkbox", { name: "Lait" })).toBeHidden();
  await expect(admin.getByRole("checkbox", { name: "Pain" })).toBeVisible();
  await expect(
    admin.getByRole("button", { name: "Effacer les éléments faits" }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);

  await done.click();
  await expect(done).toHaveAttribute("aria-expanded", "true");
  await expect(admin.getByRole("checkbox", { name: "Lait" })).toBeChecked();
  await expectNoA11yViolations(admin);

  // The device remembers the choice.
  await admin.reload();
  await expect(admin.getByRole("checkbox", { name: "Lait" })).toBeChecked();
  await admin.getByRole("button", { name: "Fait (1)" }).click();
  await expect(admin.getByRole("checkbox", { name: "Lait" })).toBeHidden();
});

test("a member clears the done items for the whole group @ITM-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Ménage");
  await addItems(admin, "Lait", "Pain", "Riz");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const guest = await newUserPage(browser);
  await open(guest, await copyInviteLink(admin));
  await guest.getByLabel("Votre prénom").fill("Gus");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();

  await admin.getByRole("tab", { name: "Liste" }).click();
  for (const text of ["Lait", "Pain"]) {
    await admin.getByRole("checkbox", { name: text }).click();
  }
  const done = guest.getByRole("button", { name: "Fait (2)" });
  await expect(done).toBeVisible();
  await guest
    .getByRole("button", { name: "Effacer les éléments faits" })
    .click();

  for (const page of [guest, admin]) {
    await expect(page.getByRole("button", { name: /^Fait/ })).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(1);
    await expect(page.getByRole("checkbox", { name: "Riz" })).toBeVisible();
  }
});

test("checking the last item leaves the done section in place", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Dernier");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Dernier" }),
  ).toBeVisible();
  await addItems(admin, "Lait", "Pain");
  for (const text of ["Lait", "Pain"]) {
    await expect(admin.getByRole("checkbox", { name: text })).toBeVisible();
  }
  await admin.getByRole("checkbox", { name: "Lait" }).click();
  const done = admin.getByRole("button", { name: /^Fait \(\d\)$/ });
  await expect(done).toHaveAccessibleName("Fait (1)");
  const before = await done.boundingBox();

  await admin.getByRole("checkbox", { name: "Pain" }).click();
  await expect(done).toHaveAccessibleName("Fait (2)");
  await expect(admin.getByText("La liste est vide.")).toBeVisible();
  const after = await done.boundingBox();
  expect(before && after).toBeTruthy();
  if (!before || !after) return;
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
});

test("a guest can neither create nor delete the invite link @INV-004 @INV-005", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Lien et invité");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const link = await copyInviteLink(admin);

  const join = async (name: string) => {
    const guest = await newUserPage(browser);
    await open(guest, link);
    await guest.getByLabel("Votre prénom").fill(name);
    await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
    await guest.getByRole("tab", { name: "Membres" }).click();
    return guest;
  };
  const gus = await join("Gus");
  await expect(
    gus.getByRole("button", { name: "Quitter le groupe" }),
  ).toBeVisible();
  await expect(gus.getByRole("region", { name: /membres/i })).toBeVisible();
  await expect(gus.getByRole("button", { name: /lien/i })).toHaveCount(0);

  // The link still works.
  const zoe = await join("Zoé");
  await expect(zoe.getByRole("heading", { name: "3 membres" })).toBeVisible();
});

test("the current invite link stays visible until it is revoked @INV-007 @INV-004 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Liens");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Liens" }),
  ).toBeVisible();
  await admin.getByRole("tab", { name: "Membres" }).click();
  const create = admin.getByRole("button", {
    name: "Créer un lien d’invitation",
  });
  await create.click();
  const link = await copyInviteLink(admin);
  const remove = admin.getByRole("button", { name: "Supprimer le lien" });

  // Still there after a reload, with its expiry date, and no second link.
  await admin.reload();
  await admin.getByRole("tab", { name: "Membres" }).click();
  await expect(remove).toBeVisible();
  expect(await copyInviteLink(admin)).toBe(link);
  await expect(admin.getByText(/^Expire le \d+ \S+$/)).toBeVisible();
  await expect(create).toHaveCount(0);
  await expectNoA11yViolations(admin);

  // Revoked after confirming: gone, and the link no longer works.
  await remove.click();
  await expectNoA11yViolations(admin);
  await admin
    .getByRole("alertdialog")
    .getByRole("button", { name: "Supprimer le lien" })
    .click();
  await expect(remove).toHaveCount(0);
  await expect(create).toBeVisible();

  const guest = await newUserPage(browser);
  await open(guest, link);
  await expect(
    guest.getByText("Ce lien d’invitation est invalide ou a expiré."),
  ).toBeVisible();
});

test.describe("on a phone", () => {
  test("the round button adds items from a sheet @UI-002", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await expectNoA11yViolations(admin);
    await admin.getByRole("button", { name: "Créer un groupe" }).click();
    const groupSheet = admin.getByRole("dialog", { name: "Créer un groupe" });
    await expect(groupSheet.getByLabel("Nom du nouveau groupe")).toBeFocused();
    await expectNoA11yViolations(admin);
    await groupSheet.getByLabel("Nom du nouveau groupe").fill("Maison");
    await groupSheet.getByRole("button", { name: "Créer le groupe" }).click();
    await expect(
      admin.getByRole("heading", { level: 1, name: "Maison" }),
    ).toBeVisible();

    // No inline form on a phone, only the round button.
    await expect(admin.getByLabel("Élément", { exact: true })).toHaveCount(0);
    const add = admin.getByRole("button", { name: "Ajouter un élément" });
    await add.click();
    const sheet = admin.getByRole("dialog", { name: "Ajouter un élément" });
    await expect(sheet.getByLabel("Élément", { exact: true })).toBeFocused();
    await expectNoA11yViolations(admin);
    for (const text of ["Lait", "Œufs"]) {
      await sheet.getByLabel("Élément", { exact: true }).fill(text);
      await sheet.getByLabel("Élément", { exact: true }).press("Enter");
      await expect(sheet.getByLabel("Élément", { exact: true })).toHaveValue(
        "",
      );
      await expect(sheet.getByLabel("Élément", { exact: true })).toBeFocused();
    }
    await sheet.getByRole("button", { name: "Terminé" }).click();
    await expect(sheet).toBeHidden();
    await expect(admin.getByRole("checkbox", { name: "Lait" })).toBeVisible();
    await expect(admin.getByRole("checkbox", { name: "Œufs" })).toBeVisible();

    // The button stays in the bottom-right corner, just above the
    // navigation bar and clear of the last item.
    await addItems(admin, "Pain", "Café", "Riz", "Tomates", "Savon", "Sel");
    await admin.mouse.wheel(0, 2000);
    const viewport = admin.viewportSize();
    const button = await add.boundingBox();
    const bar = await admin.locator("[data-slot=bottom-tab-bar]").boundingBox();
    const lastItem = await admin
      .getByRole("checkbox", { name: "Sel" })
      .locator("xpath=ancestor::li")
      .boundingBox();
    expect(viewport && button && bar && lastItem).toBeTruthy();
    if (!viewport || !button || !bar || !lastItem) return;
    expect(button.x + button.width).toBeGreaterThan(viewport.width - 32);
    expect(bar.y + bar.height).toBeGreaterThanOrEqual(viewport.height - 1);
    expect(button.y + button.height).toBeLessThanOrEqual(bar.y);
    expect(button.y + button.height).toBeGreaterThan(bar.y - 32);
    expect(lastItem.y + lastItem.height).toBeLessThanOrEqual(button.y);
  });

  test("tapping Ajouter keeps the field focused for the next item", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Maison");
    await admin.getByRole("button", { name: "Ajouter un élément" }).click();
    const sheet = admin.getByRole("dialog", { name: "Ajouter un élément" });
    const field = sheet.getByLabel("Élément", { exact: true });
    await expect(field).toBeFocused();

    // Any blur, even a brief one, hides then shows the phone keyboard.
    await field.evaluate((element) => {
      element.addEventListener("blur", () => {
        element.dataset.blurs = String(Number(element.dataset.blurs ?? 0) + 1);
      });
    });
    for (const text of ["Lait", "Œufs"]) {
      await field.fill(text);
      await sheet.getByRole("button", { name: "Ajouter", exact: true }).tap();
      await expect(field).toHaveValue("");
      await expect(field).toBeFocused();
    }
    await expect(field).not.toHaveAttribute("data-blurs");
  });

  test("sliding an item far to the left removes it, and the toast undoes it", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "GlisseLigne");
    await addItems(admin, "Lait", "Pain");

    const row = await itemsToDo(admin).first().boundingBox();
    if (!row) throw new Error("no row");
    const y = row.y + row.height / 2;
    // A short slide springs back.
    await swipe(admin, y, row.x + row.width - 140, row.x + row.width - 160);
    await admin.waitForTimeout(400);
    await expect(itemsToDo(admin)).toHaveText(["Lait", "Pain"]);

    // A long one removes the item, and a toast offers to undo.
    await swipe(admin, y, row.x + row.width - 140, row.x + 20);
    await expect(itemsToDo(admin)).toHaveText(["Pain"]);
    await expect(admin.getByText("« Lait » retiré")).toBeVisible();
    // Tapping twice quickly puts the item back once, and the toast goes away.
    await admin.getByRole("button", { name: "Annuler" }).dblclick();
    // Back in its place, ahead of the bread.
    await expect(itemsToDo(admin)).toHaveText(["Lait", "Pain"]);
    await expect(admin.getByText("« Lait » retiré")).toBeHidden();
    await admin.waitForTimeout(500);
    await expect(itemsToDo(admin)).toHaveText(["Lait", "Pain"]);
  });

  test("a sliding row follows the finger with no lag", async ({ browser }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Suivi");
    await addItems(admin, "Lait");

    const row = await itemsToDo(admin).first().boundingBox();
    if (!row) throw new Error("no row");
    const y = row.y + row.height / 2;
    const x = row.x + row.width / 2;
    const cdp = await admin.context().newCDPSession(admin);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", at: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x: at, y }],
      });
    await touch("touchStart", x);
    await touch("touchMove", x - 30);
    await touch("touchMove", x - 90);
    // One frame later, the row is where the finger is, not on its way there.
    await admin.waitForTimeout(50);
    const slid = await itemsToDo(admin)
      .first()
      .locator("div.relative")
      .first()
      .evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).m41);
    expect(slid).toBeCloseTo(-90, 0);
    await touch("touchEnd", x - 90);
  });

  test("the round button stays on screen above the navigation bar", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Bouton");
    await addItems(admin, "Oeufs", "Skyr", "Müesli");

    const viewport = admin.viewportSize();
    if (!viewport) throw new Error("no viewport");
    const add = admin.getByRole("button", { name: "Ajouter un élément" });
    await expect(add).toBeInViewport({ ratio: 1 });
    const button = await add.boundingBox();
    const bar = await admin.locator("[data-slot=bottom-tab-bar]").boundingBox();
    if (!button || !bar) throw new Error("no button or bar");
    expect(button.x + button.width).toBeLessThanOrEqual(viewport.width);
    // Right above the bar, not under it.
    expect(button.y + button.height).toBeLessThanOrEqual(bar.y);

    // The page is as wide as the screen: nothing to scroll sideways.
    const widths = await admin.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      screen: document.documentElement.clientWidth,
    }));
    expect(widths.page).toBeLessThanOrEqual(widths.screen);

    // It stays on the members too, there to invite, and on the list again.
    await admin.getByRole("tab", { name: "Membres" }).click();
    await expect(admin.locator("[data-slot=round-button]")).toHaveCount(1);
    await expect(
      admin.getByRole("button", { name: "Nouveau lien d’invitation" }),
    ).toBeInViewport({ ratio: 1 });
    await admin.getByRole("tab", { name: "Liste" }).click();
    await expect(add).toBeInViewport({ ratio: 1 });
  });

  test("the bottom bar picks the list or the members with a tap", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Barre");
    await addItems(admin, "Lait");

    // The bar is at the bottom of the screen, not above the list.
    const bar = admin.getByRole("tablist", { name: "Navigation du groupe" });
    const list = bar.getByRole("tab", { name: "Liste" });
    const members = bar.getByRole("tab", { name: "Membres" });
    await expect(list).toHaveAttribute("aria-selected", "true");
    const viewport = admin.viewportSize();
    const box = await bar.boundingBox();
    if (!viewport || !box) throw new Error("no viewport or bar");
    expect(box.y).toBeGreaterThan(viewport.height / 2);
    expect(box.y + box.height).toBeGreaterThanOrEqual(viewport.height - 1);
    expect(box.width).toBe(viewport.width);
    await expectNoA11yViolations(admin);

    await members.tap();
    await expect(members).toHaveAttribute("aria-selected", "true");
    await expect(
      admin.getByRole("heading", { name: "1 membre" }),
    ).toBeVisible();
    await expect(admin.getByRole("checkbox", { name: "Lait" })).toHaveCount(0);
    await expectNoA11yViolations(admin);

    await list.tap();
    await expect(list).toHaveAttribute("aria-selected", "true");
    await expect(admin.getByRole("checkbox", { name: "Lait" })).toBeVisible();

    // No swiping between the views: a sideways swipe leaves the list open.
    const y = viewport.height / 2;
    await swipe(admin, y, viewport.width - 40, 60);
    await expect(list).toHaveAttribute("aria-selected", "true");
    await expect(admin.getByRole("checkbox", { name: "Lait" })).toBeVisible();
  });

  test("the bottom bar goes away while the keyboard is up", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Clavier");
    const bar = admin.locator("[data-slot=bottom-tab-bar]");
    await expect(bar).toBeVisible();

    // The keyboard of a phone takes half the screen, with a field focused.
    await admin.getByRole("button", { name: "Ajouter un élément" }).click();
    const sheet = admin.getByRole("dialog", { name: "Ajouter un élément" });
    await expect(sheet.getByLabel("Élément", { exact: true })).toBeFocused();
    const viewport = admin.viewportSize();
    if (!viewport) throw new Error("no viewport");
    await admin.setViewportSize({
      width: viewport.width,
      height: Math.round(viewport.height / 2),
    });
    await expect(bar).toBeHidden();

    // Closed, the keyboard goes: the bar is back.
    await sheet.getByRole("button", { name: "Terminé" }).click();
    await admin.setViewportSize(viewport);
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("tab", { name: "Liste" })).toBeInViewport({
      ratio: 1,
    });
  });

  test("the bottom bar and the round button clear the screen's bottom edge", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Encoche");
    // A phone with a home bar at the bottom of the screen (a PWA, edge to
    // edge): 34 px that taps must not be taken by the bar's buttons.
    const cdp = await admin.context().newCDPSession(admin);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", {
      insets: { top: 0, left: 0, right: 0, bottom: 34 },
    });
    const bar = admin.locator("[data-slot=bottom-tab-bar]");
    const tab = bar.getByRole("tab", { name: "Liste" });
    await expect
      .poll(async () => (await bar.boundingBox())?.height ?? 0)
      .toBeGreaterThan(80);
    const viewport = admin.viewportSize();
    const tabBox = await tab.boundingBox();
    const round = await admin
      .getByRole("button", { name: "Ajouter un élément" })
      .boundingBox();
    if (!viewport || !tabBox || !round) throw new Error("nothing to measure");
    expect(tabBox.y + tabBox.height).toBeLessThanOrEqual(viewport.height - 34);
    expect(round.y + round.height).toBeLessThanOrEqual(tabBox.y);
    await expectNoA11yViolations(admin);
  });

  test("a group's page scrolls only when its list overflows", async ({
    browser,
  }) => {
    // A shorter phone, where the members are taller than the list.
    const admin = await newUserPage(browser, {
      storageState: ADMIN_STATE,
      viewport: { width: 412, height: 640 },
    });
    await open(admin, "/");
    await createGroup(admin, "Courte");
    await addItems(admin, "Lait", "Pain");
    // Whether the page's content is taller than the screen. (Fixed layers,
    // such as the notifications, take no part in it.)
    const scrollable = () =>
      admin.evaluate(
        () =>
          document.body.getBoundingClientRect().height >
          document.documentElement.clientHeight,
      );

    // A running invite link makes the members taller still.
    await admin.getByRole("tab", { name: "Membres" }).click();
    await admin
      .getByRole("button", { name: "Créer un lien d’invitation" })
      .click();
    await expect(
      admin.getByRole("button", { name: "Supprimer le lien" }),
    ).toBeVisible();
    await admin.getByRole("tab", { name: "Liste" }).click();
    await expect(admin.getByRole("checkbox", { name: "Pain" })).toBeVisible();
    await expect.poll(scrollable).toBe(false);
    // The page is as wide as the screen.
    expect(
      await admin.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await expect(
      admin.getByRole("button", { name: "Ajouter un élément" }),
    ).toBeInViewport({ ratio: 1 });

    // A list longer than the screen scrolls.
    await addItems(
      admin,
      ...Array.from({ length: 10 }, (_, i) => `Article ${i + 1}`),
    );
    await expect.poll(scrollable).toBe(true);
  });

  test("the list starts in the top quarter of a group's page @UI-002", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Place");
    await addItems(admin, "Lait");

    const banner = admin.getByRole("banner");
    await expect(
      banner.getByRole("heading", { level: 1, name: "Place" }),
    ).toBeVisible();
    await expect(banner.getByText("Magasinage")).toBeHidden();
    await expectNoA11yViolations(admin);

    const viewport = admin.viewportSize();
    const first = await admin
      .getByRole("checkbox", { name: "Lait" })
      .boundingBox();
    expect(viewport && first).toBeTruthy();
    if (!viewport || !first) return;
    expect(first.y).toBeLessThan(viewport.height / 4);

    await banner.getByRole("link", { name: "Retour" }).click();
    await expect(
      admin.getByRole("heading", { level: 1, name: "Vos groupes" }),
    ).toBeVisible();
    await expect(banner.getByText("Magasinage")).toBeVisible();
  });

  test("the round button stays put and turns into an invite button on the members tab", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await admin.addInitScript(() => {
      const shared: Array<ShareData> = [];
      Object.assign(window, { shared });
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: (data: ShareData) => {
          shared.push(data);
          return Promise.resolve();
        },
      });
    });
    await open(admin, "/");
    await createGroup(admin, "Rond");
    const round = admin.locator("[data-slot=round-button]");
    await expect(round).toHaveAccessibleName("Ajouter un élément");
    // Marks the button, to tell it is the same one after the tab changes.
    await round.evaluate((el) => el.setAttribute("data-test-mark", "kept"));

    await admin.getByRole("tab", { name: "Membres" }).click();
    const create = admin.getByRole("button", {
      name: "Nouveau lien d’invitation",
    });
    await expect(create).toBeInViewport({ ratio: 1 });
    await expect(round).toHaveCount(1);
    await expect(round).toHaveAttribute("data-test-mark", "kept");
    await expectNoA11yViolations(admin);

    // No link yet: the button creates one, then sends it.
    await create.click();
    const link = await copyInviteLink(admin);
    const send = admin.getByRole("button", {
      name: "Envoyer le lien d’invitation",
    });
    await expect(send).toBeInViewport({ ratio: 1 });
    await expect(round).toHaveAttribute("data-test-mark", "kept");
    // The link's row keeps the page as wide as the screen, so the phone
    // does not zoom out and the button stays in its corner.
    const widths = await admin.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      screen: document.documentElement.clientWidth,
    }));
    expect(widths.page).toBeLessThanOrEqual(widths.screen);
    await send.click();
    const shared = await admin.evaluate(
      () => (window as unknown as { shared: Array<ShareData> }).shared,
    );
    expect(shared).toHaveLength(1);
    expect(shared[0].url).toBe(link);
    expect(shared[0].text).toContain("Rond");
    await expectNoA11yViolations(admin);

    // Back on the list, it adds items again.
    await admin.getByRole("tab", { name: "Liste" }).click();
    await expect(round).toHaveAccessibleName("Ajouter un élément");
    await expect(round).toHaveAttribute("data-test-mark", "kept");
    await round.click();
    await expect(
      admin.getByRole("dialog", { name: "Ajouter un élément" }),
    ).toBeVisible();
  });

  test("the round button copies the invite link when the device cannot share", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, {
      storageState: ADMIN_STATE,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await admin.addInitScript(() => {
      // @ts-expect-error -- removes the Web Share API from this page.
      delete Navigator.prototype.share;
    });
    await open(admin, "/");
    await createGroup(admin, "Rond sans partage");
    await admin.getByRole("tab", { name: "Membres" }).click();
    await admin
      .getByRole("button", { name: "Nouveau lien d’invitation" })
      .click();
    const link = await copyInviteLink(admin);
    await admin.evaluate(() => navigator.clipboard.writeText(""));

    await admin
      .getByRole("button", { name: "Copier l’adresse d’invitation" })
      .click();
    await expect(admin.getByText("Lien copié").last()).toBeVisible();
    expect(await admin.evaluate(() => navigator.clipboard.readText())).toBe(
      link,
    );
  });

  test("a guest's round button goes away on the members tab", async ({
    browser,
  }) => {
    const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
    await open(admin, "/");
    await createGroup(admin, "Rond invité");
    await admin.getByRole("tab", { name: "Membres" }).click();
    await admin
      .getByRole("button", { name: "Nouveau lien d’invitation" })
      .click();
    const link = await copyInviteLink(admin);

    const guest = await newUserPage(browser);
    await open(guest, link);
    await guest.getByLabel("Votre prénom").fill("Gus");
    await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
    const add = guest.getByRole("button", { name: "Ajouter un élément" });
    await expect(add).toBeVisible();

    await guest.getByRole("tab", { name: "Membres" }).click();
    await expect(
      guest.getByRole("heading", { name: "2 membres" }),
    ).toBeVisible();
    await expect(guest.locator("[data-slot=round-button]")).toBeHidden();
    await expectNoA11yViolations(guest);

    // The guest can organize the list, where the round button steps aside.
    await guest.getByRole("tab", { name: "Liste" }).click();
    await organizeList(guest);
    await expect(
      guest.getByRole("button", { name: "Nouveau magasin" }),
    ).toBeVisible();
    await expect(guest.locator("[data-slot=round-button]")).toHaveCount(0);
    await doneOrganizing(guest);
    await expect(add).toBeVisible();
  });
});

test("a computer keeps the add forms in the page", async ({ browser }) => {
  const admin = await newUserPage(browser, {
    storageState: ADMIN_STATE,
    viewport: { width: 1280, height: 800 },
    isMobile: false,
    hasTouch: false,
  });
  await open(admin, "/");
  await expect(
    admin.getByRole("button", { name: "Créer un groupe" }),
  ).toHaveCount(0);
  await admin.getByLabel("Nom du nouveau groupe").fill("Bureau");
  await admin.getByRole("button", { name: "Créer le groupe" }).click();
  await expect(
    admin.getByRole("heading", { level: 1, name: "Bureau" }),
  ).toBeVisible();
  await expect(
    admin.getByRole("button", { name: "Ajouter un élément" }),
  ).toHaveCount(0);
  await admin.getByLabel("Élément", { exact: true }).fill("Stylos");
  await admin.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(admin.getByRole("checkbox", { name: "Stylos" })).toBeVisible();
  await expectNoA11yViolations(admin);

  // Plain tabs at the top: one page at a time, with inline forms on sub-pages.
  await admin.getByRole("tab", { name: "Membres" }).click();
  await expect(admin.getByRole("heading", { name: "1 membre" })).toBeVisible();
  await expect(admin.getByRole("checkbox", { name: "Stylos" })).toBeHidden();
  await expectNoA11yViolations(admin);

  await admin.getByRole("tab", { name: "Liste" }).click();
  await organizeList(admin);
  await admin.getByRole("button", { name: "Nouveau magasin" }).click();
  await admin.getByLabel("Nom du magasin").fill("Papeterie");
  await admin.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(admin.getByText("Papeterie", { exact: true })).toBeVisible();
  await expectNoA11yViolations(admin);
});

/** The items to do of an open list, top to bottom. */
function itemsToDo(page: Page) {
  return page
    .getByRole("listitem")
    .filter({ has: page.getByRole("checkbox", { checked: false }) });
}

/** The done items of an open list (when unfolded), top to bottom. */
function itemsDone(page: Page) {
  return page.locator("#completed-items").getByRole("listitem");
}

/**
 * Removes an item. Its trash sits behind the row until a swipe or the
 * keyboard reveals it: focusing it slides the row open.
 */
async function removeItem(page: Page, text: string) {
  const trash = page.getByRole("button", { name: `Retirer « ${text} »` });
  await trash.focus();
  await trash.click();
}

/**
 * Drags with one finger from the center of `from` to the center of `to`,
 * through Chromium's touch events, as a phone would. `driftX` adds horizontal
 * finger drift across the drag.
 */
async function touchDrag(page: Page, from: Locator, to: Locator, driftX = 0) {
  const start = await from.boundingBox();
  const end = await to.boundingBox();
  expect(start && end).toBeTruthy();
  if (!start || !end) return;
  const x = start.x + start.width / 2;
  const fromY = start.y + start.height / 2;
  const toY = end.y + end.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    curX: number,
    y: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: curX, y }],
    });
  await touch("touchStart", x, fromY);
  // A finger rests a moment on a row before the row follows it.
  await page.waitForTimeout(400);
  for (let step = 1; step <= 10; step++) {
    await touch(
      "touchMove",
      x + (driftX * step) / 10,
      fromY + ((toY - fromY) * step) / 10,
    );
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(100);
  await touch("touchEnd", x + driftX, toY);
}

test("members reorder the list by its handles, and everyone sees the new order @ITM-004 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Ordre");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Ordre" }),
  ).toBeVisible();
  await addItems(admin, "Lait", "Pain", "Oeufs");
  await expect(itemsToDo(admin)).toHaveText(["Lait", "Pain", "Oeufs"]);
  await expectNoA11yViolations(admin);

  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await admin.getByRole("tab", { name: "Liste" }).click();

  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await guest.getByLabel("Votre prénom").fill("Gus");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(itemsToDo(guest)).toHaveText(["Lait", "Pain", "Oeufs"]);

  // Gus drags "Pain" above "Lait" with his finger: the list does not swipe
  // to the members tab, and the admin sees the new order.
  await touchDrag(
    guest,
    guest.getByRole("button", { name: "Déplacer « Pain »" }),
    guest.getByRole("button", { name: "Déplacer « Lait »" }),
  );
  await expect(itemsToDo(guest)).toHaveText(["Pain", "Lait", "Oeufs"]);
  await expect(guest.getByRole("tab", { name: "Liste" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(itemsToDo(admin)).toHaveText(["Pain", "Lait", "Oeufs"]);

  // The keyboard moves an item too: "Oeufs" up one place.
  const handle = admin.getByRole("button", { name: "Déplacer « Oeufs »" });
  await handle.focus();
  // Each key waits for its announcement, as a screen reader user would.
  await admin.keyboard.press("Space");
  await expect(
    admin.getByText("« Oeufs » en position 3 sur 3."),
  ).toBeAttached();
  await admin.keyboard.press("ArrowUp");
  await expect(
    admin.getByText("« Oeufs » en position 2 sur 3."),
  ).toBeAttached();
  await admin.keyboard.press("Space");
  await expect(
    admin.getByText("« Oeufs » déposé en position 2 sur 3."),
  ).toBeAttached();
  await expect(itemsToDo(admin)).toHaveText(["Pain", "Oeufs", "Lait"]);
  await expect(itemsToDo(guest)).toHaveText(["Pain", "Oeufs", "Lait"]);

  // A checked item takes its place back once unchecked.
  await guest.getByRole("checkbox", { name: "Pain" }).click();
  await expect(itemsToDo(admin)).toHaveText(["Oeufs", "Lait"]);
  await guest.getByRole("button", { name: "Fait (1)" }).click();
  await guest.getByRole("checkbox", { name: "Pain" }).click();
  await expect(itemsToDo(admin)).toHaveText(["Pain", "Oeufs", "Lait"]);
  await expectNoA11yViolations(guest);
});

test("done items are ordered with the last checked on top for everyone @ITM-005", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "FaitOrdre");
  await expect(
    admin.getByRole("heading", { level: 1, name: "FaitOrdre" }),
  ).toBeVisible();
  await addItems(admin, "Lait", "Pain", "Œufs");

  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await admin.getByRole("tab", { name: "Liste" }).click();

  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await guest.getByLabel("Votre prénom").fill("Gus");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(itemsToDo(guest)).toHaveText(["Lait", "Pain", "Œufs"]);

  // Gus checks items out of list order; wait for each count so the cross-off
  // animation completes before the next check.
  await guest.getByRole("checkbox", { name: "Œufs" }).click();
  await expect(guest.getByRole("button", { name: "Fait (1)" })).toBeVisible();
  await guest.getByRole("checkbox", { name: "Lait" }).click();
  await expect(guest.getByRole("button", { name: "Fait (2)" })).toBeVisible();
  await guest.getByRole("checkbox", { name: "Pain" }).click();
  await expect(guest.getByRole("button", { name: "Fait (3)" })).toBeVisible();

  await admin.getByRole("button", { name: "Fait (3)" }).click();
  await expect(itemsDone(admin)).toHaveText(["Pain", "Lait", "Œufs"]);
  await guest.getByRole("button", { name: "Fait (3)" }).click();
  await expect(itemsDone(guest)).toHaveText(["Pain", "Lait", "Œufs"]);

  // Unchecking and re-checking puts the item back on top of "Fait".
  await guest.getByRole("checkbox", { name: "Œufs" }).click();
  await expect(itemsToDo(guest)).toHaveText(["Œufs"]);
  await expect(itemsDone(guest)).toHaveText(["Pain", "Lait"]);
  await guest.getByRole("checkbox", { name: "Œufs" }).click();
  await expect(guest.getByRole("button", { name: "Fait (3)" })).toBeVisible();
  await expect(itemsDone(guest)).toHaveText(["Œufs", "Pain", "Lait"]);
  await expect(itemsDone(admin)).toHaveText(["Œufs", "Pain", "Lait"]);
  await expectNoA11yViolations(admin);
});

test("reordering by touch keeps the list tab open even with horizontal drift @ITM-004", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "GlisseOrdre");
  await addItems(admin, "Müesli", "Bananes");
  await expect(itemsToDo(admin)).toHaveText(["Müesli", "Bananes"]);

  const listTab = admin.getByRole("tab", { name: "Liste" });

  // A slight rightward drift while dragging the handle near the right edge
  // must not trigger horizontal auto-scroll into the members tab.
  await touchDrag(
    admin,
    admin.getByRole("button", { name: "Déplacer « Bananes »" }),
    admin.getByRole("button", { name: "Déplacer « Müesli »" }),
    20,
  );
  await admin.waitForTimeout(250);
  await expect(listTab).toHaveAttribute("aria-selected", "true");
  await expect(itemsToDo(admin)).toHaveText(["Bananes", "Müesli"]);

  // Leftward drift while dragging keeps the list tab selected too.
  await touchDrag(
    admin,
    admin.getByRole("button", { name: "Déplacer « Müesli »" }),
    admin.getByRole("button", { name: "Déplacer « Bananes »" }),
    -20,
  );
  await admin.waitForTimeout(250);
  await expect(listTab).toHaveAttribute("aria-selected", "true");
  await expect(itemsToDo(admin)).toHaveText(["Müesli", "Bananes"]);
});

test("resting a finger on an item picks it up with a buzz, and moving sooner slides it instead", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await admin.addInitScript(() => {
    const buzzes: Array<unknown> = [];
    Object.assign(window, { buzzes });
    navigator.vibrate = (pattern) => {
      buzzes.push(pattern);
      return true;
    };
  });
  await open(admin, "/");
  await createGroup(admin, "Maintien");
  await addItems(admin, "Lait", "Pain", "Oeufs");

  // Resting on the label of "Oeufs", then moving up, drags it to the top.
  await touchDrag(
    admin,
    admin.getByText("Oeufs", { exact: true }),
    admin.getByText("Lait", { exact: true }),
  );
  await expect(itemsToDo(admin)).toHaveText(["Oeufs", "Lait", "Pain"]);
  expect(await admin.evaluate(() => Reflect.get(window, "buzzes"))).toEqual([
    10,
  ]);
  // Picking a row up is not a tap: its name does not open.
  await expect(
    admin.getByRole("textbox", { name: "Nouveau nom" }),
  ).toBeHidden();

  // Moving at once is no pick-up: the row slides, nothing is buzzed or moved.
  const row = await itemsToDo(admin).nth(1).boundingBox();
  if (!row) throw new Error("no row");
  await swipe(
    admin,
    row.y + row.height / 2,
    row.x + row.width - 140,
    row.x + row.width - 170,
  );
  await admin.waitForTimeout(400);
  await expect(itemsToDo(admin)).toHaveText(["Oeufs", "Lait", "Pain"]);
  expect(await admin.evaluate(() => Reflect.get(window, "buzzes"))).toEqual([
    10,
  ]);
});

test("an item has a round checkbox as far from the right edge as its icon from the left", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Disposition");
  await addItems(admin, "Lait");

  const row = await itemsToDo(admin).boundingBox();
  const emoji = await itemsToDo(admin).locator("[data-emoji]").boundingBox();
  const checkbox = await admin
    .getByRole("checkbox", { name: "Lait" })
    .boundingBox();
  if (!row || !emoji || !checkbox) throw new Error("item not shown");
  // The checkbox is the last thing on the row, with no drag icon before it.
  expect(emoji.x + emoji.width).toBeLessThanOrEqual(checkbox.x);
  await expect(
    itemsToDo(admin).locator("svg.lucide-grip-vertical"),
  ).toHaveCount(0);
  // Both ends of the row are as far from their edge.
  const leftGap = emoji.x - row.x;
  const rightGap = row.x + row.width - (checkbox.x + checkbox.width);
  expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(1);
  // The checkbox is round.
  const round = await admin
    .getByRole("checkbox", { name: "Lait" })
    .evaluate(
      (el) =>
        parseFloat(getComputedStyle(el).borderTopLeftRadius) >=
        el.getBoundingClientRect().width / 2,
    );
  expect(round).toBe(true);
  // The trash is behind the row's right edge, not beside the content.
  const trash = await admin
    .getByRole("button", { name: "Retirer « Lait »" })
    .boundingBox();
  if (!trash) throw new Error("trash missing");
  expect(trash.x + trash.width).toBeGreaterThanOrEqual(row.x + row.width - 1);

  await admin.getByRole("checkbox", { name: "Lait" }).click();
  await expect(admin.getByRole("button", { name: "Fait (1)" })).toBeVisible();
  await expect(itemsToDo(admin)).toHaveCount(0);
});

test("a checked item is crossed off where it stands, then moves to the done list", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await admin.clock.install();
  await open(admin, "/");
  await createGroup(admin, "Barre");
  await addItems(admin, "Lait", "Pain");

  // The page's timers stand still: the pen line is drawn, the item has not left.
  await admin.clock.pauseAt(new Date(Date.now() + 1000));
  await admin.getByRole("checkbox", { name: "Lait" }).click();
  await expect(admin.getByText("Lait", { exact: true })).toHaveClass(
    /crossed-off/,
  );
  await expect(admin.getByRole("button", { name: /^Fait/ })).toHaveCount(0);

  await admin.clock.runFor(500);
  await expect(admin.getByRole("button", { name: "Fait (1)" })).toBeVisible();
  await expect(itemsToDo(admin)).toHaveText(["Pain"]);

  // Checking again before the pen is lifted keeps the item.
  await admin.getByRole("checkbox", { name: "Pain" }).click();
  await admin.getByRole("checkbox", { name: "Pain" }).click();
  await admin.clock.runFor(500);
  await expect(itemsToDo(admin)).toHaveText(["Pain"]);
});

test("a member renames an item from its menu, a swipe or the keyboard, and everyone sees it @ITM-006 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Coquilles");
  await addItems(admin, "Lai", "Pain");
  const viewer = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(viewer, admin.url());

  // A finger slides the row to the right: the name opens in place.
  const row = await itemsToDo(admin).first().boundingBox();
  if (!row) throw new Error("no row");
  await swipe(
    admin,
    row.y + row.height / 2,
    row.x + 70,
    row.x + 70 + row.width / 2,
  );
  const field = admin.getByRole("textbox", { name: "Nouveau nom" });
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Lai");
  await expectNoA11yViolations(admin);
  await field.fill("Lait");
  await field.press("Enter");
  await expect(itemsToDo(viewer)).toHaveText([/Lait/, /Pain/]);

  // A tap on the name offers to rename or remove; tapping elsewhere saves.
  const choose = async (item: string, action: string) => {
    await admin.getByText(item, { exact: true }).tap();
    await admin.getByRole("menuitem", { name: action }).tap();
  };
  await admin.getByText("Lait", { exact: true }).tap();
  await expect(admin.getByRole("menu")).toBeVisible();
  await expectNoA11yViolations(admin);
  await admin.getByRole("menuitem", { name: "Renommer" }).tap();
  await expect(field).toBeFocused();
  await field.fill("Lait soja");
  await admin.getByRole("heading", { name: "Coquilles" }).tap();
  await expect(field).toBeHidden();
  await expect(itemsToDo(viewer)).toHaveText([/Lait soja/, /Pain/]);

  // Cancel gives up, without saving on the way.
  await choose("Lait soja", "Renommer");
  await field.fill("Vin");
  await admin.getByRole("button", { name: "Annuler", exact: true }).tap();
  await expect(itemsToDo(admin)).toHaveText([/Lait soja/, /Pain/]);

  // Removing from the menu offers to undo, like the swipe.
  await choose("Pain", "Supprimer");
  await expect(itemsToDo(viewer)).toHaveText([/Lait soja/]);
  await admin.getByRole("button", { name: "Annuler", exact: true }).tap();
  await expect(itemsToDo(viewer)).toHaveText([/Lait soja/, /Pain/]);

  // With the keyboard: the edit button behind the row, then Escape gives up.
  const edit = admin.getByRole("button", { name: "Renommer « Pain »" });
  await edit.focus();
  await edit.press("Enter");
  await field.fill("Brioche");
  await field.press("Escape");
  await expect(itemsToDo(admin)).toHaveText([/Lait soja/, /Pain/]);
});

test("re-added items return to their manually sorted order @ORD-001", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Rayon");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Rayon" }),
  ).toBeVisible();

  await addItems(admin, "Œufs", "Yaourt soja");
  await expect(itemsToDo(admin)).toHaveText(["Œufs", "Yaourt soja"]);

  // Open a second tab on the same group so we wait for the server-committed
  // reorder (not just the local optimistic update) before removing the items.
  const viewer = await admin.context().newPage();
  await open(viewer, admin.url());
  await expect(itemsToDo(viewer)).toHaveText(["Œufs", "Yaourt soja"]);

  // Move "Œufs" after "Yaourt soja".
  await touchDrag(
    admin,
    admin.getByRole("button", { name: "Déplacer « Œufs »" }),
    admin.getByRole("button", { name: "Déplacer « Yaourt soja »" }),
  );
  await expect(itemsToDo(admin)).toHaveText(["Yaourt soja", "Œufs"]);
  await expect(itemsToDo(viewer)).toHaveText(["Yaourt soja", "Œufs"]);

  // Remove both items from the idle tab (avoiding post-touchDrag pointer
  // teardown races) and wait for the deletions to sync back before re-adding.
  await removeItem(viewer, "Œufs");
  await expect(itemsToDo(admin)).toHaveText(["Yaourt soja"]);
  await removeItem(viewer, "Yaourt soja");
  await expect(admin.getByText("La liste est vide.")).toBeVisible();

  await addItems(admin, "Œufs", "Yaourt soja");
  await expect(itemsToDo(admin)).toHaveText(["Yaourt soja", "Œufs"]);
  await expect(itemsToDo(viewer)).toHaveText(["Yaourt soja", "Œufs"]);
});

test("items get automatic emojis, and a member changes one for their group only @EMJ-001 @EMJ-005 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Épicerie");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Épicerie" }),
  ).toBeVisible();
  const groupUrl = admin.url();

  // Known and unknown items, each with an emoji.
  const unknownItem = `Truc inconnu ${Date.now()}`;
  await addItems(admin, "Lait", "Œufs", unknownItem);
  const emojiOf = (page: Page, text: string, emoji: string) =>
    page
      .getByRole("listitem")
      .filter({ hasText: text })
      .locator(`[data-emoji="${emoji}"]`);
  await expect(emojiOf(admin, "Lait", "🥛")).toBeVisible();
  await expect(emojiOf(admin, "Œufs", "🥚")).toBeVisible();
  await expect(emojiOf(admin, unknownItem, "🛒")).toBeVisible();

  // A tap on the emoji of "Lait" opens the picker.
  await admin
    .getByRole("button", { name: "Changer l’emoji de « Lait » (🥛)" })
    .click();
  const picker = admin.getByRole("dialog", { name: "Emoji pour « Lait »" });
  await expect(picker).toBeVisible();
  await expectNoA11yViolations(admin);
  await picker.getByLabel("Chercher ou saisir un emoji").fill("coco");
  await picker.getByRole("button", { name: "Noix de coco (🥥)" }).click();
  await expect(picker).toBeHidden();
  await expect(emojiOf(admin, "Lait", "🥥")).toBeVisible();
  // The item is still checked with its checkbox, not by its emoji.
  await expect(itemsToDo(admin)).toHaveText(["Lait", "Œufs", unknownItem]);

  // Another group keeps the automatic emoji.
  await open(admin, "/");
  await createGroup(admin, "Bureau");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Bureau" }),
  ).toBeVisible();
  await addItems(admin, "Lait");
  await expect(emojiOf(admin, "Lait", "🥛")).toBeVisible();

  // The choice is saved for the group: it is there on the next visit.
  await open(admin, groupUrl);
  await expect(emojiOf(admin, "Lait", "🥥")).toBeVisible();

  // A guest of the group sees it, and is invited to create an account to
  // change an emoji.
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await guest.getByLabel("Votre prénom").fill("Gus");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(emojiOf(guest, "Lait", "🥥")).toBeVisible();
  await guest
    .getByRole("button", { name: "Changer l’emoji de « Lait » (🥥)" })
    .click();
  await expect(
    guest.getByRole("dialog", { name: "Emoji pour « Lait »" }),
  ).toHaveCount(0);
  await expect(
    guest.getByText(
      "Créez un compte pour changer les emojis des éléments de vos groupes.",
    ),
  ).toBeVisible();
  await guest.getByRole("button", { name: "Créer un compte" }).click();
  await expect(guest).toHaveURL(/\/account$/);
});

test("the group's catalog lists default and added items, and a member removes an added item @EMJ-006 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Vestiaire");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Vestiaire" }),
  ).toBeVisible();

  // An item bought once, then checked off, is suggested for the next trip.
  const itemName = `Zorglub${Date.now()}`;
  await addItems(admin, itemName);
  await admin.getByRole("checkbox", { name: itemName }).click();
  await admin.getByRole("button", { name: "Ajouter un élément" }).click();
  let sheet = admin.getByRole("dialog", { name: "Ajouter un élément" });
  await expect(
    sheet.getByRole("button", { name: `Ajouter « ${itemName} »` }),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "Terminé" }).click();
  await expect(sheet).toBeHidden();

  // The item catalog lists it with the app's default items.
  await organizeList(admin);
  await admin.getByRole("link", { name: /Catalogue d’articles/ }).click();
  const catalog = admin.getByRole("region", {
    name: "Catalogue d’articles",
  });
  await expect(catalog).toBeVisible();
  await expect(catalog.getByText(itemName)).toBeVisible();
  await expectNoA11yViolations(admin);

  // A search finds a default item: it cannot be removed.
  const search = catalog.getByLabel("Rechercher dans le catalogue");
  await search.fill("lait");
  const milk = catalog
    .getByRole("listitem")
    .filter({ has: admin.getByText("Lait", { exact: true }) });
  await expect(milk).toHaveCount(1);
  await expect(milk.getByText("Par défaut")).toBeVisible();
  await expect(
    catalog.getByRole("button", { name: "Retirer « Lait » du catalogue" }),
  ).toHaveCount(0);
  await expect(catalog.getByText(itemName)).toHaveCount(0);

  // The added item can be removed: it is no longer suggested.
  await search.fill("zorglub");
  await catalog
    .getByRole("button", { name: `Retirer « ${itemName} » du catalogue` })
    .click();
  await expect(catalog.getByText(itemName)).toHaveCount(0);
  await expect(catalog.getByText("Aucun élément ne correspond.")).toBeVisible();

  await admin.getByRole("link", { name: "Retour" }).click();
  await doneOrganizing(admin);
  await admin.getByRole("button", { name: "Ajouter un élément" }).click();
  sheet = admin.getByRole("dialog", { name: "Ajouter un élément" });
  await expect(
    sheet.getByRole("region", { name: "Suggestions" }),
  ).toBeVisible();
  await expect(
    sheet.getByRole("button", { name: `Ajouter « ${itemName} »` }),
  ).toHaveCount(0);
});

test("the item sheet keeps its field with a placeholder under three rows of suggestions, like the store sheet", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Champ bas");
  await admin.getByRole("button", { name: "Ajouter un élément" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter un élément" });
  const field = sheet.getByLabel("Élément", { exact: true });
  await expect(field).toHaveAttribute("placeholder", "Nom de l'élément");
  const suggestions = sheet.getByRole("region", { name: "Suggestions" });
  await expect(suggestions).toBeVisible();
  await expect
    .poll(async () => {
      // The sheet may still be sliding or growing: measure both together.
      const above = await suggestions.boundingBox();
      const below = await field.boundingBox();
      return above && below ? below.y - (above.y + above.height) : -1;
    })
    .toBeGreaterThanOrEqual(0);
  // Three rows of suggestions, no more and no less: the others are hidden.
  const rows = async () => {
    const tops = new Set<number>();
    for (const chip of await suggestions.getByRole("button").all()) {
      const box = await chip.boundingBox();
      if (box) {
        tops.add(Math.round(box.y));
      }
    }
    return tops.size;
  };
  await expect.poll(rows).toBe(3);
  await expectNoA11yViolations(admin);
});

test("hitting + suggests common items, excludes active ones, and prioritizes items bought together @SUG-001 @SUG-002 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Suggestions");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Suggestions" }),
  ).toBeVisible();

  // Open the + sheet: common items are suggested and tapping one adds it immediately.
  await admin.getByRole("button", { name: "Ajouter un élément" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter un élément" });
  const suggestionsRegion = sheet.getByRole("region", { name: "Suggestions" });
  await expect(suggestionsRegion).toBeVisible();
  await expect(
    suggestionsRegion.getByRole("button", { name: "Ajouter « Lait »" }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);

  await suggestionsRegion
    .getByRole("button", { name: "Ajouter « Lait »" })
    .click();
  // Once on the list, "Lait" is no longer suggested.
  await expect(
    suggestionsRegion.getByRole("button", { name: "Ajouter « Lait »" }),
  ).toHaveCount(0);
  // Typing a prefix suggests matching items from common staples and the full catalog.
  await sheet.getByLabel("Élément", { exact: true }).fill("ban");
  await expect(
    suggestionsRegion.getByRole("button", { name: "Ajouter « Bananes »" }),
  ).toBeVisible();
  await sheet.getByLabel("Élément", { exact: true }).fill("avoc");
  await expect(
    suggestionsRegion.getByRole("button", { name: "Ajouter « Avocat »" }),
  ).toBeVisible();
  await suggestionsRegion
    .getByRole("button", { name: "Ajouter « Avocat »" })
    .click();
  await expect(sheet.getByLabel("Élément", { exact: true })).toHaveValue("");

  await sheet.getByRole("button", { name: "Terminé" }).click();
  await expect(admin.getByRole("checkbox", { name: "Lait" })).toBeVisible();
  await expect(admin.getByRole("checkbox", { name: "Avocat" })).toBeVisible();
  await removeItem(admin, "Lait");
  await expect(admin.getByRole("checkbox", { name: "Lait" })).toHaveCount(0);
  await removeItem(admin, "Avocat");
  await expect(admin.getByText("La liste est vide.")).toBeVisible();

  // Buy "Yaourt soja" and "Œufs" together on the same list, then remove both.
  await addItems(admin, "Yaourt soja", "Œufs");
  await removeItem(admin, "Yaourt soja");
  await expect(itemsToDo(admin)).toHaveText(["Œufs"]);
  await removeItem(admin, "Œufs");
  await expect(admin.getByText("La liste est vide.")).toBeVisible();

  // Next time, add "Yaourt soja": "Œufs" is proposed first as a paired suggestion,
  // while "Yaourt soja" is not proposed.
  await admin.getByRole("button", { name: "Ajouter un élément" }).click();
  await sheet.getByLabel("Élément", { exact: true }).fill("Yaourt soja");
  await sheet.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(sheet.getByLabel("Élément", { exact: true })).toHaveValue("");

  const buttons = suggestionsRegion.getByRole("button");
  await expect(buttons.first()).toHaveAccessibleName("Ajouter « Œufs »");
  await expect(
    suggestionsRegion.getByRole("button", { name: "Ajouter « Yaourt soja »" }),
  ).toHaveCount(0);
  await expectNoA11yViolations(admin);

  // Tapping the suggested "Œufs" adds it right away.
  await buttons.first().click();
  await sheet.getByRole("button", { name: "Terminé" }).click();
  await expect(admin.getByRole("checkbox", { name: "Œufs" })).toBeVisible();
});

/**
 * Drags an item by its label, with one finger, onto an empty store or
 * "Nouveau magasin" drop zone that appears at the bottom once the drag starts.
 */
async function dragToStoreDropZone(
  page: Page,
  handle: Locator,
  target: string | Locator,
) {
  const start = await handle.boundingBox();
  expect(start).toBeTruthy();
  if (!start) return;
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    curX: number,
    curY: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: curX, y: curY }],
    });
  await touch("touchStart", x, y);
  // A finger rests a moment on a row before the row follows it.
  await page.waitForTimeout(400);
  await touch("touchMove", x, y + 12);
  const dropZone =
    typeof target === "string"
      ? page.locator(`[data-empty-store-drop="${target}"]`)
      : target;
  await expect(dropZone).toBeVisible();
  const box = await dropZone.boundingBox();
  expect(box).toBeTruthy();
  if (!box) return;
  const toX = box.x + box.width / 2;
  let toY = box.y + box.height / 2;
  for (let step = 1; step <= 10; step++) {
    await touch(
      "touchMove",
      x + ((toX - x) * step) / 10,
      y + 12 + ((toY - (y + 12)) * step) / 10,
    );
    await page.waitForTimeout(16);
  }
  // Passing over a store can push the zones down: like a finger, aim where
  // the zone is now.
  await page.waitForTimeout(100);
  const moved = await dropZone.boundingBox();
  expect(moved).toBeTruthy();
  if (!moved) return;
  toY = moved.y + moved.height / 2;
  await touch("touchMove", x + (toX - x), toY);
  await page.waitForTimeout(100);
  await touch("touchEnd", toX, toY);
  await cdp.detach();
}

test("stores appear dynamically on drag, reorder with items, and remember item stores @MAG-001 @MAG-002 @MAG-003 @MAG-004 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Magasins");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Magasins" }),
  ).toBeVisible();

  const storeName = `Boulangerie ${Date.now()}`;
  await addItems(admin, "Baguette", "Croissants");
  await expect(itemsToDo(admin)).toHaveText(["Baguette", "Croissants"]);

  // Create a store while organizing the list.
  await organizeList(admin);
  const storesPanel = admin.getByRole("region", { name: "Magasins" });
  await expect(storesPanel).toBeVisible();
  await addStores(admin, storeName);
  await expect(storesPanel.getByText(storeName)).toBeVisible();
  await expectNoA11yViolations(admin);
  await doneOrganizing(admin);
  await expect(storesPanel).toBeHidden();

  // Empty store stays hidden at rest.
  await expect(
    admin.getByRole("heading", { level: 3, name: storeName }),
  ).toHaveCount(0);

  // Drag "Baguette" onto the empty store drop zone that appears dynamically.
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Baguette »" }),
    storeName,
  );

  // "Baguette" is now inside the store section.
  const storeSection = admin.getByRole("region", { name: storeName });
  await expect(storeSection).toBeVisible();
  await expect(
    storeSection.getByRole("checkbox", { name: "Baguette" }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);

  // Drag "Croissants" onto "Nouveau magasin" to create a new store on drop.
  const newStoreName = `Fromagerie ${Date.now()}`;
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Croissants »" }),
    "Nouveau magasin",
  );

  const newStoreDialog = admin.getByRole("dialog", { name: "Nouveau magasin" });
  await expect(newStoreDialog).toBeVisible();
  await newStoreDialog.getByLabel("Nom du magasin").fill(newStoreName);
  await newStoreDialog.getByRole("button", { name: "Créer" }).click();
  await expect(newStoreDialog).toBeHidden();
  const newStoreSection = admin.getByRole("region", { name: newStoreName });
  await expect(newStoreSection).toBeVisible();
  await expect(
    newStoreSection.getByRole("checkbox", { name: "Croissants" }),
  ).toBeVisible();

  // Reorder stores by dragging the grip handle.
  await organizeList(admin);
  await expect(storesPanel).toBeVisible();
  const fromHandle = storesPanel.getByRole("button", {
    name: `Déplacer « ${newStoreName} »`,
  });
  const toHandle = storesPanel.getByRole("button", {
    name: `Déplacer « ${storeName} »`,
  });
  await touchDrag(admin, fromHandle, toHandle);
  await expect(storesPanel.locator("li")).toContainText([
    newStoreName,
    storeName,
  ]);
  await expectNoA11yViolations(admin);
  await doneOrganizing(admin);
  await expect(storesPanel).toBeHidden();
  await expect(admin.locator('h3[id^="store-heading-"]')).toHaveText([
    `${newStoreName} (1)`,
    `${storeName} (1)`,
  ]);

  // Clicking a store header collapses and expands its items.
  const storeToggle = storeSection.getByRole("button", {
    name: `${storeName} (1)`,
  });
  await storeToggle.click();
  await expect(storeToggle).toHaveAttribute("aria-expanded", "false");
  await expect(
    storeSection.getByRole("checkbox", { name: "Baguette" }),
  ).toBeHidden();
  await storeToggle.click();
  await expect(storeToggle).toHaveAttribute("aria-expanded", "true");
  await expect(
    storeSection.getByRole("checkbox", { name: "Baguette" }),
  ).toBeVisible();

  // Remove "Baguette" and re-add it: it returns automatically to its remembered store.
  await removeItem(admin, "Baguette");
  await expect(storeSection).toHaveCount(0);
  await addItems(admin, "Baguette");
  await expect(storeSection).toBeVisible();
  await expect(
    storeSection.getByRole("checkbox", { name: "Baguette" }),
  ).toBeVisible();
  await expect(
    storeSection.getByRole("heading", { name: `${storeName} (1)` }),
  ).toBeVisible();
  // The title of a store in the list shows its emoji in front of its name.
  await expect(storeSection.locator("h3 [data-emoji]")).toHaveCount(1);
  await expectNoA11yViolations(admin);
});

test("a store gets an emoji from its name or from its creator, and a member changes it later @MAG-005 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  const gus = await newUserPage(browser);
  await open(admin, "/");
  await createGroup(admin, "Emojis magasins");
  const emojiOfStore = (page: Page, name: string, emoji: string) =>
    page
      .getByRole("region", { name: "Magasins" })
      .getByRole("listitem")
      .filter({ hasText: name })
      .locator(`[data-emoji="${emoji}"]`);

  // The sheet proposes the emoji of the name being typed, until one is chosen.
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await admin.getByRole("tab", { name: "Liste" }).click();
  await organizeList(admin);
  await admin.getByRole("button", { name: "Nouveau magasin" }).click();
  const sheet = admin.getByRole("region", { name: "Magasins" });
  await expect(
    sheet.getByRole("button", { name: "Emoji du magasin (🏪)" }),
  ).toBeVisible();
  await sheet.getByLabel("Nom du magasin").fill("Boulangerie");
  await expect(
    sheet.getByRole("button", { name: "Emoji du magasin (🥖)" }),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(sheet.getByLabel("Nom du magasin")).toHaveValue("");

  // A member chooses another emoji for the next store.
  await sheet.getByLabel("Nom du magasin").fill("Chez Gus");
  await sheet.getByRole("button", { name: "Emoji du magasin (🏪)" }).click();
  const picker = admin.getByRole("dialog", { name: "Emoji pour « Chez Gus »" });
  await expect(picker).toBeVisible();
  // The default emoji is among the proposals.
  await expect(
    picker.getByRole("button", { name: "Magasin / Supérette (🏪)" }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);
  await picker.getByLabel("Chercher ou saisir un emoji").fill("🏠");
  await picker.getByRole("button", { name: "Utiliser 🏠" }).click();
  await expect(picker).toBeHidden();
  await expect(
    sheet.getByRole("button", { name: "Emoji du magasin (🏠)" }),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(sheet.getByLabel("Nom du magasin")).toHaveValue("");
  await sheet.getByLabel("Nom du magasin").press("Escape");
  await expect(sheet.getByLabel("Nom du magasin")).toBeHidden();
  await expect(emojiOfStore(admin, "Boulangerie", "🥖")).toBeVisible();
  await expect(emojiOfStore(admin, "Chez Gus", "🏠")).toBeVisible();

  // The emoji of a store can be changed from the list of stores.
  await admin
    .getByRole("button", { name: "Changer l’emoji de « Boulangerie » (🥖)" })
    .click();
  const changePicker = admin.getByRole("dialog", {
    name: "Emoji pour « Boulangerie »",
  });
  await expect(changePicker).toBeVisible();
  await changePicker
    .getByLabel("Chercher ou saisir un emoji")
    .fill("viennoiserie");
  await changePicker
    .getByRole("button", { name: "Pâtisserie / Viennoiserie (🥐)" })
    .click();
  await expect(changePicker).toBeHidden();
  await expect(emojiOfStore(admin, "Boulangerie", "🥐")).toBeVisible();
  await expectNoA11yViolations(admin);

  // The group sees it without reloading.
  await open(gus, inviteLink);
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();
  await organizeList(gus);
  await expect(emojiOfStore(gus, "Boulangerie", "🥐")).toBeVisible();
  await admin
    .getByRole("button", { name: "Changer l’emoji de « Boulangerie » (🥐)" })
    .click();
  await admin
    .getByRole("dialog", { name: "Emoji pour « Boulangerie »" })
    .getByRole("button", { name: "Boulangerie (🥖)" })
    .click();
  await expect(emojiOfStore(gus, "Boulangerie", "🥖")).toBeVisible();
  await expect(
    admin.getByRole("dialog", { name: "Emoji pour « Boulangerie »" }),
  ).toBeHidden();

  // The list shows it in front of the name, in the title of the store.
  await doneOrganizing(admin);
  await addItems(admin, "Pain");
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Pain »" }),
    "Boulangerie",
  );
  await expect(
    admin
      .getByRole("button", { name: "Boulangerie (1)" })
      .locator('[data-emoji="🥖"]'),
  ).toBeVisible();
  await expectNoA11yViolations(admin);
});

test("a refused action says why @UI-016 @UI-002", async ({ browser }) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Refus expliqués");
  await admin.getByRole("tab", { name: "Membres" }).click();

  // The only owner cannot leave. The message is not behind the dialog.
  await admin.getByRole("button", { name: "Quitter le groupe" }).click();
  const dialog = admin.getByRole("alertdialog", { name: "Quitter le groupe" });
  await dialog.getByRole("button", { name: "Quitter le groupe" }).click();
  const lastOwner = admin.getByText(
    /vous êtes le seul propriétaire.*Nommez.*ou supprimez le groupe/,
  );
  await expect(lastOwner).toBeVisible();
  await expect(dialog).toBeHidden();
  await expectNoA11yViolations(admin);
  await admin.reload();
  await expect(
    admin.getByRole("heading", { name: "Refus expliqués" }),
  ).toBeVisible();

  // A store cannot take the name of another.
  await admin.getByRole("tab", { name: "Liste" }).click();
  await organizeList(admin);
  await addStores(admin, "Marché", "Boulangerie");
  await storeAction(admin, "Marché", "Renommer");
  const field = admin.getByLabel("Nouveau nom du magasin");
  await field.fill("Boulangerie");
  await field.press("Enter");
  await expect(admin.getByText("Un magasin porte déjà ce nom.")).toBeVisible();
  await admin.reload();
  const stores = admin.getByRole("region", { name: "Magasins" });
  await expect(stores.getByText("Marché", { exact: true })).toBeVisible();
});

test("dropping an item on a collapsed store title moves it there without expanding @MAG-004", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Magasin replie");

  await addItems(admin, "Pain", "Beurre");
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Pain »" }),
    "Nouveau magasin",
  );
  const newStoreDialog = admin.getByRole("dialog", { name: "Nouveau magasin" });
  await expect(newStoreDialog).toBeVisible();
  await newStoreDialog.getByLabel("Nom du magasin").fill("Boulangerie");
  await newStoreDialog.getByRole("button", { name: "Créer" }).click();
  await expect(newStoreDialog).toBeHidden();

  const storeSection = admin.getByRole("region", { name: "Boulangerie" });
  const toggle = storeSection.getByRole("button", { name: "Boulangerie (1)" });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await admin.waitForTimeout(400);

  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Beurre »" }),
    toggle,
  );

  await expect(
    storeSection.getByRole("button", { name: "Boulangerie (2)" }),
  ).toHaveAttribute("aria-expanded", "false");
  await expect(
    admin.getByRole("button", { name: "Déplacer « Beurre »" }),
  ).toBeHidden();
  await storeSection.getByRole("button", { name: "Boulangerie (2)" }).click();
  await expect(storeSection.getByRole("checkbox")).toHaveCount(2);
  await expect(storeSection.getByRole("checkbox").last()).toHaveAccessibleName(
    "Beurre",
  );
  await expectNoA11yViolations(admin);
});

test("dragging an item into a store keeps its first item inside the store list @MAG-001", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Glisser magasin");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Glisser magasin" }),
  ).toBeVisible();

  await addItems(admin, "Brocoli", "Bananes", "Sarrasin");
  await expect(itemsToDo(admin)).toHaveText(["Brocoli", "Bananes", "Sarrasin"]);

  // Move "Brocoli" into a new store, then drag "Bananes" into it so the store
  // has two items while "Sarrasin" stays unstored above it.
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Brocoli »" }),
    "Nouveau magasin",
  );
  const newStoreDialog = admin.getByRole("dialog", { name: "Nouveau magasin" });
  await expect(newStoreDialog).toBeVisible();
  await newStoreDialog.getByLabel("Nom du magasin").fill("Biocoop");
  await newStoreDialog.getByRole("button", { name: "Créer" }).click();
  await expect(newStoreDialog).toBeHidden();

  const storeSection = admin.getByRole("region", { name: "Biocoop" });
  await expect(storeSection).toBeVisible();

  await touchDrag(
    admin,
    admin.getByRole("button", { name: "Déplacer « Bananes »" }),
    storeSection.getByRole("button", { name: "Déplacer « Brocoli »" }),
  );
  await expect(
    storeSection.getByRole("heading", { level: 3, name: "Biocoop (2)" }),
  ).toBeVisible();

  // Hold and drag "Sarrasin" (unstored, above Biocoop) over the first item of Biocoop.
  const source = admin.getByRole("button", { name: "Déplacer « Sarrasin »" });
  const storeList = storeSection.locator("ul");
  const firstRow = storeList.locator("li").first();
  const brocoliRow = storeList.locator("li", { hasText: "Brocoli" });
  const start = await source.boundingBox();
  const target = await firstRow.boundingBox();
  const initialBrocoliBox = await brocoliRow.boundingBox();
  expect(start && target && initialBrocoliBox).toBeTruthy();
  if (!start || !target || !initialBrocoliBox) return;

  const x = start.x + start.width / 2;
  const fromY = start.y + start.height / 2;
  const toY = target.y + target.height / 2;
  const cdp = await admin.context().newCDPSession(admin);
  const touch = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    curX: number,
    curY: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x: curX, y: curY }],
    });

  try {
    await touch("touchStart", x, fromY);
    await admin.waitForTimeout(400);
    for (let step = 1; step <= 10; step++) {
      await touch("touchMove", x, fromY + ((toY - fromY) * step) / 10);
      await admin.waitForTimeout(16);
    }
    // Wait for any CSS transform transition on the store's items to settle.
    await admin.waitForTimeout(300);

    // Live multi-container preview: the dragged item opens a slot inside the
    // destination store, shifting "Brocoli" down instead of clipping it under
    // the store heading.
    await expect(storeList.locator("li")).toHaveCount(3);
    const listBox = await storeList.boundingBox();
    const firstBox = await firstRow.boundingBox();
    const brocoliBox = await brocoliRow.boundingBox();
    expect(listBox && firstBox && brocoliBox).toBeTruthy();
    if (!listBox || !firstBox || !brocoliBox) return;

    expect(firstBox.y).toBeGreaterThanOrEqual(listBox.y - 1);
    expect(brocoliBox.y).toBeGreaterThanOrEqual(listBox.y - 1);
    expect(brocoliBox.y).toBeGreaterThan(initialBrocoliBox.y);

    await touch("touchEnd", x, toY);
  } finally {
    await cdp.detach();
  }

  await expect(
    storeSection.getByRole("heading", { level: 3, name: "Biocoop (3)" }),
  ).toBeVisible();
  await expect(
    storeSection.getByRole("checkbox", { name: "Sarrasin" }),
  ).toBeVisible();
});

test("sliding a store far to the left deletes it, and the drag handle sits on the right @MAG-001 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "GlisseMagasin");
  await expect(
    admin.getByRole("heading", { level: 1, name: "GlisseMagasin" }),
  ).toBeVisible();

  await organizeList(admin);
  const storesPanel = admin.getByRole("region", { name: "Magasins" });
  await expect(storesPanel).toBeVisible();

  await addStores(admin, "Biocoop", "Picard");
  await expect(storesPanel.locator("li")).toContainText(["Biocoop", "Picard"]);

  // The drag handle sits to the right of the name.
  const renameBox = await storesPanel
    .getByText("Biocoop", { exact: true })
    .boundingBox();
  const dragBox = await storesPanel
    .getByRole("button", { name: "Déplacer « Biocoop »" })
    .boundingBox();
  if (!renameBox || !dragBox) {
    throw new Error("missing store action buttons");
  }
  expect(dragBox.x).toBeGreaterThan(renameBox.x);

  const row = await storesPanel.locator("li").first().boundingBox();
  if (!row) {
    throw new Error("no store row");
  }
  const y = row.y + row.height / 2;

  // A short slide springs back.
  await swipe(admin, y, row.x + row.width - 140, row.x + row.width - 160);
  await admin.waitForTimeout(400);
  await expect(storesPanel.locator("li")).toContainText(["Biocoop", "Picard"]);

  // A long slide deletes the store.
  await swipe(admin, y, row.x + row.width - 140, row.x + 20);
  await expect(storesPanel.locator("li")).toContainText(["Picard"]);
  await expect(admin.getByText("Magasin « Biocoop » supprimé")).toBeVisible();
  await expect(storesPanel.locator("li")).toHaveCount(1);
  await expectNoA11yViolations(admin);
});

test("a member renames a store @MAG-001", async ({ browser }) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Enseignes");
  await organizeList(admin);
  const stores = admin.getByRole("region", { name: "Magasins" });
  await addStores(admin, "Biocop");

  await storeAction(admin, "Biocop", "Renommer");
  await stores.getByLabel("Nouveau nom du magasin").fill("Biocoop");
  await stores.getByRole("button", { name: "Enregistrer" }).click();
  await expect(stores.locator("li")).toContainText(["Biocoop"]);
  await admin.reload();
  await expect(stores.locator("li")).toContainText(["Biocoop"]);
});

test("interactive controls show consistent cursors on desktop @UI-012", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, {
    storageState: ADMIN_STATE,
    viewport: { width: 1280, height: 800 },
  });
  await open(admin, "/");

  const accountMenuBtn = admin.getByRole("button", { name: "Menu du compte" });
  await expect(accountMenuBtn).toBeVisible();
  await expect(accountMenuBtn).toHaveCSS("cursor", "pointer");

  // Dropdown menu items (and radio items) use pointer cursor.
  await accountMenuBtn.click();
  await expect(admin.getByRole("menuitem", { name: "Compte" })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await expect(
    admin.getByRole("menuitem", { name: "Se déconnecter" }),
  ).toHaveCSS("cursor", "pointer");
  await admin.keyboard.press("Escape");

  // Create a group inline on desktop and check desktop group controls.
  await admin.getByLabel("Nom du nouveau groupe").fill("Curseurs");
  const createGroupBtn = admin.getByRole("button", { name: "Créer le groupe" });
  await expect(createGroupBtn).toHaveCSS("cursor", "pointer");
  await createGroupBtn.click();
  await expect(
    admin.getByRole("heading", { level: 1, name: "Curseurs" }),
  ).toBeVisible();

  await expect(admin.getByRole("tab", { name: "Liste" })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await expect(admin.getByRole("tab", { name: "Membres" })).toHaveCSS(
    "cursor",
    "pointer",
  );

  // Disabled submit button must not show pointer cursor.
  const addBtn = admin.getByRole("button", { name: "Ajouter", exact: true });
  await expect(addBtn).toBeDisabled();
  await expect(addBtn).not.toHaveCSS("cursor", "pointer");

  // Enabled submit button shows pointer cursor.
  await admin.getByLabel("Élément", { exact: true }).fill("Lait");
  await expect(addBtn).toBeEnabled();
  await expect(addBtn).toHaveCSS("cursor", "pointer");
  await addBtn.click();

  // Draggable row zone uses grab; checkbox uses pointer.
  const dragZone = admin.getByRole("button", { name: "Déplacer « Lait »" });
  await expect(dragZone).toBeVisible();
  await expect(dragZone).toHaveCSS("cursor", "grab");

  const checkbox = admin.getByRole("checkbox", { name: "Lait" });
  await expect(checkbox).toHaveCSS("cursor", "pointer");

  // Checking an item reveals the "Fait" toggle and clear buttons with pointer cursor.
  await checkbox.click();
  await expect(admin.getByRole("button", { name: "Fait (1)" })).toHaveCSS(
    "cursor",
    "pointer",
  );
  await expect(
    admin.getByRole("button", { name: "Effacer les éléments faits" }),
  ).toHaveCSS("cursor", "pointer");
});

test("shared expenses sync in real time with common labels, optimal reimbursements, and validation @EXP-001 @EXP-005 @EXP-006 @EXP-007 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  const gus = await newUserPage(browser);

  await open(admin, "/");
  await createGroup(admin, "Coloc");
  await expect(
    admin.getByRole("heading", { level: 1, name: "Coloc" }),
  ).toBeVisible();

  // Verify tab order: Liste, Comptes, Membres.
  const bar = admin.getByRole("tablist", { name: "Navigation du groupe" });
  await expect(bar.getByRole("tab")).toHaveText([
    "Liste",
    "Comptes",
    "Membres",
  ]);

  // Invite Gus as a guest member.
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await open(gus, inviteLink);
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(
    gus.getByRole("heading", { level: 1, name: "Coloc" }),
  ).toBeVisible();

  // Open the "Comptes" tab on both devices.
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await gus.getByRole("tab", { name: "Comptes" }).click();
  await expect(admin.getByText("Aucune dépense pour l’instant.")).toBeVisible();
  await expectNoA11yViolations(admin);

  // Admin opens the add-expense sheet via the round "+" button, toggles a common label chip, and submits.
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Utiliser « Courses »" }).click();
  await expect(sheet.getByLabel("Libellé", { exact: true })).toHaveValue(
    "Courses",
  );
  // Tapping the selected chip deselects it and keeps the common labels available.
  await sheet
    .getByRole("button", { name: "Désélectionner « Courses »" })
    .click();
  await expect(sheet.getByLabel("Libellé", { exact: true })).toHaveValue("");
  // A label that matches nothing falls back to the usual labels instead of an empty strip.
  await sheet.getByLabel("Libellé", { exact: true }).fill("zzzqx");
  await expect(
    sheet.getByRole("button", { name: "Utiliser « Pharmacie »" }),
  ).toBeVisible();
  await sheet.getByLabel("Libellé", { exact: true }).fill("");
  await sheet.getByRole("button", { name: "Utiliser « Courses »" }).click();
  await sheet.getByLabel("Montant").fill("40,00");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();

  // Gus sees the expense, total, and personal balance in real time on the Comptes tab.
  await expect(gus.getByText("Courses", { exact: true })).toBeVisible();
  await expect(gus.getByText("40,00 €").first()).toBeVisible();
  await expect(gus.getByText("Vous devez 20,00 €")).toBeVisible();
  await expect(admin.getByText("On vous doit 20,00 €")).toBeVisible();
  await expectNoA11yViolations(admin);

  // Clicking an expense row opens its read-only detail sheet.
  await admin
    .getByRole("button", { name: /Voir le détail de « Courses »/ })
    .click();
  const detailDialog = admin.getByRole("dialog", {
    name: "Détail de la dépense",
  });
  await expect(detailDialog).toBeVisible();
  await expect(
    detailDialog.getByText("Détail de la répartition"),
  ).toBeVisible();
  await expectNoA11yViolations(admin);
  await detailDialog.getByRole("button", { name: "Terminé" }).click();
  await expect(detailDialog).toBeHidden();

  // Tap the summary card on both devices to open the dedicated Reimbursements page.
  await admin
    .getByRole("link", { name: /Voir les soldes et les remboursements/ })
    .click();
  await gus
    .getByRole("link", { name: /Voir les soldes et les remboursements/ })
    .click();
  await expect(
    admin.getByRole("heading", { level: 1, name: "Soldes" }),
  ).toBeVisible();
  await expect(
    gus.getByRole("heading", { level: 2, name: "Remboursements" }),
  ).toBeVisible();
  await expect(gus.getByText(/Gus\s*→/)).toBeVisible();
  await expect(gus.getByText("20,00 €").first()).toBeVisible();
  await expectNoA11yViolations(admin);

  // Admin validates the proposed reimbursement.
  await admin
    .getByRole("button", { name: /^Valider le remboursement/ })
    .click();
  await expect(admin.getByText("Tout est équilibré !")).toBeVisible();
  await expect(gus.getByText("Tout est équilibré !")).toBeVisible();
  await expectNoA11yViolations(admin);

  // Admin can edit a validated reimbursement (e.g. actual transfer was 15,00 €).
  await admin
    .getByRole("button", { name: /^Modifier le remboursement/ })
    .first()
    .click();
  const editSettlementDialog = admin.getByRole("dialog", {
    name: "Modifier le remboursement",
  });
  await expect(editSettlementDialog).toBeVisible();
  await editSettlementDialog.getByLabel("Montant").fill("15,00");
  await editSettlementDialog
    .getByRole("button", { name: "Enregistrer" })
    .click();
  await expect(editSettlementDialog).toBeHidden();
  await expect(admin.getByText("5,00 €").first()).toBeVisible();

  // Browser back returns to the Comptes tab (not Liste), with total still 40,00 €.
  await admin.goBack();
  await expect(admin.getByRole("tab", { name: "Comptes" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(admin.getByText("40,00 €").first()).toBeVisible();
  await expect(admin.getByText("On vous doit 5,00 €")).toBeVisible();
});

test("an expense takes the emoji of its store or of its label, and a member can choose another @EXP-009 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Emojis dépenses");
  const emojiOfExpense = (label: string, emoji: string) =>
    admin
      .getByRole("listitem")
      .filter({ hasText: label })
      .locator(`[data-emoji="${emoji}"]`);

  // A store whose emoji was changed from its default.
  await organizeList(admin);
  await addStores(admin, "Boulangerie");
  await admin
    .getByRole("button", { name: "Changer l’emoji de « Boulangerie » (🥖)" })
    .click();
  const storePicker = admin.getByRole("dialog", {
    name: "Emoji pour « Boulangerie »",
  });
  await storePicker
    .getByRole("button", { name: "Pâtisserie / Viennoiserie (🥐)" })
    .click();
  await expect(storePicker).toBeHidden();
  await doneOrganizing(admin);
  await admin.getByRole("tab", { name: "Comptes" }).click();

  const addExpense = async (
    label: string,
    amount: string,
    choose?: { search: string; button: string },
  ) => {
    await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
    const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
    await sheet.getByLabel("Libellé", { exact: true }).fill(label);
    if (choose) {
      await sheet.getByRole("button", { name: /^Emoji de la dépense/ }).click();
      const picker = admin.getByRole("dialog", {
        name: `Emoji pour « ${label} »`,
      });
      await picker
        .getByLabel("Chercher ou saisir un emoji")
        .fill(choose.search);
      await picker.getByRole("button", { name: choose.button }).click();
      await expect(picker).toBeHidden();
    }
    await sheet.getByLabel("Montant").fill(amount);
    await sheet.getByRole("button", { name: "Enregistrer" }).click();
    await expect(sheet).toBeHidden();
  };

  // The expense of a store takes its emoji, whatever the label's case.
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await expect(
    sheet.getByRole("button", { name: "Emoji de la dépense (💸)" }),
  ).toBeVisible();
  await sheet.getByLabel("Libellé", { exact: true }).fill("boulangerie");
  await expect(
    sheet.getByRole("button", { name: "Emoji de la dépense (🥐)" }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);
  await sheet.getByRole("button", { name: "Annuler" }).click();
  await expect(sheet).toBeHidden();

  await addExpense("Boulangerie", "12,00");
  await expect(emojiOfExpense("Boulangerie", "🥐")).toBeVisible();

  // A label outside the stores gets the emoji it suggests.
  await addExpense("Restaurant", "40,00");
  await expect(emojiOfExpense("Restaurant", "🍽️")).toBeVisible();

  // The member can choose another emoji for one expense.
  await addExpense("Machin", "5,00", {
    search: "pizza",
    button: "Pizzeria (🍕)",
  });
  await expect(emojiOfExpense("Machin", "🍕")).toBeVisible();
  await expect(emojiOfExpense("Restaurant", "🍽️")).toBeVisible();

  // The detail of an expense shows its emoji too.
  await admin
    .getByRole("button", { name: /Voir le détail de « Machin »/ })
    .click();
  const detail = admin.getByRole("dialog", { name: "Détail de la dépense" });
  await expect(detail.locator('[data-emoji="🍕"]')).toBeVisible();
  await expectNoA11yViolations(admin);
  await detail.getByRole("button", { name: "Terminé" }).click();
});

test("a label already used proposes the emoji of its expense again @EXP-009", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Emojis repris");
  await admin.getByRole("tab", { name: "Comptes" }).click();

  const addButton = admin.getByRole("button", { name: "Ajouter une dépense" });
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await addButton.click();
  await sheet.getByLabel("Libellé", { exact: true }).fill("Minifundi");
  await sheet.getByRole("button", { name: /^Emoji de la dépense/ }).click();
  const picker = admin.getByRole("dialog", {
    name: "Emoji pour « Minifundi »",
  });
  await picker.getByLabel("Chercher ou saisir un emoji").fill("☕");
  await picker.getByRole("button", { name: /\(☕\)$/ }).click();
  await expect(picker).toBeHidden();
  await sheet.getByLabel("Montant").fill("28,50");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();

  await addButton.click();
  await sheet.getByLabel("Libellé", { exact: true }).fill("minif");
  const suggestion = sheet.getByRole("button", {
    name: "Utiliser « Minifundi »",
  });
  await expect(suggestion.locator('[data-emoji="☕"]')).toBeVisible();
  await suggestion.click();
  await expect(
    sheet.getByRole("button", { name: "Emoji de la dépense (☕)" }),
  ).toBeVisible();
  await sheet.getByLabel("Montant").fill("4,00");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    admin
      .getByRole("listitem")
      .filter({ hasText: "Minifundi" })
      .locator('[data-emoji="☕"]'),
  ).toHaveCount(2);
});

test("an expense date defaults to today and can be chosen on add and on edit @EXP-010 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  const gus = await newUserPage(browser);

  const daysAgo = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return date;
  };
  const inputValue = (date: Date) =>
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  const displayed = (date: Date) =>
    new Intl.DateTimeFormat("fr", { dateStyle: "medium" }).format(date);

  await open(admin, "/");
  await createGroup(admin, "Coloc");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await open(gus, inviteLink);
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(
    gus.getByRole("heading", { level: 1, name: "Coloc" }),
  ).toBeVisible();
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await gus.getByRole("tab", { name: "Comptes" }).click();

  // The date field proposes today and refuses a date in the future.
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await expect(sheet.getByLabel("Date")).toHaveValue(inputValue(new Date()));
  await expectNoA11yViolations(admin);

  // Admin enters an expense from yesterday.
  await sheet.getByLabel("Libellé", { exact: true }).fill("Courses");
  await sheet.getByLabel("Montant").fill("40,00");
  await sheet.getByLabel("Date").fill(inputValue(daysAgo(1)));
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();

  // Gus sees it dated yesterday.
  await gus
    .getByRole("button", { name: /Voir le détail de « Courses »/ })
    .click();
  const gusDetail = gus.getByRole("dialog", { name: "Détail de la dépense" });
  await expect(gusDetail.getByText(displayed(daysAgo(1)))).toBeVisible();
  await gusDetail.getByRole("button", { name: "Terminé" }).click();

  // Admin moves it one week back; the amount and the total do not change.
  await admin
    .getByRole("button", { name: /Voir le détail de « Courses »/ })
    .click();
  await admin
    .getByRole("dialog", { name: "Détail de la dépense" })
    .getByRole("button", { name: "Modifier" })
    .click();
  const editSheet = admin.getByRole("dialog", { name: "Modifier la dépense" });
  await expect(editSheet.getByLabel("Date")).toHaveValue(
    inputValue(daysAgo(1)),
  );
  await editSheet.getByLabel("Date").fill(inputValue(daysAgo(7)));
  await editSheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editSheet).toBeHidden();

  await gus
    .getByRole("button", { name: /Voir le détail de « Courses »/ })
    .click();
  const gusDetailAfter = gus.getByRole("dialog", {
    name: "Détail de la dépense",
  });
  await expect(gusDetailAfter.getByText(displayed(daysAgo(7)))).toBeVisible();
  await gusDetailAfter.getByRole("button", { name: "Terminé" }).click();
  await expect(gus.getByText("40,00 €").first()).toBeVisible();
  await expect(gus.getByText("Vous devez 20,00 €")).toBeVisible();
});

test("expense settings configure currency and default split, and each expense can override the split @EXP-002 @EXP-003 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  const sam = await newUserPage(browser);

  await open(admin, "/");
  await createGroup(admin, "Budget");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await open(sam, inviteLink);
  await sam.getByLabel("Votre prénom").fill("Sam");
  await sam.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(
    sam.getByRole("heading", { level: 1, name: "Budget" }),
  ).toBeVisible();

  // The expense settings open from Comptes.
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Réglages des comptes" }).click();
  await expect(
    admin.getByRole("heading", { level: 1, name: "Réglages des comptes" }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);

  // Choose CAD and custom 60/40 split.
  await admin.getByRole("radio", { name: "Dollar canadien ($ CA)" }).click();
  await admin
    .getByRole("radio", { name: /Pourcentages personnalisés/ })
    .click();
  await admin.getByRole("button", { name: "60/40" }).click();
  await admin.getByRole("button", { name: "Terminé" }).click();

  // Back on Comptes: amounts use CAD and new expenses default to 60/40.
  await expect(
    admin.getByRole("heading", { level: 1, name: "Budget" }),
  ).toBeVisible();
  await expect(admin.getByRole("tab", { name: "Comptes" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(admin.getByText(/0,00\s*\$/).first()).toBeVisible();

  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await expect(sheet.getByText(/Par défaut : .*60 %.*40 %/)).toBeVisible();
  await sheet.getByLabel("Libellé", { exact: true }).fill("Supermarché");
  await sheet.getByLabel("Montant").fill("100");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();

  // Admin is owed 40,00 $ CA (Sam's 40% share of 100) right on the summary card.
  await expect(admin.getByText(/On vous doit 40,00\s*\$/)).toBeVisible();

  // Next expense overrides the split to equal (50/50) without changing defaults.
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  await expect(sheet).toBeVisible();
  await sheet.getByLabel("Libellé", { exact: true }).fill("Café");
  await sheet.getByLabel("Montant").fill("20");
  await sheet.getByRole("button", { name: "Parts égales" }).click();
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();

  // Total is 120,00 $ CA, and Sam now owes 50,00 $ CA (40 + 10).
  await expect(admin.getByText(/120,00\s*\$/).first()).toBeVisible();
  await expect(admin.getByText(/On vous doit 50,00\s*\$/)).toBeVisible();
});

test("amount splits preserve exact typed cents on add and edit @EXP-003", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  const sam = await newUserPage(browser);

  await open(admin, "/");
  await createGroup(admin, "Travaux");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await open(sam, inviteLink);
  await sam.getByLabel("Votre prénom").fill("Sam");
  await sam.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(
    sam.getByRole("heading", { level: 1, name: "Travaux" }),
  ).toBeVisible();

  // Add a 10 000,00 € expense split by exact amounts (1 234,56 € and 8 765,44 €).
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await sheet.getByLabel("Libellé", { exact: true }).fill("Artisan");
  await sheet.getByLabel("Montant").fill("10000");
  await sheet
    .getByRole("radiogroup", { name: "Mode de répartition" })
    .getByRole("radio", { name: "€" })
    .click();
  await sheet.getByLabel("Montant pour Admin E2E").fill("1234,56");
  await expect(sheet.getByLabel("Montant pour Sam")).toHaveValue("8765,44");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();

  // Exact cent balance is preserved (not rounded to 8 765,00 €).
  await expect(admin.getByText(/On vous doit 8\s*765,44\s*€/)).toBeVisible();

  // Re-opening Edit displays the same € amounts and preserves them on save.
  await admin
    .getByRole("button", { name: /Voir le détail de « Artisan »/ })
    .click();
  const detail = admin.getByRole("dialog", { name: "Détail de la dépense" });
  await expect(detail.getByText(/1\s*234,56\s*€/)).toBeVisible();
  await expect(detail.getByText(/8\s*765,44\s*€/)).toBeVisible();
  await detail.getByRole("button", { name: "Modifier" }).click();

  const editSheet = admin.getByRole("dialog", { name: "Modifier la dépense" });
  await expect(editSheet.getByLabel("Montant pour Admin E2E")).toHaveValue(
    "1234,56",
  );
  await expect(editSheet.getByLabel("Montant pour Sam")).toHaveValue("8765,44");
  await editSheet.getByLabel("Libellé", { exact: true }).fill("Artisan salon");
  await editSheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editSheet).toBeHidden();

  await expect(admin.getByText("Artisan salon", { exact: true })).toBeVisible();
  await expect(admin.getByText(/On vous doit 8\s*765,44\s*€/)).toBeVisible();
});

test("editing an expense keeps a member who takes no part in it unchecked, at 0 % @EXP-003", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  const sam = await newUserPage(browser);

  await open(admin, "/");
  await createGroup(admin, "Cadeaux");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await open(sam, inviteLink);
  await sam.getByLabel("Votre prénom").fill("Sam");
  await sam.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(
    sam.getByRole("heading", { level: 1, name: "Cadeaux" }),
  ).toBeVisible();

  // Sam alone owes the whole expense.
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await sheet.getByLabel("Libellé", { exact: true }).fill("Fleurs");
  await sheet.getByLabel("Montant").fill("100");
  await sheet.getByRole("checkbox", { name: /Admin E2E/ }).click();
  await expect(sheet.getByLabel("Pourcentage pour Sam")).toHaveValue("100");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
  await expect(admin.getByText(/On vous doit 100,00\s*€/)).toBeVisible();

  // Editing shows the split as saved, and it can be saved again.
  const edit = admin.getByRole("button", { name: "Modifier « Fleurs »" });
  await edit.focus();
  await edit.press("Enter");
  const editSheet = admin.getByRole("dialog", { name: "Modifier la dépense" });
  await expect(
    editSheet.getByRole("checkbox", { name: /Admin E2E/ }),
  ).not.toBeChecked();
  await expect(editSheet.getByLabel("Pourcentage pour Admin E2E")).toHaveValue(
    "0",
  );
  await expect(editSheet.getByLabel("Pourcentage pour Sam")).toHaveValue("100");
  await expect(editSheet.getByText(/Total : 100\s*%/)).toBeVisible();
  await editSheet.getByLabel("Libellé", { exact: true }).fill("Bouquet");
  await editSheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editSheet).toBeHidden();
  await expect(admin.getByText("Bouquet", { exact: true })).toBeVisible();
  await expect(admin.getByText(/On vous doit 100,00\s*€/)).toBeVisible();
});

test("percentages are whole numbers, and showing the amounts and back changes neither @EXP-003", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  const sam = await newUserPage(browser);

  await open(admin, "/");
  await createGroup(admin, "Courses");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  await open(sam, inviteLink);
  await sam.getByLabel("Votre prénom").fill("Sam");
  await sam.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(
    sam.getByRole("heading", { level: 1, name: "Courses" }),
  ).toBeVisible();

  await admin.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await sheet.getByLabel("Libellé", { exact: true }).fill("Japonais");
  await sheet.getByLabel("Montant").fill("68,70");
  await sheet.getByLabel("Pourcentage pour Admin E2E").fill("75");
  const unit = sheet.getByRole("radiogroup", { name: "Mode de répartition" });

  // 75 % of 68,70 € is rounded to the cent, but stays 75 %.
  await unit.getByRole("radio", { name: "€" }).click();
  await expect(sheet.getByLabel("Montant pour Admin E2E")).toHaveValue("51,53");
  await expect(sheet.getByText(/Admin E2E 75\s*% · Sam 25\s*%/)).toBeVisible();
  await expect(sheet.getByText(/Total : 68,70\s*€ \/ 68,70\s*€/)).toBeVisible();
  await unit.getByRole("radio", { name: "%" }).click();
  await expect(sheet.getByLabel("Pourcentage pour Admin E2E")).toHaveValue(
    "75",
  );
  await expect(sheet.getByLabel("Pourcentage pour Sam")).toHaveValue("25");

  // Saved while showing the amounts, it is still 75 % and 25 %.
  await unit.getByRole("radio", { name: "€" }).click();
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
  await admin
    .getByRole("button", { name: /Voir le détail de « Japonais »/ })
    .click();
  const detail = admin.getByRole("dialog", { name: "Détail de la dépense" });
  await expect(detail.getByText("75 %", { exact: true })).toBeVisible();
  await expect(detail.getByText("25 %", { exact: true })).toBeVisible();
  await expect(detail.getByText(/51,53\s*€/)).toBeVisible();

  // Amounts typed by hand show whole percentages, and looking at them as
  // percentages does not move a cent.
  await detail.getByRole("button", { name: "Modifier" }).click();
  const editSheet = admin.getByRole("dialog", { name: "Modifier la dépense" });
  await editSheet.getByLabel("Montant", { exact: true }).fill("10000");
  const editUnit = editSheet.getByRole("radiogroup", {
    name: "Mode de répartition",
  });
  await editUnit.getByRole("radio", { name: "€" }).click();
  await editSheet.getByLabel("Montant pour Admin E2E").fill("1234,56");
  await editUnit.getByRole("radio", { name: "%" }).click();
  await expect(editSheet.getByLabel("Pourcentage pour Admin E2E")).toHaveValue(
    "12",
  );
  await expect(editSheet.getByLabel("Pourcentage pour Sam")).toHaveValue("88");
  await editSheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editSheet).toBeHidden();
  await expect(admin.getByText(/On vous doit 8\s*765,44\s*€/)).toBeVisible();
  await expectNoA11yViolations(admin);
});

test("a deleted expense comes back for everyone when the member taps Annuler @EXP-011", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Coloc");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  const gus = await newUserPage(browser);
  await open(gus, inviteLink);
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(admin.getByText("2 membres")).toBeVisible();

  await admin.getByRole("tab", { name: "Comptes" }).click();
  await gus.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await sheet.getByLabel("Libellé", { exact: true }).fill("Courses");
  await sheet.getByLabel("Montant").fill("40");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
  const gusRow = gus.getByRole("button", {
    name: /Voir le détail de « Courses »/,
  });
  await expect(gusRow).toBeVisible();
  await expect(gus.getByText("Vous devez 20,00 €")).toBeVisible();

  // The admin deletes it (the trash behind the swiped row, as the keyboard
  // reaches it): it is gone for Gus too.
  const trash = admin.getByRole("button", { name: "Supprimer « Courses »" });
  await trash.focus();
  await trash.click();
  await expect(gusRow).toBeHidden();
  await expect(gus.getByText("Vous devez 20,00 €")).toBeHidden();

  // Annuler brings it back as it was, for everyone.
  await admin.getByRole("button", { name: "Annuler" }).dblclick();
  await expect(admin.getByText("« Courses » supprimée")).toBeHidden();
  await expect(gusRow).toBeVisible();
  await expect(gusRow.getByText("40,00 €")).toBeVisible();
  await expect(gus.getByText("Vous devez 20,00 €")).toBeVisible();
  await expect(admin.getByText("On vous doit 20,00 €")).toBeVisible();
  // Only once, even on a double tap.
  await admin.waitForTimeout(500);
  await expect(
    admin.getByRole("button", { name: /Voir le détail de « Courses »/ }),
  ).toHaveCount(1);
  await expectNoA11yViolations(admin);
});

test("a member edits an expense or a reimbursement by sliding its row to the right, or with the keyboard @EXP-001 @EXP-007 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Glisse");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  const gus = await newUserPage(browser);
  await open(gus, inviteLink);
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(admin.getByText("2 membres")).toBeVisible();

  await admin.getByRole("tab", { name: "Comptes" }).click();
  await gus.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const addSheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await addSheet.getByLabel("Libellé", { exact: true }).fill("Courses");
  await addSheet.getByLabel("Montant").fill("40");
  await addSheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(addSheet).toBeHidden();

  const rows = admin
    .getByRole("region", { name: "Dépenses" })
    .getByRole("listitem");
  const slideRight = async (row: Locator, share: number) => {
    const box = await row.boundingBox();
    if (!box) throw new Error("no row");
    const x = box.x + 70;
    await swipe(admin, box.y + box.height / 2, x, x + box.width * share);
  };
  const selectedText = (field: Locator) =>
    field.evaluate((input: HTMLInputElement) =>
      input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0),
    );
  const expense = rows.filter({ hasText: "Courses" });
  const editSheet = admin.getByRole("dialog", { name: "Modifier la dépense" });

  // A short slide springs back.
  await slideRight(expense, 0.06);
  await admin.waitForTimeout(400);
  await expect(admin.getByRole("dialog")).toHaveCount(0);

  // A long one opens the form right away, with the expense in it.
  await slideRight(expense, 0.5);
  await expect(editSheet).toBeVisible();
  await expect(editSheet.getByLabel("Libellé", { exact: true })).toHaveValue(
    "Courses",
  );
  // The amount is selected: typing replaces it.
  const amount = editSheet.getByLabel("Montant");
  await expect(amount).toBeFocused();
  await expect.poll(() => selectedText(amount)).toBe("40,00");
  await expectNoA11yViolations(admin);
  await admin.keyboard.type("50");
  await expect(amount).toHaveValue("50");
  // Coming back to the field with a tap selects it again.
  await editSheet.getByLabel("Libellé", { exact: true }).tap();
  await amount.tap();
  await expect.poll(() => selectedText(amount)).toBe("50");
  await admin.keyboard.type("60");
  await editSheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editSheet).toBeHidden();
  await expect(gus.getByText("Vous devez 30,00 €")).toBeVisible();

  // The keyboard reaches the same edit button behind the row.
  const edit = admin.getByRole("button", { name: "Modifier « Courses »" });
  await edit.focus();
  await expectNoA11yViolations(admin);
  await edit.press("Enter");
  await expect(editSheet).toBeVisible();
  await editSheet.getByRole("button", { name: "Annuler" }).click();
  await expect(editSheet).toBeHidden();

  // A tap still opens the detail.
  await expense.getByRole("button", { name: /Voir le détail/ }).tap();
  const detail = admin.getByRole("dialog", { name: "Détail de la dépense" });
  await expect(detail).toBeVisible();

  // Editing from there starts on the amount too.
  await detail.getByRole("button", { name: "Modifier" }).tap();
  await expect(detail).toBeHidden();
  await expect(amount).toBeFocused();
  await editSheet.getByRole("button", { name: "Annuler" }).click();
  await expect(editSheet).toBeHidden();

  // A reimbursement in the same list slides the same way.
  await admin
    .getByRole("link", { name: /Voir les soldes et les remboursements/ })
    .click();
  await admin
    .getByRole("button", { name: /^Valider le remboursement/ })
    .click();
  await expect(admin.getByText("Tout est équilibré !")).toBeVisible();
  await admin.goBack();
  await expect(rows).toHaveCount(2);
  await slideRight(rows.filter({ hasNotText: "Courses" }), 0.5);
  const settlementSheet = admin.getByRole("dialog", {
    name: "Modifier le remboursement",
  });
  await expect(settlementSheet).toBeVisible();
  const settled = settlementSheet.getByLabel("Montant");
  await settled.tap();
  await expect.poll(() => selectedText(settled)).toBe("30,00");
});

test("an expense preview shows its payer in their member color and its date, and the split only in the detail", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Preview");
  await admin.getByRole("tab", { name: "Comptes" }).click();

  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await sheet.getByLabel("Libellé", { exact: true }).fill("Biocoop");
  await sheet.getByLabel("Montant").fill("85,00");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();

  const row = admin.getByRole("button", {
    name: /Voir le détail de « Biocoop »/,
  });
  const today = new Intl.DateTimeFormat("fr", { dateStyle: "medium" }).format(
    new Date(),
  );
  await expect(row.getByText("Payé par", { exact: true })).toBeVisible();
  await expect(row.getByText("Admin E2E", { exact: true })).toBeVisible();
  await expect(row.getByText(today, { exact: true })).toBeVisible();
  await expect(row.getByText("Parts égales")).toHaveCount(0);
  await expectNoA11yViolations(admin);

  await row.click();
  const detail = admin.getByRole("dialog", { name: "Détail de la dépense" });
  await expect(detail.getByText("Détail de la répartition")).toBeVisible();
});

test("checking an item in a store pre-fills the new expense label with that store @EXP-004", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Caisse");
  await addItems(admin, "Baguette");

  // Create store "Boulangerie" by dropping "Baguette" onto "Nouveau magasin".
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Baguette »" }),
    "Nouveau magasin",
  );
  const newStoreDialog = admin.getByRole("dialog", { name: "Nouveau magasin" });
  await newStoreDialog.getByLabel("Nom du magasin").fill("Boulangerie");
  await newStoreDialog.getByRole("button", { name: "Créer" }).click();
  await expect(newStoreDialog).toBeHidden();

  // Check "Baguette" inside "Boulangerie".
  const bakerySection = admin.getByRole("region", { name: "Boulangerie" });
  await bakerySection.getByRole("checkbox", { name: "Baguette" }).click();
  await expect(admin.getByText("Fait (1)")).toBeVisible();

  // Open the Comptes tab and tap "+"; label is pre-filled with "Boulangerie".
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await expect(sheet.getByLabel("Libellé", { exact: true })).toHaveValue(
    "Boulangerie",
  );
  await expect(
    sheet.getByText("Dernier magasin coché : Boulangerie"),
  ).toBeVisible();

  // Tapping the selected store chip deselects it and keeps the label empty.
  await sheet
    .getByRole("button", { name: "Désélectionner « Boulangerie »" })
    .click();
  await expect(sheet.getByLabel("Libellé", { exact: true })).toHaveValue("");
  await sheet.getByRole("button", { name: "Annuler" }).click();
  await expect(sheet).toBeHidden();

  // Back on Liste: check an item in a second store ("Biocoop").
  await admin.getByRole("tab", { name: "Liste" }).click();
  await addItems(admin, "Tomates");
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Tomates »" }),
    "Nouveau magasin",
  );
  await newStoreDialog.getByLabel("Nom du magasin").fill("Biocoop");
  await newStoreDialog.getByRole("button", { name: "Créer" }).click();
  await expect(newStoreDialog).toBeHidden();
  const biocoopSection = admin.getByRole("region", { name: "Biocoop" });
  await biocoopSection.getByRole("checkbox", { name: "Tomates" }).click();
  await expect(admin.getByText("Fait (2)")).toBeVisible();

  // Reopening "+" immediately proposes "Biocoop" first in the suggestions strip.
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  await expect(sheet.getByLabel("Libellé", { exact: true })).toHaveValue(
    "Biocoop",
  );
  await expect(
    sheet.getByLabel("Libellés courants").getByRole("button").first(),
  ).toHaveText("Biocoop");
});

test("removing or adding a member keeps past expenses and balances unchanged @EXP-008", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Vacances");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);

  const bob = await newUserPage(browser);
  await open(bob, inviteLink);
  await bob.getByLabel("Votre prénom").fill("Bob");
  await bob.getByRole("button", { name: "Rejoindre en invité" }).click();

  const gus = await newUserPage(browser);
  await open(gus, inviteLink);
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();

  await expect(admin.getByText("3 membres")).toBeVisible();

  // Admin pays 60,00 € split equally among the 3 members (20 € each -> owed 40 €).
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await sheet.getByLabel("Libellé", { exact: true }).fill("Courses");
  await sheet.getByLabel("Montant").fill("60");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
  await expect(admin.getByText(/On vous doit 40,00\s*€/)).toBeVisible();

  // Remove Gus: the confirmation dialog states that past expenses and balances stay unchanged.
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin.getByRole("button", { name: "Retirer Gus du groupe" }).click();
  const dialog = admin.getByRole("alertdialog", {
    name: "Retirer Gus du groupe",
  });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(
    "Les dépenses passées et les soldes existants restent inchangés.",
  );
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await expectNoA11yViolations(admin);
  await dialog.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(admin.getByText("2 membres")).toBeVisible();

  // Back on Comptes: Courses stays split among the 3 (owed 40 €), and Gus remains in the detail & balances.
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await expect(admin.getByText(/On vous doit 40,00\s*€/)).toBeVisible();
  const detailButton = admin.getByRole("button", {
    name: /Voir le détail de « Courses »/,
  });
  await detailButton.click();
  const detail = admin.getByRole("dialog");
  await expect(detail).toContainText("Bob");
  await expect(detail).toContainText("Gus");
  await detail.getByRole("button", { name: /Fermer|Terminé/ }).click();
  await expect(detail).toBeHidden();

  // Adding a new member (Chloé) does not recalculate past expenses.
  const chloe = await newUserPage(browser);
  await open(chloe, inviteLink);
  await chloe.getByLabel("Votre prénom").fill("Chloé");
  await chloe.getByRole("button", { name: "Rejoindre en invité" }).click();

  await expect(admin.getByText(/On vous doit 40,00\s*€/)).toBeVisible();
  await detailButton.click();
  await expect(detail).toContainText("Bob");
  await expect(detail).toContainText("Gus");
  await expect(detail).not.toContainText("Chloé");
});

test("an owner renames the group from its settings, and everyone sees the new name @GRP-008 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Colloc");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await guest.getByLabel("Votre prénom").fill("Lola");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
  await guest.getByRole("tab", { name: "Membres" }).click();
  await expect(guest.getByRole("heading", { name: "2 membres" })).toBeVisible();

  // Only owners are offered to rename.
  const rename = (page: Page) =>
    page.getByRole("button", { name: /Renommer le groupe/ });
  await expect(rename(admin)).toBeVisible();
  await expect(rename(guest)).toHaveCount(0);

  // The whole name is selected, so typing replaces it.
  const title = (page: Page, name: string) =>
    page.getByRole("heading", { level: 1, name, exact: true });
  const field = admin.getByRole("textbox", { name: "Nom du groupe" });
  await rename(admin).tap();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Colloc");
  await expectNoA11yViolations(admin);
  await admin.keyboard.type("Coloc");
  await admin.keyboard.press("Enter");
  await expect(title(admin, "Coloc")).toBeVisible();
  await expect(title(guest, "Coloc")).toBeVisible();
  await expect(rename(admin)).toBeFocused();

  // Tapping elsewhere saves.
  await rename(admin).tap();
  await field.fill("Chalet");
  await title(admin, "Coloc").tap();
  await expect(field).toBeHidden();
  await expect(title(guest, "Chalet")).toBeVisible();

  // Escape, the cross and an empty name keep the current one.
  await rename(admin).tap();
  await field.fill("Autre");
  await field.press("Escape");
  await expect(field).toBeHidden();
  await rename(admin).tap();
  await field.fill("Autre");
  await admin.getByRole("button", { name: "Annuler", exact: true }).tap();
  await expect(field).toBeHidden();
  await rename(admin).tap();
  await field.fill(" ");
  await expect(
    admin.getByRole("button", { name: "Enregistrer", exact: true }),
  ).toBeDisabled();
  await title(admin, "Chalet").tap();
  await expect(field).toBeHidden();
  await admin.reload();
  await expect(title(admin, "Chalet")).toBeVisible();
});

test("the members tab gathers the people, the invite link and the group itself @GRP-014 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, {
    storageState: ADMIN_STATE,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await open(admin, "/");
  await createGroup(admin, "Famille");
  const bar = admin.getByRole("tablist", { name: "Navigation du groupe" });
  await expect(bar.getByRole("tab")).toHaveText([
    "Liste",
    "Comptes",
    "Membres",
  ]);

  // An owner finds everything on the tab, with no page to open.
  await bar.getByRole("tab", { name: "Membres" }).click();
  const action = (page: Page, name: string | RegExp) =>
    page.getByRole("button", { name });
  await expect(admin.getByRole("heading", { name: "1 membre" })).toBeVisible();
  await expect(
    admin.getByRole("listitem").filter({ hasText: "(vous)" }),
  ).toContainText("Propriétaire");
  await expect(action(admin, /Renommer le groupe/)).toBeVisible();
  await expect(action(admin, "Quitter le groupe")).toBeVisible();
  await expect(action(admin, "Supprimer le groupe")).toBeVisible();
  await action(admin, "Créer un lien d’invitation").click();
  const inviteLink = await copyInviteLink(admin);
  await expectNoA11yViolations(admin);

  // A guest sees who is there and can leave, nothing more.
  const gus = await newUserPage(browser);
  await open(gus, inviteLink);
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();
  await gus.getByRole("tab", { name: "Membres" }).click();
  await expect(gus.getByRole("heading", { name: "2 membres" })).toBeVisible();
  await expect(action(gus, "Quitter le groupe")).toBeVisible();
  await expect(action(gus, "Créer un lien d’invitation")).toHaveCount(0);
  await expect(action(gus, "Supprimer le lien")).toHaveCount(0);
  await expect(action(gus, /Renommer le groupe/)).toHaveCount(0);
  await expect(action(gus, "Supprimer le groupe")).toHaveCount(0);
  await expectNoA11yViolations(gus);

  // An address kept from before still opens the tab.
  await open(admin, `${new URL(admin.url()).pathname}?tab=settings`);
  await expect(bar.getByRole("tab", { name: "Membres" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("the accounts' settings save with Terminé, and the phone's back button leaves them as they were @EXP-002 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Devises");
  const settings = admin.getByRole("button", { name: "Réglages des comptes" });
  // The button of the list is another one, at the same place.
  await expect(settings).toHaveCount(0);
  await admin.getByRole("tab", { name: "Comptes" }).click();
  const title = admin.getByRole("heading", {
    level: 1,
    name: "Réglages des comptes",
  });
  const euro = admin.getByRole("radio", { name: "Euro (€)" });
  const pound = admin.getByRole("radio", { name: /Livre sterling/ });

  await settings.click();
  await expect(title).toBeVisible();
  await expect(admin.locator("[data-slot=round-button]")).toHaveCount(0);
  await pound.click();
  await expect(pound).toBeChecked();
  await admin.goBack();
  await expect(title).toBeHidden();
  await expect(admin.getByText(/0,00\s*€/).first()).toBeVisible();

  await settings.click();
  await expect(euro).toBeChecked();
  await pound.click();
  await admin.getByRole("button", { name: "Terminé" }).click();
  await expect(title).toBeHidden();
  await expect(admin.getByText(/0,00\s*£/).first()).toBeVisible();
  await expect(admin.getByRole("tab", { name: "Comptes" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expectNoA11yViolations(admin);
});

test("a member organizes the stores and the item catalog from the list @MAG-006 @UI-002", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Rangement");
  await addItems(admin, "Pommes");

  await organizeList(admin);
  const stores = admin.getByRole("region", { name: "Magasins" });
  const rows = stores.getByRole("listitem");
  await addStores(admin, "Primeur", "Pharmacie");
  await expect(rows).toContainText(["Primeur", "Pharmacie"]);
  await expect(rows.nth(0)).toContainText("vide");
  await expectNoA11yViolations(admin);
  await doneOrganizing(admin);
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Pommes »" }),
    "Primeur",
  );
  await expect(admin.getByRole("region", { name: "Primeur" })).toBeVisible();

  // Every store is there, with what is left to buy in it.
  await organizeList(admin);
  await expect(rows.nth(0)).toContainText("1 à faire");
  await expect(rows.nth(1)).toContainText("vide");
  await expect(admin.getByRole("checkbox", { name: "Pommes" })).toBeHidden();

  // The catalog is one tap away, and leads back here.
  await admin.getByRole("link", { name: /Catalogue d’articles/ }).click();
  await expect(
    admin.getByRole("heading", { level: 1, name: "Catalogue d’articles" }),
  ).toBeVisible();
  await expectNoA11yViolations(admin);
  await admin.getByRole("link", { name: "Retour" }).click();
  await expect(rows).toHaveCount(2);

  await storeAction(admin, "Primeur", "Renommer");
  const field = admin.getByLabel("Nouveau nom du magasin");
  await field.fill("Spar");
  await field.press("Enter");
  await expect(rows.nth(0)).toContainText("Spar");
  await doneOrganizing(admin);
  await expect(
    admin
      .getByRole("region", { name: "Spar" })
      .getByRole("checkbox", { name: "Pommes" }),
  ).toBeVisible();

  // The phone's back button closes the mode too, not the group.
  await organizeList(admin);
  await admin.goBack();
  await expect(admin.getByRole("checkbox", { name: "Pommes" })).toBeVisible();
  await expect(
    admin.getByRole("heading", { level: 1, name: "Rangement" }),
  ).toBeVisible();
});

test("a store slides right to be renamed, and a deleted store can be put back with its items @MAG-001", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Gestes");
  await addItems(admin, "Pain");
  await organizeList(admin);
  await addStores(admin, "Boulangerie", "Picard");
  await doneOrganizing(admin);
  await dragToStoreDropZone(
    admin,
    admin.getByRole("button", { name: "Déplacer « Pain »" }),
    "Boulangerie",
  );
  await expect(
    admin.getByRole("region", { name: "Boulangerie" }),
  ).toBeVisible();

  await organizeList(admin);
  const rows = admin
    .getByRole("region", { name: "Magasins" })
    .getByRole("listitem");
  const row = await rows.first().boundingBox();
  if (!row) {
    throw new Error("no store row");
  }
  const y = row.y + row.height / 2;
  await swipe(admin, y, row.x + 90, row.x + 290);
  const field = admin.getByLabel("Nouveau nom du magasin");
  await expect(field).toBeFocused();
  await field.fill("Fournil");
  await field.press("Enter");
  await expect(rows).toContainText(["Fournil", "Picard"]);

  await storeAction(admin, "Fournil", "Supprimer");
  await expect(rows).toHaveCount(1);
  await admin.getByRole("button", { name: "Annuler" }).click();
  await expect(rows).toContainText(["Fournil", "Picard"]);
  await expect(rows.first()).toContainText("1 à faire");
  await doneOrganizing(admin);
  await expect(
    admin
      .getByRole("region", { name: "Fournil" })
      .getByRole("checkbox", { name: "Pain" }),
  ).toBeVisible();
});

test("an item dragged half over two stores goes to the upper one, the one it hides @MAG-004", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Magasin recouvert");
  await addItems(admin, "Dessert");

  await organizeList(admin);
  await addStores(admin, "Papeterie", "Primeur");
  await doneOrganizing(admin);

  const handle = admin.getByRole("button", { name: "Déplacer « Dessert »" });
  const start = await handle.boundingBox();
  expect(start).toBeTruthy();
  if (!start) return;
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  const cdp = await admin.context().newCDPSession(admin);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", curY = y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y: curY }],
    });
  await touch("touchStart");
  // A finger rests a moment on a row before the row follows it.
  await admin.waitForTimeout(400);
  await touch("touchMove", y + 12);
  const upper = admin.locator('[data-empty-store-drop="Papeterie"]');
  const lower = admin.locator('[data-empty-store-drop="Primeur"]');
  await expect(lower).toBeVisible();
  // The zones slide in: measure them once they are still.
  await admin.waitForTimeout(400);
  const above = await upper.boundingBox();
  const below = await lower.boundingBox();
  expect(above && below).toBeTruthy();
  if (!above || !below) return;
  // The row covers both zones, its middle already just over the lower one.
  const toY = (above.y + above.height + below.y) / 2 + 12;
  for (let step = 1; step <= 10; step++) {
    await touch("touchMove", y + 12 + ((toY - (y + 12)) * step) / 10);
    await admin.waitForTimeout(16);
  }
  await admin.waitForTimeout(100);
  await touch("touchEnd");

  await expect(
    admin
      .getByRole("region", { name: "Papeterie" })
      .getByRole("checkbox", { name: "Dessert" }),
  ).toBeVisible();
});

test("a guest who gets an account keeps the default split and their balance @ACC-003", async ({
  browser,
}) => {
  const admin = await newUserPage(browser, { storageState: ADMIN_STATE });
  await open(admin, "/");
  await createGroup(admin, "Vacances");
  await admin.getByRole("tab", { name: "Membres" }).click();
  await admin
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const inviteLink = await copyInviteLink(admin);
  const guest = await newUserPage(browser);
  await open(guest, inviteLink);
  await guest.getByLabel("Votre prénom").fill("Noé");
  await guest.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(guest.getByRole("tab", { name: "Liste" })).toBeVisible();

  // A 60/40 default split, then an expense the guest owes 40 % of.
  await admin.getByRole("tab", { name: "Comptes" }).click();
  await admin.getByRole("button", { name: "Réglages des comptes" }).click();
  await admin
    .getByRole("radio", { name: /Pourcentages personnalisés/ })
    .click();
  await admin.getByRole("button", { name: "60/40" }).click();
  await admin.getByRole("button", { name: "Terminé" }).click();
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = admin.getByRole("dialog", { name: "Ajouter une dépense" });
  await sheet.getByLabel("Libellé", { exact: true }).fill("Location");
  await sheet.getByLabel("Montant").fill("100");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();

  // The guest creates an account.
  await open(guest, "/");
  await guest.getByRole("link", { name: "Créer un compte" }).click();
  const email = uniqueEmail("noe");
  await fillSignUp(
    guest,
    { name: "Noé", email, password: "password1234" },
    "Créer le compte",
  );
  await open(guest, await linkFromEmail(email, /Confirm/));
  await guest.getByRole("link", { name: /Vacances/ }).click();

  // They owe what the guest owed, and are the only Noé of the group.
  await guest.getByRole("tab", { name: "Comptes" }).click();
  await expect(guest.getByText("Vous devez 40,00 €")).toBeVisible();
  await guest
    .getByRole("link", { name: /Voir les soldes et les remboursements/ })
    .click();
  await expect(
    guest.getByRole("heading", { level: 1, name: "Soldes" }),
  ).toBeVisible();
  await expect(
    guest.getByRole("listitem").filter({ hasText: /^NO\s*Noé/ }),
  ).toHaveCount(1);

  // The default split is still 60/40.
  await admin.getByRole("button", { name: "Ajouter une dépense" }).click();
  await expect(sheet.getByText(/Par défaut : .*60 %.*40 %/)).toBeVisible();
});
