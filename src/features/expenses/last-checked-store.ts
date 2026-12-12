const STORAGE_PREFIX = "magasinage:last-checked-store:";

export type LastCheckedStore = {
  storeId: string;
  storeName: string;
};

function storageKey(groupId: string): string {
  return `${STORAGE_PREFIX}${groupId}`;
}

/**
 * Reads the last store checked off on this device for the given group.
 * Local-only: each member's checkout stays independent across devices.
 */
export function getLastCheckedStore(groupId: string): LastCheckedStore | null {
  try {
    const raw = window.localStorage.getItem(storageKey(groupId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "storeId" in parsed &&
      "storeName" in parsed &&
      typeof parsed.storeId === "string" &&
      typeof parsed.storeName === "string" &&
      parsed.storeName.trim().length > 0
    ) {
      return { storeId: parsed.storeId, storeName: parsed.storeName };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Remembers (or clears when `null`) the last store checked off on this device
 * for the given group.
 */
export function setLastCheckedStore(
  groupId: string,
  store: LastCheckedStore | null,
): void {
  try {
    if (!store) {
      window.localStorage.removeItem(storageKey(groupId));
      return;
    }
    window.localStorage.setItem(storageKey(groupId), JSON.stringify(store));
  } catch {
    // Ignore storage quota / private-mode restrictions.
  }
}

/**
 * Resolves the store name to pre-fill in the add-expense form, verifying
 * against the live store list when loaded (so deleted stores are ignored and
 * renamed stores reflect their latest name).
 */
export function resolveLastCheckedStoreName(
  groupId: string,
  stores?: ReadonlyArray<{ _id: string; name: string }>,
): string | null {
  const stored = getLastCheckedStore(groupId);
  if (!stored) return null;
  if (!stores) return stored.storeName;
  const match = stores.find((store) => store._id === stored.storeId);
  if (!match) {
    setLastCheckedStore(groupId, null);
    return null;
  }
  return match.name;
}
