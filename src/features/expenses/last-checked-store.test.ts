import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getLastCheckedStore,
  resolveLastCheckedStoreName,
  setLastCheckedStore,
} from "./last-checked-store";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("local-only last checked store @EXP-004", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: createMemoryStorage() },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
  });

  it("remembers the last checked store per group, updates on new store, and clears on unsectioned item", () => {
    expect(getLastCheckedStore("g1")).toBeNull();

    setLastCheckedStore("g1", { storeId: "s1", storeName: "Boulangerie" });
    expect(resolveLastCheckedStoreName("g1")).toBe("Boulangerie");
    expect(resolveLastCheckedStoreName("g2")).toBeNull();

    // Checking an item in another store replaces it immediately.
    setLastCheckedStore("g1", { storeId: "s2", storeName: "Biocoop" });
    expect(resolveLastCheckedStoreName("g1")).toBe("Biocoop");

    // Checking an unsectioned item clears it.
    setLastCheckedStore("g1", null);
    expect(resolveLastCheckedStoreName("g1")).toBeNull();
  });

  it("returns null and clears storage if the stored store was deleted, and reflects renames", () => {
    setLastCheckedStore("g1", { storeId: "s1", storeName: "Boulangerie" });

    // Renamed store returns the updated name.
    expect(
      resolveLastCheckedStoreName("g1", [
        { _id: "s1", name: "Boulangerie Paul" },
      ]),
    ).toBe("Boulangerie Paul");

    // Deleted store returns null and clears localStorage.
    expect(
      resolveLastCheckedStoreName("g1", [{ _id: "s2", name: "Biocoop" }]),
    ).toBeNull();
    expect(getLastCheckedStore("g1")).toBeNull();
  });
});
