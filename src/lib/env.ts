// Single place where the frontend reads its environment. On the server,
// Vercel exposes variables through process.env at runtime; in the browser
// only the VITE_ values inlined at build time exist. Keep the accesses
// static so Vite can inline them.
const serverEnv = typeof process === "undefined" ? undefined : process.env;

function nonEmpty(value: unknown) {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function parseUrl(name: string, value: string | undefined) {
  if (!value) {
    throw new Error(`${name} is not set. Run \`pnpm dev\` to create it.`);
  }
  try {
    return new URL(value).origin;
  } catch {
    throw new Error(`${name} must be an absolute URL, got "${value}".`);
  }
}

const convexUrl = parseUrl(
  "VITE_CONVEX_URL",
  nonEmpty(serverEnv?.VITE_CONVEX_URL) ??
    nonEmpty(import.meta.env.VITE_CONVEX_URL),
);

// The HTTP actions origin is only needed on the server (auth proxy), so it
// is resolved lazily and defaults to the standard *.convex.site host.
function getConvexSiteUrl() {
  return parseUrl(
    "VITE_CONVEX_SITE_URL",
    nonEmpty(serverEnv?.VITE_CONVEX_SITE_URL) ??
      nonEmpty(import.meta.env.VITE_CONVEX_SITE_URL) ??
      (convexUrl.endsWith(".convex.cloud")
        ? convexUrl.replace(/\.convex\.cloud$/, ".convex.site")
        : undefined),
  );
}

export const env = {
  convexUrl,
  get convexSiteUrl() {
    return getConvexSiteUrl();
  },
};
