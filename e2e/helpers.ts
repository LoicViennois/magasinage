import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";

export const ADMIN = {
  name: "Admin E2E",
  email: "admin-e2e@example.com",
  password: "password1234",
};
export const ADMIN_STATE = "e2e/.auth/admin.json";

/**
 * Fails the test on any WCAG 2.x A/AA violation reported by axe.
 */
export async function expectNoA11yViolations(page: Page) {
  // Wait for entry animations to settle before measuring contrast.
  await page.waitForTimeout(300);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    results.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => `${n.target.join(" ")}: ${n.failureSummary}`),
    })),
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
  const context = await browser.newContext({
    ...options,
    extraHTTPHeaders: { "x-forwarded-for": ip },
  });
  return context.newPage();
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

const FAKE_RESEND_URL = "http://127.0.0.1:3221";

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
