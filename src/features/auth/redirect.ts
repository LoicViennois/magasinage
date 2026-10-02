/**
 * Only same-origin paths are accepted as post-login redirects, which
 * prevents open redirects through the `redirect` search param.
 */
export function sanitizeRedirect(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return "/";
  }
  return value;
}
