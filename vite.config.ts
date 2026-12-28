import { execSync } from "node:child_process";
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import { devtools } from "@tanstack/devtools-vite";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { VitePWA } from "vite-plugin-pwa";
import { umamiInlineScript } from "./src/features/analytics/umami.ts";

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

/**
 * Analytics (src/features/analytics) only exist in Vercel production builds.
 * Resolved here, once, so that the server and the browser render the same
 * <head>: `process.env` does not exist in the browser.
 */
function umami(): Plugin {
  return {
    name: "umami",
    config: (_config, { command }) => ({
      define: {
        __UMAMI_INLINE_SCRIPT__: JSON.stringify(
          command === "build" && process.env.VERCEL_ENV === "production"
            ? umamiInlineScript()
            : "",
        ),
      },
    }),
  };
}

/** Changes on every deploy, so installed apps refetch the offline page. */
function buildRevision() {
  const sha = commitSha();
  return sha === "dev" ? String(Date.now()) : sha;
}

/** The app shell: the root route alone, rendered at build time for no one. */
const SHELL_URL = "/app-shell";

/**
 * Service worker (see src/features/pwa/register.ts). TanStack Start builds
 * the browser code in the `client` environment, which nitro writes to its
 * public directory (.output/public, or .vercel/output/static on Vercel):
 * the worker is generated there, once, after the client build.
 */
function pwa(): Array<Plugin> {
  const plugins = VitePWA({
    strategies: "injectManifest",
    srcDir: "src",
    filename: "sw.ts",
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
    injectManifest: {
      rollupFormat: "iife",
      globPatterns: ["**/*.{js,css,woff2,png,svg}"],
      // The shell is written after this worker, by the prerender (see
      // tanstackStart below), so it is listed here.
      additionalManifestEntries: [
        { url: "/offline", revision: buildRevision() },
        { url: SHELL_URL, revision: buildRevision() },
      ],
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
    umami(),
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
            outputPath: SHELL_URL,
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
