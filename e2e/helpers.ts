import AxeBuilder from "@axe-core/playwright";
import { test as base, expect } from "@playwright/test";
import type {
  Browser,
  BrowserContextOptions,
  Page,
  TestInfo,
} from "@playwright/test";
import { CALL_ANNOTATION } from "../scripts/specs/reach.ts";

/** Pages opened with newUserPage during the current test. */
const userPages: Array<Page> = [];

function videoMode(testInfo: TestInfo) {
  const video = testInfo.project.use.video;
  return typeof video === "string" ? video : (video?.mode ?? "off");
}

/**
 * Playwright records videos only for the contexts it creates itself. This
 * fixture closes the contexts of newUserPage at the end of each test and
 * attaches their videos, so they appear in reports like the others.
 */
export const test = base.extend<{ userPageVideos: void }>({
  page: async ({ page }, use, testInfo) => {
    noteConvexCalls(page, testInfo);
    await use(page);
  },
  userPageVideos: [
    // Playwright requires the destructuring pattern, even when empty.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, testInfo) => {
      userPages.length = 0;
      await use();
      const failed = testInfo.status !== testInfo.expectedStatus;
      const mode = videoMode(testInfo);
      const keep =
        mode === "on" || (failed && mode.startsWith("retain-on-failure"));
      for (const [index, page] of userPages.entries()) {
        const video = page.video();
        await page.context().close();
        if (!video) continue;
        if (keep) {
          await testInfo.attach(`video-${index + 1}`, {
            path: await video.path(),
            contentType: "video/webm",
          });
        } else {
          await video.delete();
        }
      }
    },
    { auto: true },
  ],
});
export { expect };

export const ADMIN = {
  name: "Admin E2E",
  email: "admin-e2e@example.com",
  password: "password1234",
};
export const ADMIN_STATE =
  process.env.E2E_ADMIN_STATE ?? "e2e/.auth/admin.json";

/**
 * Notes on the test the Convex mutations and actions its page makes and the
 * server accepts, for the reach check (scripts/specs/reach.ts).
 */
function noteConvexCalls(page: Page, testInfo: TestInfo) {
  page.on("websocket", (socket) => {
    const pending = new Map<number, string>();
    const read = (payload: string | Buffer) => {
      try {
        return JSON.parse(payload.toString()) as {
          type?: string;
          requestId: number;
          udfPath: string;
          success?: boolean;
        };
      } catch {
        // Not Convex: Vite's own socket, for instance.
        return undefined;
      }
    };
    socket.on("framesent", ({ payload }) => {
      const message = read(payload);
      if (message?.type === "Mutation" || message?.type === "Action") {
        pending.set(message.requestId, message.udfPath);
      }
    });
    socket.on("framereceived", ({ payload }) => {
      const message = read(payload);
      if (
        message?.type !== "MutationResponse" &&
        message?.type !== "ActionResponse"
      ) {
        return;
      }
      const description = pending.get(message.requestId);
      const noted = testInfo.annotations.some(
        (a) => a.type === CALL_ANNOTATION && a.description === description,
      );
      if (message.success && description && !noted) {
        testInfo.annotations.push({ type: CALL_ANNOTATION, description });
      }
    });
  });
}

/** Waits until nothing on the page is moving or fading, endless loops aside. */
async function animationsSettled(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) =>
          animation.playState !== "running" ||
          animation.effect?.getComputedTiming().endTime === Infinity,
      ),
  );
}

/**
 * Fails the test on any WCAG 2.x A/AA violation reported by axe.
 */
export async function expectNoA11yViolations(page: Page) {
  const analyze = () =>
    new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
  // Let entry animations start before waiting for them.
  await page.waitForTimeout(300);
  await animationsSettled(page);
  let results = await analyze();
  // A message that fades in or out during the analysis has a contrast that
  // nobody reads: measure again once the page is still.
  for (let retry = 0; retry < 3 && results.violations.length > 0; retry++) {
    await animationsSettled(page);
    results = await analyze();
  }
  const violations = results.violations.map((v) => ({
    id: v.id,
    nodes: v.nodes.map((n) => `${n.target.join(" ")}: ${n.failureSummary}`),
  }));
  expect(
    violations,
    violations
      .map((v) => `${v.id}: ${v.nodes.join("; ").replace(/\s+/g, " ")}`)
      .join("\n"),
  ).toEqual([]);
}

/**
 * Navigates and waits for hydration, so typed values are not reset.
 */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.locator("html[data-hydrated=true]").waitFor({ state: "attached" });
}

export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/**
 * A fresh browser session with its own client IP. Better Auth rate limits
 * per IP, and locally every request would otherwise share one bucket.
 */
export async function newUserPage(
  browser: Browser,
  options: BrowserContextOptions = {},
) {
  const ip = `10.${rand()}.${rand()}.${rand()}`;
  const testInfo = test.info();
  const context = await browser.newContext({
    ...options,
    extraHTTPHeaders: { "x-forwarded-for": ip },
    ...(videoMode(testInfo) === "off"
      ? {}
      : { recordVideo: { dir: testInfo.outputPath("videos") } }),
  });
  const page = await context.newPage();
  noteConvexCalls(page, testInfo);
  userPages.push(page);
  return page;
}

function rand() {
  return Math.floor(Math.random() * 254) + 1;
}

export async function fillSignUp(
  page: Page,
  user: { name: string; email: string; password: string },
  submit: string,
) {
  await page.getByLabel("Nom", { exact: true }).fill(user.name);
  await page.getByLabel("E-mail", { exact: true }).first().fill(user.email);
  await page.getByLabel("Mot de passe").fill(user.password);
  await page.getByRole("button", { name: submit }).click();
}

const FAKE_RESEND_URL = `http://127.0.0.1:${process.env.FAKE_RESEND_PORT ?? "3221"}`;

/**
 * Waits for the latest email to `to` whose subject matches, as received by
 * the fake Resend server (scripts/fake-resend.mjs), and returns its link.
 */
export async function linkFromEmail(to: string, subject: RegExp) {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const response = await fetch(
          `${FAKE_RESEND_URL}/emails?to=${encodeURIComponent(to)}`,
        );
        const { data } = (await response.json()) as {
          data: Array<{ subject: string; text: string }>;
        };
        const email = data.filter((e) => subject.test(e.subject)).at(-1);
        link = email?.text.match(/https?:\/\/\S+/)?.[0];
        return link;
      },
      { message: `an email "${subject.source}" to ${to}`, timeout: 15_000 },
    )
    .toBeTruthy();
  return link as string;
}

/** Emails received so far by the fake Resend server for `to`. */
export async function emailsTo(to: string) {
  const response = await fetch(
    `${FAKE_RESEND_URL}/emails?to=${encodeURIComponent(to)}`,
  );
  const { data } = (await response.json()) as {
    data: Array<{ subject: string }>;
  };
  return data;
}

/**
 * Creates a named sign-up link from the admin's /account page and returns
 * its URL, as the "Copy" button puts it on the clipboard: the page shows its
 * buttons, not its address.
 */
export async function createSignupLink(admin: Page, name: string) {
  await admin.getByLabel("Pour qui ?").fill(name);
  await admin
    .getByRole("button", { name: "Créer un lien d’inscription" })
    .click();
  await admin.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await admin
    .getByRole("button", { name: "Copier le lien", exact: true })
    .click();
  let link = "";
  await expect(async () => {
    link = await admin.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/signup\//);
  }).toPass();
  return link;
}

/**
 * Returns the open group's invite link, as the "Copy" button puts it on the
 * clipboard: the members tab shows its buttons, not its address.
 */
export async function copyInviteLink(page: Page) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copier le lien" }).click();
  let link = "";
  await expect(async () => {
    link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toMatch(/\/invite\//);
  }).toPass();
  return link;
}

/**
 * Creates a group from the "Your groups" page and waits for its page. On
 * phones (every e2e project), the round button opens the form in a sheet.
 */
export async function createGroup(page: Page, name: string) {
  await page.getByRole("button", { name: "Créer un groupe" }).click();
  await page.getByLabel("Nom du nouveau groupe").fill(name);
  await page.getByRole("button", { name: "Créer le groupe" }).click();
}

/** Adds items to the open group's list from the round button's sheet. */
export async function addItems(page: Page, ...texts: Array<string>) {
  await page.getByRole("button", { name: "Ajouter un élément" }).click();
  const sheet = page.getByRole("dialog", { name: "Ajouter un élément" });
  for (const text of texts) {
    await sheet.getByLabel("Élément", { exact: true }).fill(text);
    await sheet.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(sheet.getByLabel("Élément", { exact: true })).toHaveValue("");
  }
  await sheet.getByRole("button", { name: "Terminé" }).click();
  await expect(sheet).toBeHidden();
}

/** Opens the list's "Organiser" mode: its stores and its item catalog. */
export async function organizeList(page: Page) {
  await page.getByRole("button", { name: "Organiser la liste" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Organiser la liste" }),
  ).toBeVisible();
}

/** Opens the group's lists, from the title of the one on screen. */
export async function openLists(page: Page) {
  await page
    .getByRole("heading", { level: 1 })
    .getByRole("button", { description: "Changer de liste" })
    .click();
  const sheet = page.getByRole("dialog", { name: "Listes" });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** Opens one of the group's lists, by name. */
export async function switchToList(page: Page, name: string) {
  const sheet = await openLists(page);
  await sheet.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(sheet).toBeHidden();
}

/** Adds a secondary list, which opens at once. */
export async function createList(page: Page, name: string) {
  const sheet = await openLists(page);
  await sheet
    .getByRole("button", { name: "Nouvelle liste secondaire" })
    .click();
  await sheet.getByLabel("Nom de la liste").fill(name);
  await sheet.getByRole("button", { name: "Créer" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

/** Picks an action in the menu of a secondary list. */
export async function listAction(
  page: Page,
  list: string,
  action: "Renommer" | "Supprimer",
) {
  const sheet = await openLists(page);
  await sheet
    .getByRole("button", { name: `Actions pour la liste « ${list} »` })
    .click();
  await page.getByRole("menuitem", { name: action }).click();
  return sheet;
}

/** Closes the "Organiser" mode: the list is back. */
export async function doneOrganizing(page: Page) {
  await page.getByRole("button", { name: "Terminé" }).click();
  await expect(
    page.getByRole("button", { name: "Organiser la liste" }),
  ).toBeVisible();
}

/** Picks an action in the menu a tap on a store's name opens. */
export async function storeAction(
  page: Page,
  store: string,
  action: "Renommer" | "Supprimer",
) {
  await page
    .getByRole("region", { name: "Magasins" })
    .getByText(store, { exact: true })
    .click();
  await page
    .getByRole("menu", { name: `Actions pour « ${store} »` })
    .getByRole("menuitem", { name: action })
    .click();
}

/** Adds stores in the open "Organiser" mode. */
export async function addStores(page: Page, ...names: Array<string>) {
  await page.getByRole("button", { name: "Nouveau magasin" }).click();
  const field = page.getByLabel("Nom du magasin", { exact: true });
  for (const name of names) {
    await field.fill(name);
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(field).toHaveValue("");
  }
  await field.press("Escape");
  await expect(field).toBeHidden();
}

/** A finger swipe across `x0` → `x1` at height `y`, as a phone sends it. */
export async function swipe(page: Page, y: number, x0: number, x1: number) {
  const cdp = await page.context().newCDPSession(page);
  const steps = 8;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: x0, y }],
  });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x0 + ((x1 - x0) * i) / steps, y }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await cdp.detach();
}
