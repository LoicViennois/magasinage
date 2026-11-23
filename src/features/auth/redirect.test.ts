import { expect, test } from "vitest";
import { sanitizeRedirect } from "./redirect";

test("only same-origin paths are accepted as redirects", () => {
  expect(sanitizeRedirect("/groups/abc?x=1")).toBe("/groups/abc?x=1");
  expect(sanitizeRedirect("https://evil.example")).toBe("/");
  expect(sanitizeRedirect("//evil.example")).toBe("/");
  expect(sanitizeRedirect("/\\evil.example")).toBe("/");
  expect(sanitizeRedirect(undefined)).toBe("/");
});

test("the login page is never a post-login redirect @ACC-007", () => {
  expect(sanitizeRedirect("/login")).toBe("/");
  expect(sanitizeRedirect("/login?redirect=%2Fgroups")).toBe("/");
  expect(sanitizeRedirect("/login/")).toBe("/");
  expect(sanitizeRedirect("/loginx")).toBe("/loginx");
});
