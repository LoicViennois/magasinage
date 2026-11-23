/**
 * Only same-origin paths are accepted as post-login redirects, which
 * prevents open redirects through the `redirect` search param. The login
 * page itself is refused too: nesting it in its own `redirect` param loops.
 */
export function sanitizeRedirect(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\") ||
    /^\/login(?:[/?#]|$)/.test(value)
  ) {
    return "/";
  }
  return value;
}
