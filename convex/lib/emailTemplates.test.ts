import { describe, expect, inject, test } from "vitest";
import { LINK_LIFETIME_SECONDS, authEmails } from "./emailTemplates";
import type { AuthEmailKind } from "./emailTemplates";

const site = { appName: "Magasinage", siteUrl: "https://app.example.com" };
const url = "https://app.example.com/api/auth/verify?token=a&b=<c>";

// The table of specs/06-interface.md names each email in French.
const kinds: Record<string, AuthEmailKind> = {
  "confirmation d'adresse": "verifyEmail",
  "nouveau mot de passe": "resetPassword",
  "🔗 _lien de connexion_": "magicLink",
};

function minutes(lifetime: string) {
  const [count, unit] = lifetime.split(" ");
  return Number(count) * (unit.startsWith("heure") ? 60 : 1);
}

const cases = inject("specTables")["UI-011"].map((row) => ({
  email: row["E-mail"],
  kind: kinds[row["E-mail"]],
  subject: row["Objet"],
  lifetime: row["Validité du lien"],
}));

describe.for(cases)("the $email email", ({ kind, subject, lifetime }) => {
  const email = authEmails[kind]({ url, ...site });

  test("is in French, like the app @UI-011", () => {
    expect(email.subject).toBe(subject);
    expect(email.html).toContain('<html lang="fr"');
    expect(email.html).toContain(`<title>${subject}</title>`);
  });

  test("has a text and an HTML version with the link @UI-011", () => {
    // The first link of the text version is the one to open.
    expect(email.text.match(/https?:\/\/\S+/)?.[0]).toBe(url);
    const escaped = url.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    const href = escaped.replaceAll(">", "&gt;");
    // Once as the button, once written out to copy.
    expect(email.html.split(`href="${href}"`)).toHaveLength(3);
    expect(email.html).not.toContain("<c>");
  });

  test("shows the app's icon, name and green button @UI-011", () => {
    expect(email.html).toContain('src="https://app.example.com/icon-192.png"');
    expect(email.html).toContain(`alt="${site.appName}"`);
    expect(email.html).toMatch(/background-color:\s*#047857/);
    expect(email.html).toContain("max-width: 560px");
  });

  test("says how long the link works @UI-011", () => {
    expect(LINK_LIFETIME_SECONDS[kind]).toBe(minutes(lifetime) * 60);
    const sentence = `Ce lien est valable ${lifetime}.`;
    expect(email.text).toContain(sentence);
    expect(email.html).toContain(sentence);
  });
});

test("without a site URL, the header shows the name only @UI-011", () => {
  const email = authEmails.magicLink({ url, appName: "Magasinage" });
  expect(email.html).not.toContain("<img");
  expect(email.html).toContain("Magasinage");
});
