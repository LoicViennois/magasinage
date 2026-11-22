import { describe, expect, test } from "vitest";
import { scaled } from "./rateLimit";

describe("rate limits", () => {
  const config = {
    kind: "token bucket",
    rate: 20,
    period: 3_600_000,
    capacity: 5,
  } as const;

  test("stay as defined unless the e2e tests scale them", () => {
    expect(scaled(config, 1)).toBe(config);
    expect(scaled(config, Number(undefined))).toBe(config);
    expect(scaled(config, 100)).toMatchObject({ rate: 2000, capacity: 500 });
  });
});
