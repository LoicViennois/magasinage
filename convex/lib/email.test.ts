import { afterEach, expect, test, vi } from "vitest";
import { getResendConfig, sendEmail } from "./email";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("email is off without a key and a sender", () => {
  expect(getResendConfig(undefined, "a@x.com", undefined)).toBeNull();
  expect(getResendConfig("key", undefined, undefined)).toBeNull();
});

test("emails go to Resend, or to the URL tests configure", async () => {
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response("{}", { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const message = { to: "bob@x.com", subject: "Hi", text: "Hello" };

  await sendEmail(getResendConfig("key", "a@x.com", undefined)!, message);
  await sendEmail(
    getResendConfig("key", "a@x.com", "http://127.0.0.1:3221/")!,
    message,
  );

  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "https://api.resend.com/emails",
    "http://127.0.0.1:3221/emails",
  ]);
});
