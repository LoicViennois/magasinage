/// <reference types="node" />
// Writes every email the app sends to reports/emails/, as HTML and text, to
// check their layout in a browser without sending them (UI-011).
// Usage: pnpm emails:preview   (SITE_URL=<url> to load the icon from there)
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "vite";
import type {
  AuthEmailKind,
  authEmails as AuthEmails,
} from "../convex/lib/emailTemplates.ts";

// The templates import the app's dictionaries without file extensions, as
// bundlers allow: Vite loads them, Node alone cannot.
const vite = await createServer({
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false },
  resolve: { alias: { "#/": new URL("../src/", import.meta.url).pathname } },
});
const { authEmails } = (await vite.ssrLoadModule(
  "/convex/lib/emailTemplates.ts",
)) as { authEmails: typeof AuthEmails };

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

await vite.close();
