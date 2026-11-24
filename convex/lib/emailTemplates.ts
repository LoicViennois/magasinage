// HTML and text versions of the emails the app sends (UI-011).
//
// Email clients ignore most CSS: the layout uses tables and inline styles,
// and the colors mirror the app's theme (src/styles.css, src/config.ts).
// The words come from the app's dictionaries (src/i18n), in its locale.

import { appConfig } from "../../src/config";
import { messages } from "../../src/i18n/messages";
import type { Locale, Messages } from "../../src/i18n/messages";

/** How long each emailed link works. Passed to Better Auth as well. */
export const LINK_LIFETIME_SECONDS = {
  verifyEmail: 60 * 60,
  resetPassword: 60 * 60,
  magicLink: 5 * 60,
} as const;

export type AuthEmailKind = keyof typeof LINK_LIFETIME_SECONDS;

type Site = {
  appName: string;
  /** The app's public URL; the header shows its icon when set. */
  siteUrl?: string;
};

type EmailContent = {
  subject: string;
  /** Shown by inboxes next to the subject. */
  preview: string;
  heading: string;
  intro: string;
  action: string;
  note: string;
  url: string;
  lifetimeSeconds: number;
};

type Strings = Messages["emails"];

export type RenderedEmail = { subject: string; text: string; html: string };

// Light theme, with WCAG AA contrast for each text on its background.
const color = {
  page: "#f5f5f5",
  card: "#ffffff",
  border: "#e5e5e5",
  text: "#0a0a0a",
  body: "#404040",
  muted: "#5c5c5c",
  // The app's theme color: 5.5:1 with white text.
  brand: "#047857",
};

const font =
  "'Inter Variable', Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatLifetime(strings: Strings, seconds: number) {
  const minutes = Math.round(seconds / 60);
  return minutes % 60 === 0
    ? strings.hours(minutes / 60)
    : strings.minutes(minutes);
}

function renderText(content: EmailContent, site: Site, strings: Strings) {
  return [
    content.heading,
    content.intro,
    `${content.action}\n${content.url}`,
    strings.linkLifetime(formatLifetime(strings, content.lifetimeSeconds)),
    content.note,
    `— ${site.appName}`,
  ].join("\n\n");
}

function renderHeader(site: Site) {
  const name = escapeHtml(site.appName);
  const icon = site.siteUrl
    ? `<td style="padding-right: 12px; vertical-align: middle;"><img src="${escapeHtml(
        `${site.siteUrl.replace(/\/$/, "")}/icon-192.png`,
      )}" width="40" height="40" alt="${name}" style="display: block; width: 40px; height: 40px; border: 0; border-radius: 10px;" /></td>`
    : "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0">
  <tr>
    ${icon}<td class="email-text" style="vertical-align: middle; font-family: ${font}; font-size: 18px; line-height: 24px; font-weight: 700; color: ${color.text};">${name}</td>
  </tr>
</table>`;
}

function renderHtml(
  content: EmailContent,
  site: Site,
  strings: Strings,
  locale: Locale,
) {
  const url = escapeHtml(content.url);
  const lifetime = strings.linkLifetime(
    formatLifetime(strings, content.lifetimeSeconds),
  );
  return `<!doctype html>
<html lang="${locale}" dir="ltr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<meta name="supported-color-schemes" content="light dark" />
<title>${escapeHtml(content.subject)}</title>
<style>
  @media (prefers-color-scheme: dark) {
    .email-page { background-color: #0a0a0a !important; }
    .email-card { background-color: #171717 !important; border-color: #2e2e2e !important; }
    .email-text { color: #fafafa !important; }
    .email-body { color: #d4d4d4 !important; }
    .email-muted { color: #a3a3a3 !important; }
    .email-link { color: #6ee7b7 !important; }
    .email-divider { border-color: #2e2e2e !important; }
  }
  @media (max-width: 600px) {
    .email-card-cell { padding: 24px !important; }
  }
</style>
</head>
<body class="email-page" style="margin: 0; padding: 0; width: 100%; background-color: ${color.page};">
<div style="display: none; max-height: 0; overflow: hidden; opacity: 0;">${escapeHtml(content.preview)}</div>
<table role="presentation" class="email-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: ${color.page};">
  <tr>
    <td align="center" style="padding: 32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 560px;">
        <tr>
          <td style="padding: 0 4px 20px;">
${renderHeader(site)}
          </td>
        </tr>
        <tr>
          <td class="email-card email-card-cell" style="background-color: ${color.card}; border: 1px solid ${color.border}; border-radius: 10px; padding: 32px; font-family: ${font};">
            <h1 class="email-text" style="margin: 0 0 12px; font-size: 22px; line-height: 30px; font-weight: 600; color: ${color.text};">${escapeHtml(content.heading)}</h1>
            <p class="email-body" style="margin: 0 0 24px; font-size: 15px; line-height: 24px; color: ${color.body};">${escapeHtml(content.intro)}</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td bgcolor="${color.brand}" style="border-radius: 8px; background-color: ${color.brand};">
                  <a href="${url}" target="_blank" style="display: inline-block; padding: 12px 22px; font-family: ${font}; font-size: 15px; line-height: 20px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px;">${escapeHtml(content.action)}</a>
                </td>
              </tr>
            </table>
            <p class="email-muted" style="margin: 16px 0 0; font-size: 13px; line-height: 20px; color: ${color.muted};">${escapeHtml(lifetime)}</p>
            <hr class="email-divider" style="margin: 24px 0; border: 0; border-top: 1px solid ${color.border};" />
            <p class="email-muted" style="margin: 0 0 6px; font-size: 13px; line-height: 20px; color: ${color.muted};">${escapeHtml(strings.fallback)}</p>
            <p style="margin: 0; font-size: 13px; line-height: 20px; word-break: break-all;"><a href="${url}" target="_blank" class="email-link" style="color: ${color.brand}; text-decoration: underline;">${url}</a></p>
          </td>
        </tr>
        <tr>
          <td class="email-muted" style="padding: 20px 4px 0; font-family: ${font}; font-size: 12px; line-height: 18px; color: ${color.muted};">${escapeHtml(content.note)}</td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

type EmailInput = Site & { url: string };

/** The emails Better Auth sends, written in `locale`. */
export function authEmailsFor(
  locale: Locale,
): Record<AuthEmailKind, (input: EmailInput) => RenderedEmail> {
  const strings = messages[locale].emails;
  const render = (
    kind: AuthEmailKind,
    { url, ...site }: EmailInput,
    heading: string,
  ): RenderedEmail => {
    const words = strings[kind];
    const content: EmailContent = {
      subject: words.subject,
      preview: words.preview(site.appName),
      heading,
      intro:
        typeof words.intro === "string"
          ? words.intro
          : words.intro(site.appName),
      action: words.action,
      note: words.note,
      url,
      lifetimeSeconds: LINK_LIFETIME_SECONDS[kind],
    };
    return {
      subject: content.subject,
      text: renderText(content, site, strings),
      html: renderHtml(content, site, strings, locale),
    };
  };
  return {
    verifyEmail: (input) =>
      render("verifyEmail", input, strings.verifyEmail.heading),
    resetPassword: (input) =>
      render("resetPassword", input, strings.resetPassword.heading),
    magicLink: (input) =>
      render("magicLink", input, strings.magicLink.heading(input.appName)),
  };
}

/** The emails in the app's language (src/config.ts). */
export const authEmails = authEmailsFor(appConfig.locale);
