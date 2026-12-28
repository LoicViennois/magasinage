/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vanillajs" />

/** The commit this build was made from, or "dev". Set in vite.config.ts. */
declare const __COMMIT_SHA__: string;

/** Empty outside of Vercel production builds. Set in vite.config.ts. */
declare const __UMAMI_INLINE_SCRIPT__: string;

interface ImportMetaEnv {
  readonly VITE_CONVEX_URL?: string;
  readonly VITE_CONVEX_SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
