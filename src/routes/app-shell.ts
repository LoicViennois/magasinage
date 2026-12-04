import { readFile } from "node:fs/promises";
import { createFileRoute } from "@tanstack/react-router";

/**
 * The app shell that the service worker opens signed-in pages with (spec
 * UI-007). The build prerenders it after the server is bundled, and
 * scripts/bundle-app-shell.mjs copies it next to the server entry, so it is
 * served from there on every host: Vercel does not serve a static file
 * written that late, and a Node server does not list it among its static
 * files either.
 */
export const Route = createFileRoute("/app-shell")({
  server: {
    handlers: {
      GET: async () => {
        const main = (globalThis as { __nitro_main__?: string }).__nitro_main__;
        try {
          if (!main) {
            throw new Error("Not a built server");
          }
          const html = await readFile(new URL("./app-shell.html", main));
          return new Response(html, {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-cache",
            },
          });
        } catch {
          return new Response("Not found", { status: 404 });
        }
      },
    },
  },
});
