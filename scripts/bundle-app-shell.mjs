/**
 * Copies the prerendered app shell (see vite.config.ts) next to the server
 * entry, where src/routes/app-shell.ts reads it. The prerender writes it to
 * the static folder after the server is built, too late for some hosts to
 * serve it from there. Fails the build when the shell is missing: without
 * it, the service worker cannot install and the app does not open offline.
 */
import { copyFileSync, existsSync } from "node:fs";

const outputs = [
  // Vercel (Build Output API)
  {
    shell: ".vercel/output/static/app-shell.html",
    server: ".vercel/output/functions/__server.func",
  },
  // Node server (node .output/server/index.mjs)
  { shell: ".output/public/app-shell.html", server: ".output/server" },
];

const built = outputs.filter(({ server }) => existsSync(server));
if (built.length === 0) {
  throw new Error("No server output found: run vite build first.");
}
for (const { shell, server } of built) {
  if (!existsSync(shell)) {
    throw new Error(`The app shell was not prerendered: ${shell} is missing.`);
  }
  copyFileSync(shell, `${server}/app-shell.html`);
  process.stdout.write(`Copied the app shell to ${server}.\n`);
}
