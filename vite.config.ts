import { execSync } from "node:child_process";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import { devtools } from "@tanstack/devtools-vite";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { VitePWA } from "vite-plugin-pwa";

/** The deployed commit, or "dev" outside a git checkout. */
function commitSha() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) {
    return process.env.VERCEL_GIT_COMMIT_SHA;
  }
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "dev";
  }
}

/** Changes on every deploy, so installed apps refetch the offline page. */
function buildRevision() {
  const sha = commitSha();
  return sha === "dev" ? String(Date.now()) : sha;
}

/** The app shell: the root route alone, rendered at build time for no one. */
const SHELL_URL = "/app-shell.html";

/**
 * Service worker (see src/features/pwa/register.ts). TanStack Start builds
 * the browser code in the `client` environment, which nitro writes to its
 * public directory (.output/public, or .vercel/output/static on Vercel):
 * the worker is generated there, once, after the client build.
 */
function pwa(): Array<Plugin> {
  const plugins = VitePWA({
    registerType: "prompt",
    injectRegister: false,
    // Served by src/routes/manifest[.]webmanifest.ts, from src/config.ts.
    manifest: false,
    // Files of public/, which nitro serves without copying them to outDir.
    includeAssets: [
      "icon.svg",
      "favicon-32.png",
      "apple-touch-icon.png",
      "icon-192.png",
      "icon-512.png",
      "icon-maskable-512.png",
    ],
    integration: {
      configureOptions(viteConfig, options) {
        options.outDir = viteConfig.environments.client.build.outDir;
      },
    },
    workbox: {
      globPatterns: ["**/*.{js,css,woff2,png,svg}"],
      // The shell is written after this worker, by the prerender (see
      // tanstackStart below), so it is listed here.
      navigateFallback: null,
      additionalManifestEntries: [
        { url: "/offline", revision: buildRevision() },
        { url: SHELL_URL, revision: buildRevision() },
      ],
      runtimeCaching: [
        // A signed-in person's pages open from the app shell, without
        // waiting for the network (spec UI-007): the browser renders them
        // from the data saved on the device, then live. Workbox's own
        // navigateFallback looks the shell up with the headers of the
        // navigation, so a response that varies on one of them misses and
        // the page fails offline: this looks it up by address only. These
        // functions run in the worker: they cannot use this file's names.
        {
          urlPattern: ({ request, url }) =>
            request.mode === "navigate" &&
            [/^\/$/, /^\/groups\/[^/]+\/?$/, /^\/account\/?$/].some((page) =>
              page.test(url.pathname),
            ),
          handler: async ({ request }) => {
            const cached = (path: string) =>
              caches.match(new URL(path, self.location.href).href, {
                ignoreSearch: true,
                ignoreVary: true,
              });
            const shell = await cached("/app-shell.html");
            if (shell) {
              return shell;
            }
            try {
              return await fetch(request);
            } catch {
              return (await cached("/offline")) ?? Response.error();
            }
          },
        },
        // Other pages are rendered on the server: never cached, always
        // fetched, with the offline page as the fallback (spec UI-007).
        {
          urlPattern: ({ request }) => request.mode === "navigate",
          handler: "NetworkOnly",
          options: { precacheFallback: { fallbackURL: "/offline" } },
        },
      ],
      cleanupOutdatedCaches: true,
    },
  }).flat();
  return plugins.map((plugin) =>
    plugin.name === "vite-plugin-pwa:build"
      ? { ...plugin, applyToEnvironment: (env) => env.name === "client" }
      : plugin,
  );
}

const config = defineConfig({
  ...(process.env.VITE_CACHE_DIR
    ? { cacheDir: process.env.VITE_CACHE_DIR }
    : {}),
  // Shown in the account menu (src/lib/build-info.ts).
  define: { __COMMIT_SHA__: JSON.stringify(commitSha()) },
  resolve: { tsconfigPaths: true },
  ssr: {
    noExternal: ["@convex-dev/better-auth"],
  },
  plugins: [
    devtools(),
    nitro(),
    tailwindcss(),
    tanstackStart({
      // The app shell of the service worker: the X-TSS_SHELL header renders
      // the root route only, and getAuth (features/auth/session.ts) skips
      // the session. Unlike `spa`, every other request stays server-rendered.
      pages: [
        {
          path: "/",
          prerender: {
            enabled: true,
            outputPath: SHELL_URL.replace(/\.html$/, ""),
            autoSubfolderIndex: false,
            crawlLinks: false,
            headers: { "X-TSS_SHELL": "true" },
          },
          sitemap: { exclude: true },
        },
      ],
    }),
    viteReact(),
    pwa(),
  ],
});

export default config;
