import { createServer } from "node:net";
import type { AddressInfo, Socket } from "node:net";
import type { Page } from "@playwright/test";
import {
  ADMIN,
  addItems,
  addStores,
  organizeList,
  storeAction,
  copyInviteLink,
  createGroup,
  expect,
  expectNoA11yViolations,
  newUserPage,
  open,
  test,
  createList,
  listAction,
  openLists,
  switchToList,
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

test("a signed-in person opens their list without network and can still use it @UI-007 @OFF-001 @UI-002 @UI-003", async ({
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
  await expect(milk).toBeEnabled();
  await expectNoA11yViolations(page);

  // The list is live again once the network answers.
  await page.context().setOffline(false);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await milk.click();
  await expect(milk).toBeHidden();
});

test("a signed-in person who loses the network with the list open keeps it, even after a reload, without what needs the server @UI-007 @OFF-001", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await openListWithMilk(page);
  const milk = page.getByRole("checkbox", { name: "Lait" });
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(milk).toBeEnabled();

  await addItems(page, "Pain");
  await page.getByRole("checkbox", { name: "Pain" }).click();
  const clear = page.getByRole("button", {
    name: "Effacer les éléments faits",
  });
  await expect(clear).toBeEnabled();

  await page.context().setOffline(true);
  await expect(banner).toBeVisible();
  await expect(milk).toBeEnabled();
  await expect(clear).toBeDisabled();

  await page.reload();
  await expect(milk).toBeVisible();
  await expect(banner).toBeVisible();
  await expect(clear).toBeDisabled();

  await page.context().setOffline(false);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await expect(clear).toBeEnabled();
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

/** Renames an item from the menu its name opens. */
async function renameItem(page: Page, from: string, to: string) {
  await page.getByText(from, { exact: true }).click();
  await page.getByRole("menuitem", { name: "Renommer" }).click();
  const field = page.getByRole("textbox", { name: "Nouveau nom" });
  await field.fill(to);
  await field.press("Enter");
  await expect(field).toBeHidden();
}

const emojiOf = (page: Page, name: string, emoji: string) =>
  page.getByRole("button", {
    name: `Changer l’emoji de « ${name} » (${emoji})`,
  });

/** Picks an emoji by typing it, whatever the picker proposes. */
async function chooseEmoji(page: Page, name: string, emoji: string) {
  await page
    .getByRole("button", { name: `Changer l’emoji de « ${name} »` })
    .click();
  const picker = page.getByRole("dialog", { name: `Emoji pour « ${name} »` });
  await picker.getByRole("searchbox").fill(emoji);
  await picker.getByRole("button", { name: emoji }).click();
  await expect(picker).toBeHidden();
  await expect(emojiOf(page, name, emoji)).toBeVisible();
}

async function addExpense(page: Page, label: string, amount: string) {
  await page.getByRole("button", { name: "Ajouter une dépense" }).click();
  const sheet = page.getByRole("dialog", { name: "Ajouter une dépense" });
  await sheet.getByLabel("Libellé", { exact: true }).fill(label);
  await sheet.getByLabel("Montant").fill(amount);
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
}

const expenseRow = (page: Page, label: string) =>
  page.getByRole("button", { name: `Voir le détail de « ${label} »` });

async function editAmount(page: Page, label: string, amount: string) {
  await expenseRow(page, label).click();
  await page
    .getByRole("dialog", { name: "Détail de la dépense" })
    .getByRole("button", { name: "Modifier" })
    .click();
  const sheet = page.getByRole("dialog", { name: "Modifier la dépense" });
  await sheet.getByLabel("Montant").fill(amount);
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
}

test("a trip to a pharmacy without network reaches the group once, even if the app is closed in between @OFF-001 @OFF-002 @UI-002", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await createGroup(page, "Pharmacie sans réseau");
  await addItems(page, "Pansement", "Sirop");
  await page.getByRole("tab", { name: "Comptes" }).click();
  await expect(page.getByText("Aucune dépense pour l’instant.")).toBeVisible();
  await page.getByRole("tab", { name: "Liste" }).click();
  const listUrl = page.url();
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  const other = await newUserPage(browser);
  await signInWithServiceWorker(other);
  await open(other, listUrl);
  await expect(other.getByRole("checkbox", { name: "Sirop" })).toBeVisible();

  await page.context().setOffline(true);
  await expect(banner).toBeVisible();
  await renameItem(page, "Pansement", "Pansements");
  await page.getByRole("checkbox", { name: "Sirop" }).click();
  await expect(page.getByText("Fait (1)")).toBeVisible();
  await addItems(page, "Aspirine");
  await chooseEmoji(page, "Aspirine", "💊");
  await page.getByRole("tab", { name: "Comptes" }).click();
  await addExpense(page, "Pharmacie", "12,50");
  await expect(expenseRow(page, "Pharmacie")).toHaveCount(1);
  await expect(expenseRow(page, "Pharmacie")).toContainText("12,50 €");
  await expect(banner).toContainText("5 modifications en attente");
  await expectNoA11yViolations(page);

  // Closed, then opened again, still without network.
  await page.goto(listUrl);
  await expect(
    page.getByRole("checkbox", { name: "Pansements" }),
  ).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Aspirine" })).toBeVisible();
  await expect(emojiOf(page, "Aspirine", "💊")).toBeVisible();
  await expect(page.getByText("Fait (1)")).toBeVisible();
  await expect(banner).toContainText("5 modifications en attente");
  await expect(other.getByRole("checkbox", { name: "Aspirine" })).toHaveCount(
    0,
  );

  await page.context().setOffline(false);
  await expect(other.getByRole("checkbox", { name: "Aspirine" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    other.getByRole("checkbox", { name: "Pansements" }),
  ).toBeVisible();
  await expect(emojiOf(other, "Aspirine", "💊")).toBeVisible();
  await expect(other.getByText("Fait (1)")).toBeVisible();
  await other.getByRole("tab", { name: "Comptes" }).click();
  await expect(expenseRow(other, "Pharmacie")).toHaveCount(1);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText(/en attente/)).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Aspirine" })).toHaveCount(1);
});

test("on the list, the last name received wins and an item removed meanwhile stays removed, without a message @OFF-003", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await createGroup(page, "Liste à deux");
  await addItems(page, "Pansement", "Sirop");
  const other = await newUserPage(browser);
  await signInWithServiceWorker(other);
  await open(other, page.url());
  const item = (of: Page, name: string) =>
    of.getByRole("checkbox", { name, exact: true });
  await expect(item(other, "Sirop")).toBeVisible();

  await page.context().setOffline(true);
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(banner).toBeVisible();
  await renameItem(page, "Pansement", "Compresses");
  await item(page, "Sirop").click();
  await expect(page.getByText("Fait (1)")).toBeVisible();

  await renameItem(other, "Pansement", "Bandes");
  await other.getByText("Sirop", { exact: true }).click();
  await other.getByRole("menuitem", { name: "Supprimer" }).click();
  await expect(item(other, "Sirop")).toHaveCount(0);

  await page.context().setOffline(false);
  await expect(item(other, "Compresses")).toBeVisible({ timeout: 30_000 });
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText(/en attente/)).toHaveCount(0);
  for (const of of [page, other]) {
    await expect(of.getByRole("checkbox")).toHaveCount(1);
    await expect(item(of, "Compresses")).toBeVisible();
    await expect(of.getByText(/Fait \(/)).toHaveCount(0);
  }
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("an expense changed meanwhile keeps the group's version, and the member is told until they close the message @OFF-004 @OFF-005 @UI-002", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await createGroup(page, "Conflit");
  await page.getByRole("tab", { name: "Comptes" }).click();
  await addExpense(page, "Courses", "40");
  const accountsUrl = page.url();
  const other = await newUserPage(browser);
  await signInWithServiceWorker(other);
  await open(other, accountsUrl);
  await expect(expenseRow(other, "Courses")).toContainText("40,00 €");

  await page.context().setOffline(true);
  await expect(
    page.getByRole("status").filter({ hasText: "Hors connexion" }),
  ).toBeVisible();
  await editAmount(page, "Courses", "45");
  await expect(expenseRow(page, "Courses")).toContainText("45,00 €");
  await editAmount(other, "Courses", "42");
  await expect(expenseRow(other, "Courses")).toContainText("42,00 €");

  await page.context().setOffline(false);
  const message = page.getByRole("alert").filter({ hasText: "enregistrée" });
  await expect(message).toBeVisible({ timeout: 30_000 });
  await expect(message).toContainText(
    "Modifier la dépense « Courses » (45,00 €)",
  );
  await expect(message).toContainText(
    "Un autre membre a fait une modification",
  );
  await expect(expenseRow(page, "Courses")).toContainText("42,00 €");
  await expectNoA11yViolations(page);

  await page.reload();
  await expect(message).toBeVisible();
  await message.getByRole("button", { name: "J’ai compris" }).click();
  await expect(message).toBeHidden();
  await page.reload();
  await expect(expenseRow(page, "Courses")).toContainText("42,00 €");
  await expect(message).toBeHidden();
});

test("a reimbursement is validated and edited without network, but only once if another member validated it too @OFF-001 @OFF-007 @EXP-007 @UI-002", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await createGroup(page, "Dettes");
  await page.getByRole("tab", { name: "Membres" }).click();
  await page
    .getByRole("button", { name: "Créer un lien d’invitation" })
    .click();
  const gus = await newUserPage(browser);
  await open(gus, await copyInviteLink(page));
  await gus.getByLabel("Votre prénom").fill("Gus");
  await gus.getByRole("button", { name: "Rejoindre en invité" }).click();
  await expect(page.getByText("2 membres")).toBeVisible();
  await page.getByRole("tab", { name: "Comptes" }).click();
  await addExpense(page, "Courses", "40");

  const openBalances = (of: Page) =>
    of
      .getByRole("link", { name: /Voir les soldes et les remboursements/ })
      .click();
  const validate = (of: Page) =>
    of.getByRole("button", { name: /^Valider le remboursement/ });
  const recorded = (of: Page) =>
    of.getByRole("listitem").filter({ hasText: "Remboursement effectué" });
  await openBalances(page);
  await gus.getByRole("tab", { name: "Comptes" }).click();
  await openBalances(gus);
  await expect(validate(gus)).toBeVisible();
  await expect(validate(page)).toBeVisible();
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  const waiting = page.getByText(/en attente/);

  // Without network: validated, then corrected to what was really paid.
  await page.context().setOffline(true);
  await expect(banner).toBeVisible();
  await validate(page).click();
  await expect(page.getByText("Tout est équilibré !")).toBeVisible();
  await recorded(page)
    .getByRole("button", { name: /^Modifier le remboursement/ })
    .first()
    .click();
  const sheet = page.getByRole("dialog", { name: "Modifier le remboursement" });
  await sheet.getByLabel("Montant").fill("15");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
  await expect(recorded(page)).toContainText("15,00 €");
  await expect(validate(page)).toHaveAccessibleName(/\(5,00\s€\)/);
  await expectNoA11yViolations(page);
  await page.context().setOffline(false);
  await expect(recorded(gus)).toContainText("15,00 €", { timeout: 30_000 });
  await expect(validate(gus)).toHaveAccessibleName(/\(5,00\s€\)/);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await expect(waiting).toHaveCount(0);

  // Both validate the rest: it counts once, and the late one is told.
  await page.context().setOffline(true);
  await expect(banner).toBeVisible();
  await validate(page).click();
  await expect(recorded(page)).toHaveCount(2);
  await validate(gus).click();
  await expect(recorded(gus)).toHaveCount(2);
  await page.context().setOffline(false);
  const message = page.getByRole("alert").filter({ hasText: "enregistrée" });
  await expect(message).toBeVisible({ timeout: 30_000 });
  await expect(message).toContainText("Ce remboursement a déjà été validé");
  await expect(recorded(page)).toHaveCount(2);
  await expect(page.getByText("Tout est équilibré !")).toBeVisible();
});

test("stores are added, renamed and reordered without network @OFF-001", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await createGroup(page, "Magasins");
  await organizeList(page);
  await addStores(page, "Boulangerie", "Bio");
  const storesUrl = page.url();
  const names = (of: Page) => of.getByRole("listitem");
  await expect(names(page)).toHaveText([/Boulangerie/, /Bio/]);

  await page.context().setOffline(true);
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(banner).toBeVisible();
  await addStores(page, "Pharmacie");
  await storeAction(page, "Bio", "Renommer");
  const field = page.getByRole("textbox", { name: "Nouveau nom du magasin" });
  await field.fill("Biocoop");
  await field.press("Enter");
  await expect(names(page)).toHaveText([/Boulangerie/, /Biocoop/, /Pharmacie/]);

  await chooseEmoji(page, "Pharmacie", "🧴");

  // The keyboard moves the new store to the top.
  const handle = page.getByRole("button", { name: /Déplacer « Pharmacie »/ });
  await handle.focus();
  await page.keyboard.press("Space");
  await page.waitForTimeout(300);
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(300);
  await page.keyboard.press("ArrowUp");
  await page.waitForTimeout(300);
  await page.keyboard.press("Space");
  const inOrder = [/Pharmacie/, /Boulangerie/, /Biocoop/];
  await expect(names(page)).toHaveText(inOrder);

  await page.context().setOffline(false);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText(/en attente/)).toHaveCount(0);
  const other = await newUserPage(browser);
  await signInWithServiceWorker(other);
  await open(other, storesUrl);
  await expect(names(other)).toHaveText(inOrder);
  await expect(emojiOf(other, "Pharmacie", "🧴")).toBeVisible();
  await expect(names(page)).toHaveText(inOrder);
});

test("every list opens and can be changed without network @LST-003 @OFF-001 @UI-002", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await createGroup(page, "Listes sans réseau");
  await addItems(page, "Ampoule");
  await createList(page, "Chez Papy");
  await addItems(page, "Piles");
  await switchToList(page, "Liste principale");
  await expect(page.getByRole("checkbox", { name: "Ampoule" })).toBeVisible();
  const listUrl = page.url();

  await page.context().setOffline(true);
  await page.goto(listUrl);
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(banner).toBeVisible();
  const sheet = await openLists(page);
  await expect(
    sheet.getByRole("button", { name: "Nouvelle liste secondaire" }),
  ).toBeDisabled();
  await expect(sheet.getByText(/demande du réseau/)).toBeVisible();
  await expectNoA11yViolations(page);
  await sheet.getByRole("button", { name: /^Chez Papy/ }).click();
  const items = (of: Page) => of.getByRole("listitem");
  await expect(items(page)).toHaveText([/Piles/]);
  await addItems(page, "Ampoule");
  await expect(items(page)).toHaveText([/Piles/, /Ampoule/]);
  await switchToList(page, "Liste principale");
  await expect(items(page)).toHaveText([/Ampoule/]);

  await page.context().setOffline(false);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText(/en attente/)).toHaveCount(0);
  const other = await newUserPage(browser);
  await signInWithServiceWorker(other);
  await open(other, listUrl);
  await expect(items(other)).toHaveText([/Ampoule/]);
  await switchToList(other, "Chez Papy");
  await expect(items(other)).toHaveText([/Piles/, /Ampoule/]);
});

test("losing the network while naming or deleting a list holds the action until it is back @OFF-001 @LST-004 @LST-005 @UI-002", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await createGroup(page, "Liste coupée");
  await createList(page, "Papy");
  await addItems(page, "Piles");
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });

  const sheet = await listAction(page, "Papy", "Renommer");
  await sheet.getByLabel("Nom de la liste").fill("Chez Papy");
  const save = sheet.getByRole("button", { name: "Enregistrer" });
  await expect(save).toBeEnabled();
  await page.context().setOffline(true);
  await expect(save).toBeDisabled();
  await page.context().setOffline(false);
  await expect(save).toBeEnabled({ timeout: 30_000 });
  await save.click();
  await expect(sheet.getByRole("button", { name: /^Chez Papy/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  await listAction(page, "Chez Papy", "Supprimer");
  const dialog = page.getByRole("alertdialog");
  const keep = dialog.getByRole("button", { name: /^Les garder/ });
  await expect(keep).toBeEnabled();
  await page.context().setOffline(true);
  await expect(keep).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "Tout supprimer" }),
  ).toBeDisabled();
  await expectNoA11yViolations(page);
  await page.context().setOffline(false);
  await expect(keep).toBeEnabled({ timeout: 30_000 });
  await keep.click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Liste coupée" }),
  ).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Piles" })).toBeVisible();
  await expect(banner).toBeHidden();
});

test("signing out with waiting changes asks first, and erases them only with network @OFF-006 @UI-002", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  const listUrl = await openListWithMilk(page);
  const milk = page.getByRole("checkbox", { name: "Lait" });
  const signOut = async () => {
    await page.getByRole("button", { name: "Menu du compte" }).click();
    await page.getByRole("menuitem", { name: "Se déconnecter" }).click();
  };
  const question = page.getByRole("alertdialog", { name: "Se déconnecter ?" });
  const confirm = question.getByRole("button", { name: "Se déconnecter" });

  // The website answers, but not the backend: the change cannot leave.
  await page.routeWebSocket(/\/sync/, () => undefined);
  await page.goto(listUrl);
  await milk.click();
  await expect(page.getByText("Fait (1)")).toBeVisible();

  await signOut();
  await expect(question).toContainText("1 modification en attente");
  await expectNoA11yViolations(page);
  await question.getByRole("button", { name: "Annuler" }).click();
  await expect(question).toBeHidden();
  await expect(page.getByText("Fait (1)")).toBeVisible();

  // Without network, the person stays signed in and loses nothing.
  await page.context().setOffline(true);
  await signOut();
  await confirm.click();
  await expect(page.getByText(/vous êtes toujours connecté/)).toBeVisible();
  await expect(page.getByText("Fait (1)")).toBeVisible();

  await page.context().setOffline(false);
  await signOut();
  await confirm.click();
  await expect(page).toHaveURL(/\/login/);
  const kept = await page.evaluate(() =>
    Object.keys(localStorage).filter((key) => key.includes("outbox")),
  );
  expect(kept).toEqual([]);

  // Nothing was sent: the item is still to do.
  const other = await newUserPage(browser);
  await signInWithServiceWorker(other);
  await open(other, listUrl);
  await expect(other.getByRole("checkbox", { name: "Lait" })).toBeVisible();
  await expect(other.getByText(/Fait \(/)).toHaveCount(0);
});

/**
 * A server that takes connections and never answers, as a phone sees the
 * backend while its Wi-Fi, mobile network or VPN is settling.
 */
async function startSilentServer() {
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  return {
    url: `ws://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () => {
      sockets.forEach((socket) => socket.destroy());
      server.close();
    },
  };
}

test("a connection attempt left without an answer is given up for a new one @UI-007", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  const listUrl = await openListWithMilk(page);
  await page.getByRole("checkbox", { name: "Lait" }).click();
  const clear = page.getByRole("button", {
    name: "Effacer les éléments faits",
  });
  await expect(clear).toBeEnabled();

  const silent = await startSilentServer();
  try {
    // Only the first attempt meets the silent server.
    await page.addInitScript((silentUrl) => {
      const Native = window.WebSocket;
      const seen = { attempts: 0, onlineEvents: 0 };
      Object.assign(window, { seen });
      window.addEventListener("online", () => (seen.onlineEvents += 1));
      window.WebSocket = class extends Native {
        constructor(url: string | URL, protocols?: string | Array<string>) {
          const isSync = String(url).includes("/sync");
          super(isSync && ++seen.attempts === 1 ? silentUrl : url, protocols);
        }
      };
    }, silent.url);
    await page.goto(listUrl);

    await expect(clear).toBeEnabled({ timeout: 9000 });
    await expect(
      page.getByRole("status").filter({ hasText: "Hors connexion" }),
    ).toBeHidden();
    const seen = await page.evaluate(
      () => (window as unknown as Record<"seen", Record<string, number>>).seen,
    );
    expect(seen.attempts).toBe(2);
    // Asking to reconnect every two seconds, not in a loop.
    expect(seen.onlineEvents).toBeLessThan(10);
  } finally {
    silent.stop();
  }
});

test("the app is live when the server answers, even if the browser says there is no network @UI-007", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  const listUrl = await openListWithMilk(page);
  await page.getByRole("checkbox", { name: "Lait" }).click();
  await expect(page.getByText("Fait (1)")).toBeVisible();

  // Some phones do so behind a VPN.
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, "onLine", { get: () => false }),
  );
  await page.goto(listUrl);
  await expect(
    page.getByRole("button", { name: "Effacer les éléments faits" }),
  ).toBeEnabled({ timeout: 15_000 });
  await expect(
    page.getByRole("status").filter({ hasText: "Hors connexion" }),
  ).toBeHidden();
});

test("without network, what waits for it cannot be asked for @OFF-001 @UI-002", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  await createGroup(page, `Hors ligne ${Date.now()}`);
  await page.getByRole("tab", { name: "Membres" }).click();
  const invite = page.getByRole("button", {
    name: "Créer un lien d’invitation",
  });
  const waiting = [
    invite,
    page.getByRole("button", { name: "Nouveau lien d’invitation" }),
    page.getByRole("button", { name: /Renommer le groupe/ }),
    page.getByRole("button", { name: "Quitter le groupe" }),
    page.getByRole("button", { name: "Supprimer le groupe" }),
  ];
  for (const button of waiting) {
    await expect(button).toBeEnabled();
  }

  await page.context().setOffline(true);
  const banner = page.getByRole("status").filter({ hasText: "Hors connexion" });
  await expect(banner).toBeVisible();
  for (const button of waiting) {
    await expect(button).toBeDisabled();
  }
  // Also right after coming from another tab.
  await page.getByRole("tab", { name: "Comptes" }).click();
  await page.getByRole("tab", { name: "Membres" }).click();
  expect(await invite.isDisabled()).toBe(true);
  await expectNoA11yViolations(page);

  await page.context().setOffline(false);
  await expect(banner).toBeHidden({ timeout: 30_000 });
  for (const button of waiting) {
    await expect(button).toBeEnabled();
  }

  // The account's page, for the admin who has every section.
  await open(page, "/account");
  const name = page.getByLabel("Nom", { exact: true });
  const save = page.getByRole("button", { name: "Enregistrer" });
  const create = page.getByRole("button", {
    name: "Créer un lien d’inscription",
  });
  const saved = await name.inputValue();
  await name.fill(`${saved} bis`);
  await expect(save).toBeEnabled();
  await expect(create).toBeEnabled();
  await page.context().setOffline(true);
  await expect(banner).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(create).toBeDisabled();
});

test("asking again for an invite link while the server is slow creates one link @OFF-001 @INV-001", async ({
  browser,
}) => {
  const page = await newUserPage(browser);
  await signInWithServiceWorker(page);
  // The connection stays open, but what the page asks for is held back.
  const held = { on: false, sends: [] as Array<() => void> };
  await page.routeWebSocket(/\/sync/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((message) => {
      if (held.on && String(message).includes("invitations:create")) {
        held.sends.push(() => server.send(message));
      } else {
        server.send(message);
      }
    });
  });
  await open(page, "/");
  await createGroup(page, `Lent ${Date.now()}`);
  await page.getByRole("tab", { name: "Membres" }).click();
  const invite = page.getByRole("button", {
    name: "Créer un lien d’invitation",
  });
  await expect(invite).toBeEnabled();

  held.on = true;
  await invite.click();
  await expect.poll(() => held.sends.length).toBe(1);
  await expect(invite).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Nouveau lien d’invitation" }),
  ).toBeDisabled();
  await page.getByRole("tab", { name: "Comptes" }).click();
  await page.getByRole("tab", { name: "Membres" }).click();
  await expect(invite).toBeDisabled();

  held.sends.forEach((send) => send());
  await expect(
    page.getByRole("button", { name: "Copier le lien" }),
  ).toHaveCount(1);
});
