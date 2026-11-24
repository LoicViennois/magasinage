/// <reference types="node" />
// Writes every email the app sends to reports/emails/, as HTML and text, to
// check their layout in a browser without sending them (UI-011).
// Usage: pnpm emails:preview   (SITE_URL=<url> to load the icon from there)
import { mkdirSync, writeFileSync } from "node:fs";
import { authEmails } from "../convex/lib/emailTemplates.ts";
import type { AuthEmailKind } from "../convex/lib/emailTemplates.ts";

const siteUrl = process.env.SITE_URL ?? "http://localhost:3000";
const outDir = "reports/emails";
mkdirSync(outDir, { recursive: true });

for (const kind of Object.keys(authEmails) as Array<AuthEmailKind>) {
  const email = authEmails[kind]({
    appName: "Magasinage",
    siteUrl,
    url: `${siteUrl}/api/auth/example?token=preview-${kind}`,
  });
  writeFileSync(`${outDir}/${kind}.html`, email.html);
  writeFileSync(`${outDir}/${kind}.txt`, `${email.subject}\n\n${email.text}\n`);
  console.log(`${outDir}/${kind}.html  ${email.subject}`);
}
