import { describe, expect, inject, test } from "vitest";
import { shareIconStyle } from "./share";

/** A real user agent for each device named in the INV-006 table. */
const userAgents: Record<string, string> = {
  iPhone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  // iPadOS asks for desktop sites and says it is a Mac.
  iPad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
  Mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  Windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

const icons: Record<string, string> = { Apple: "apple", Android: "android" };

describe("shareIconStyle", () => {
  const cases = inject("specTables")["INV-006"].map((row) => ({
    device: row["Appareil"],
    icon: row["Icône"],
  }));

  test.each(cases)(
    "$device shows the $icon share icon @INV-006",
    ({ device, icon }) => {
      expect(userAgents[device], `a user agent for ${device}`).toBeDefined();
      expect(shareIconStyle(userAgents[device])).toBe(icons[icon]);
    },
  );
});
