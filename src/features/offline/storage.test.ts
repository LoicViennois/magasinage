import { describe, expect, test } from "vitest";
import {
  clearOfflineData,
  hasSessionHint,
  lastSyncedAt,
  queryKey,
  readQuery,
  setSessionHint,
  writeQuery,
} from "./storage";

/** An in-memory localStorage. */
function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
    map,
  };
}

describe("data kept on the device to open offline", () => {
  test("a query result is saved and read back while a session is known @UI-007", () => {
    const store = memoryStorage();
    const key = queryKey("items:list", { groupId: "g1" });
    const list = { active: [{ _id: "i1", text: "Lait" }], completed: [] };

    writeQuery(key, list, 1000, store);
    expect(readQuery(key, store)).toBeUndefined();

    setSessionHint(store);
    writeQuery(key, list, 2000, store);
    expect(readQuery(key, store)).toEqual(list);
    expect(lastSyncedAt(store)).toBe(2000);
  });

  test("the key depends on the query and its arguments", () => {
    expect(queryKey("items:list", { groupId: "g1" })).not.toBe(
      queryKey("items:list", { groupId: "g2" }),
    );
    expect(queryKey("groups:get", { groupId: "g1" })).not.toBe(
      queryKey("items:list", { groupId: "g1" }),
    );
  });

  test("signing out clears the session and every saved result, and nothing else @UI-007", () => {
    const store = memoryStorage();
    setSessionHint(store);
    writeQuery(queryKey("groups:list", {}), [], 1000, store);
    store.setItem("theme", "dark");

    clearOfflineData(store);

    expect(hasSessionHint(store)).toBe(false);
    expect(readQuery(queryKey("groups:list", {}), store)).toBeUndefined();
    expect(lastSyncedAt(store)).toBeUndefined();
    expect(store.getItem("theme")).toBe("dark");
  });

  test("a corrupted entry reads as missing", () => {
    const store = memoryStorage();
    const key = queryKey("groups:list", {});
    store.setItem(key, "{not json");
    expect(readQuery(key, store)).toBeUndefined();
  });
});
