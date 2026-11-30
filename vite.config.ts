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
      // Pages are rendered on the server for the signed-in person: never
      // cached, always fetched, with the offline page as the fallback.
      navigateFallback: null,
      additionalManifestEntries: [
        { url: "/offline", revision: buildRevision() },
      ],
      runtimeCaching: [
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
    tanstackStart(),
    viteReact(),
    pwa(),
  ],
});

export default config;
