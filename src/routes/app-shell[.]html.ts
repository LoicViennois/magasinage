import { readFile } from "node:fs/promises";
import { createFileRoute } from "@tanstack/react-router";

/**
 * The app shell that the service worker opens signed-in pages with (spec
 * UI-007). The build prerenders it next to the static files, after the
 * server's list of static files is made (vite.config.ts): hosts that serve
 * the static folder first (Vercel) never reach this route, and a Node server
 * (`node .output/server/index.mjs`, the e2e tests) reads the file here.
 */
export const Route = createFileRoute("/app-shell.html")({
  server: {
    handlers: {
      GET: async () => {
        const main = (globalThis as { __nitro_main__?: string }).__nitro_main__;
        try {
          if (!main) {
            throw new Error("Not a built server");
          }
          const html = await readFile(
            new URL("../public/app-shell.html", main),
          );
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
