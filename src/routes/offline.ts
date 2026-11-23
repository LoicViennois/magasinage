import { createFileRoute } from "@tanstack/react-router";
import { appConfig } from "#/config";
import { m } from "#/i18n";
import { themeScript } from "#/features/theme/theme";

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Self-contained page (no external styles or scripts) that the service
 * worker precaches and shows when a page is opened without network. It
 * reloads the requested page on "Try again" and when the network is back.
 */
export function offlineHtml() {
  const title = escapeHtml(m.offline.title);
  return `<!doctype html>
<html lang="${appConfig.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${appConfig.themeColor}">
<title>${title} | ${escapeHtml(appConfig.name)}</title>
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<script>${themeScript}</script>
<style>
  :root { color-scheme: light; --bg: #ffffff; --fg: #0a0a0a; --muted: #525252; }
  :root.dark { color-scheme: dark; --bg: #0a0a0a; --fg: #fafafa; --muted: #a3a3a3; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100dvh; display: grid; place-items: center;
    padding: max(1.5rem, env(safe-area-inset-top)) 1.5rem max(1.5rem, env(safe-area-inset-bottom));
    background: var(--bg); color: var(--fg);
    font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }
  main { max-width: 24rem; text-align: center; }
  img { width: 4rem; height: 4rem; }
  h1 { font-size: 1.5rem; margin: 1rem 0 0.5rem; }
  p { color: var(--muted); margin: 0 0 1.5rem; }
  button {
    font: inherit; font-weight: 600; cursor: pointer; min-height: 2.75rem;
    padding: 0.5rem 1.25rem; border: 0; border-radius: 0.5rem;
    background: ${appConfig.themeColor}; color: #ffffff;
  }
  button:focus-visible { outline: 3px solid var(--fg); outline-offset: 2px; }
</style>
</head>
<body>
<main>
  <img src="/icon.svg" alt="">
  <h1>${title}</h1>
  <p>${escapeHtml(m.offline.description)}</p>
  <button type="button" onclick="location.reload()">${escapeHtml(m.common.retry)}</button>
</main>
<script>addEventListener("online", function () { location.reload(); });</script>
</body>
</html>
`;
}

export const Route = createFileRoute("/offline")({
  server: {
    handlers: {
      GET: () =>
        new Response(offlineHtml(), {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-cache",
          },
        }),
    },
  },
});
