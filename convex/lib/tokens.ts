// 32 random bytes, base64url. Convex seeds its random generator per
// function run, so tokens are unpredictable to callers.
export function generateToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Cookie set by the /signup/$token page and read by the sign-up gate. */
export const SIGNUP_INVITE_COOKIE = "signup_invite";

export function readCookie(header: string | null | undefined, name: string) {
  for (const part of (header ?? "").split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) {
      return decodeURIComponent(value.join("="));
    }
  }
  return undefined;
}
