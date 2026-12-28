/// <reference types="vite/client" />
import { describe, expect, test } from "vitest";
import {
  AUTO_RELOAD_KEY,
  markAutoReload,
  sanitizeUrl,
  umamiInlineScript,
  umamiTracker,
} from "./umami";

const ORIGIN = "https://magasinage.loicviennois.com";
const ID = "j57d8x2kq9v4m1n3p6r8t0w2y4z6b8c0";
const TOKEN = "Zm9vYmFyLXNlY3JldC10b2tlbg_-42";

const CASES: Array<[string, string]> = [
  ["/", "/"],
  ["/login", "/login"],
  ["/setup", "/setup"],
  ["/forgot-password", "/forgot-password"],
  ["/account", "/account"],
  [`/groups/${ID}`, "/groups/:id"],
  [`/groups/${ID}/`, "/groups/:id"],
  [`/groups/${ID}?tab=expenses&organize=true`, "/groups/:id"],
  [`/groups/${ID}/reimbursements`, "/groups/:id/reimbursements"],
  [`/groups/${ID}/catalog#top`, "/groups/:id/catalog"],
  [`/invite/${TOKEN}`, "/invite/:token"],
  [`/invite/${TOKEN}?utm=x#y`, "/invite/:token"],
  [`/signup/${TOKEN}`, "/signup/:token"],
  [`/reset-password?token=${TOKEN}`, "/reset-password"],
  [`/reset-password#token=${TOKEN}`, "/reset-password"],
  [`/login?redirect=%2Finvite%2F${TOKEN}`, "/login"],
  // Fails closed: what the router would still match, or a mistyped link.
  [`/Invite/${TOKEN}`, "/Invite/:token"],
  [`//invite//${TOKEN}`, "/invite/:token"],
  [`/invit/${TOKEN}`, "/:redacted/:redacted"],
  [`/%69nvite/${TOKEN}`, "/:redacted/:redacted"],
  [`/invite%2F${TOKEN}`, "/:redacted"],
  [`/${TOKEN}`, "/:redacted"],
  [
    `/api/auth/reset-password/${TOKEN}`,
    "/:redacted/:redacted/reset-password/:redacted",
  ],
  ["/groups/login", "/groups/:id"],
];

describe("sanitizeUrl @UI-017", () => {
  test.each(CASES)("%s", (path, expected) => {
    expect(sanitizeUrl(ORIGIN + path, ORIGIN)).toBe(ORIGIN + expected);
    // Umami strips the origin from same-origin referrers.
    expect(sanitizeUrl(path, ORIGIN)).toBe(expected);
  });

  test("leaves empty and external referrers alone", () => {
    for (const referrer of [
      "",
      "https://www.loicviennois.com/",
      "https://example.com/invite/abc?q=1",
      "android-app://com.google.android.gm/",
    ]) {
      expect(sanitizeUrl(referrer, ORIGIN)).toBe(referrer);
    }
  });

  test("drops what it cannot parse", () => {
    expect(sanitizeUrl("http://[", ORIGIN)).toBe("");
  });

  test("knows every page of the app", () => {
    const files = Object.keys(import.meta.glob("../../routes/**/*.tsx"));
    const paths = files
      .filter((file) => !file.endsWith("__root.tsx"))
      .map((file) =>
        file
          .replace("../../routes", "")
          .replace(/\.tsx$/, "")
          .replace("/_authed", "")
          .replace("_.", "/")
          .replace(/\$\w+/g, TOKEN)
          .replace(/\/index$/, "/"),
      )
      .filter((path) => path !== "");
    expect(paths.length).toBeGreaterThan(8);
    for (const path of paths) {
      const sanitized = sanitizeUrl(path, ORIGIN);
      expect(sanitized).not.toContain(":redacted");
      expect(sanitized).not.toContain(TOKEN);
    }
  });
});

type Payload = Record<string, unknown>;
type BeforeSend = (type: string, payload: Payload) => Payload | false;

/** Runs the inline script of the page, as the browser would. */
function run(storage: Map<string, string> | "blocked" = new Map()) {
  const dataset: Record<string, string> = {};
  const window = {} as { umamiBeforeSend: BeforeSend };
  const sessionStorage = {
    getItem: (key: string) => {
      if (storage === "blocked") throw new Error("SecurityError");
      return storage.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (storage === "blocked") throw new Error("SecurityError");
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      if (storage !== "blocked") storage.delete(key);
    },
  };
  new Function(
    "window",
    "document",
    "location",
    "sessionStorage",
    umamiInlineScript(),
  )(
    window,
    { documentElement: { dataset } },
    { origin: ORIGIN },
    sessionStorage,
  );
  return { beforeSend: window.umamiBeforeSend, dataset, sessionStorage };
}

const pageview = () => ({
  url: `${ORIGIN}/invite/${TOKEN}?a=1`,
  referrer: `/groups/${ID}?tab=expenses`,
  title: "Invitation",
});

describe("inline script @UI-017", () => {
  test.each(["event", "performance", "identify"])(
    "sanitizes url and referrer of %s payloads",
    (type) => {
      expect(run().beforeSend(type, pageview())).toEqual({
        url: `${ORIGIN}/invite/:token`,
        referrer: "/groups/:id",
        title: "Invitation",
      });
    },
  );

  test("applies the same rules as sanitizeUrl", () => {
    const { beforeSend } = run();
    for (const [path] of CASES) {
      expect(beforeSend("event", { url: ORIGIN + path })).toEqual({
        url: sanitizeUrl(ORIGIN + path, ORIGIN),
      });
    }
  });

  test("drops the first pageview after an automatic reload only", () => {
    const storage = new Map<string, string>();
    markAutoReload(run(storage).sessionStorage);
    expect(storage.has(AUTO_RELOAD_KEY)).toBe(true);

    const { beforeSend, dataset } = run(storage);
    expect(storage.has(AUTO_RELOAD_KEY)).toBe(false);
    expect(dataset.autoReload).toBe("");
    // Neither performance nor named events use up the skip.
    expect(beforeSend("performance", pageview())).not.toBe(false);
    expect(beforeSend("event", { ...pageview(), name: "click" })).not.toBe(
      false,
    );
    expect(beforeSend("event", pageview())).toBe(false);
    expect(dataset.autoReload).toBeUndefined();
    expect(beforeSend("event", pageview())).not.toBe(false);
  });

  test("counts the pageview of an ordinary load", () => {
    expect(run().beforeSend("event", pageview())).not.toBe(false);
  });

  test("still sanitizes when storage is blocked", () => {
    const { beforeSend, sessionStorage } = run("blocked");
    expect(() => markAutoReload(sessionStorage)).not.toThrow();
    expect(beforeSend("event", pageview())).toMatchObject({
      url: `${ORIGIN}/invite/:token`,
    });
  });
});

describe("tracker tag @UI-017", () => {
  test("loads the tracker with the filter and the privacy options", () => {
    expect(umamiTracker).toEqual({
      src: "https://track.loicviennois.com/script.js",
      defer: true,
      "data-website-id": "dd80e65d-fa99-4d6a-98bd-8bc28d023a10",
      "data-domains": "magasinage.loicviennois.com",
      "data-performance": "true",
      "data-do-not-track": "true",
      "data-exclude-search": "true",
      "data-before-send": "umamiBeforeSend",
    });
  });
});
