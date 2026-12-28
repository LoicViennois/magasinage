import { expect, test, open } from "./helpers";

test("outside production, nothing is sent to the analytics server @UI-017", async ({
  page,
}) => {
  const requests: Array<string> = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname === "track.loicviennois.com") {
      requests.push(request.url());
    }
  });

  for (const path of ["/login", "/invite/unknown-token", "/reset-password"]) {
    await open(page, path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('script[src*="track."]')).toHaveCount(0);
  }
  expect(requests).toEqual([]);
});
