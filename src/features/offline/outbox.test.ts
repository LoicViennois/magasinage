import { describe, expect, test } from "vitest";
import { ConvexError } from "convex/values";
import { appError } from "#convex/lib/errors";
import { m } from "#/i18n";
import { getRefusalMessage } from "#/lib/errors";
import { isLocalId, newChangeId, resolveArgs } from "./changes";
import type { Change } from "./changes";
import { createOutbox } from "./outbox";
import { MAX_ATTEMPTS, sendChanges } from "./sync";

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
  };
}

function change(
  id: string,
  name: string,
  args: Record<string, unknown>,
  userId = "ana",
) {
  const title = `${name} ${id}`;
  return { id, name, args, userId, groupId: "g", title, at: 1 } as Change;
}
const add = (id: string, userId?: string) =>
  change(id, "items.add", { groupId: "g", text: id }, userId);

/** What the server answers when it refuses a change. */
const refusal = (code: string) => new ConvexError({ code, message: code });

const waiting = (outbox: ReturnType<typeof createOutbox>) =>
  outbox.getSnapshot().changes.map((c) => c.id);

describe("the changes kept on the device", () => {
  test("survive closing the app, in the order they were made @OFF-002", () => {
    const store = memoryStorage();
    const outbox = createOutbox(store);
    const ids = Array.from({ length: 12 }, (_, i) => `local-${i}`);
    ids.forEach((id) => outbox.add(add(id)));

    expect(waiting(createOutbox(store))).toEqual(ids);
  });

  test("made in two tabs are all kept @OFF-002", () => {
    const store = memoryStorage();
    const first = createOutbox(store);
    const second = createOutbox(store);
    first.add(add("local-a"));
    second.onStorage("magasinage:outbox:v1:change:x");
    second.add(add("local-b"));
    first.onStorage("magasinage:outbox:v1:change:x");

    expect(waiting(first)).toEqual(["local-a", "local-b"]);
    expect(waiting(second)).toEqual(["local-a", "local-b"]);
  });

  test("still work for the open page when the device cannot store them @OFF-001", () => {
    const blocked = () => {
      throw new Error("denied");
    };
    const outbox = createOutbox({
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
      key: blocked,
      length: 0,
    });
    outbox.add(add("local-a"));
    expect(waiting(outbox)).toEqual(["local-a"]);
  });

  test("can be taken back until they are being sent @OFF-001", () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(add("local-a"));
    outbox.add(add("local-b"));
    outbox.setSending("local-a");

    expect(outbox.cancel("local-a")).toBe(false);
    expect(outbox.cancel("local-b")).toBe(true);
    expect(waiting(outbox)).toEqual(["local-a"]);
  });

  test("are erased from the device on sign-out @OFF-006", () => {
    const store = memoryStorage();
    const outbox = createOutbox(store);
    outbox.add(add("local-a"));
    outbox.refuse("local-b", {
      id: "local-b",
      userId: "ana",
      title: "b",
      code: "NOT_FOUND",
    });
    outbox.clear();
    expect(store.length).toBe(0);
    expect(createOutbox(store).getSnapshot().refused).toEqual([]);
  });

  test("a refusal is shown until closed, even after a restart @OFF-005", () => {
    const store = memoryStorage();
    const outbox = createOutbox(store);
    const refused = {
      id: "local-a",
      userId: "ana",
      title: "Ajouter",
      code: "CONFLICT" as const,
    };
    outbox.add(add("local-a"));
    outbox.refuse("local-a", refused);

    const reopened = createOutbox(store);
    expect(reopened.getSnapshot()).toMatchObject({
      changes: [],
      refused: [refused],
    });
    reopened.dismissRefused("ana");
    expect(createOutbox(store).getSnapshot().refused).toEqual([]);
  });
});

describe("the ids of what was created on the device", () => {
  test("are recognized and never repeated", () => {
    const id = newChangeId();
    expect(isLocalId(id)).toBe(true);
    expect(newChangeId()).not.toBe(id);
    expect(isLocalId("jd7abc")).toBe(false);
  });

  test("are replaced by the server's before sending @OFF-001", () => {
    const ids = { "local-i": "i1", "local-s": "s1" };
    expect(
      resolveArgs(
        { itemId: "local-i", beforeItemId: "local-gone", storeId: "local-s" },
        ids,
      ),
    ).toEqual({ itemId: "i1", beforeItemId: null, storeId: "s1" });
    expect(
      resolveArgs({ storeIds: ["s2", "local-gone", "local-s"] }, ids),
    ).toEqual({ storeIds: ["s2", "s1"] });
    expect(resolveArgs({ itemId: "local-gone" }, ids)).toBeNull();
    expect(resolveArgs({ itemId: "i2", storeId: null }, ids)).toEqual({
      itemId: "i2",
      storeId: null,
    });
  });
});

describe("sending the waiting changes", () => {
  const noWait = () => Promise.resolve();

  test("follows their order, with the ids the server gave @OFF-002", async () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(add("local-a"));
    outbox.add(change("local-b", "items.rename", { itemId: "local-a" }));
    const sent: Array<unknown> = [];

    const outcome = await sendChanges({
      outbox,
      userId: "ana",
      wait: noWait,
      send: (c, args) => {
        sent.push([c.name, args.itemId, args.changeId]);
        return Promise.resolve(c.name === "items.add" ? "i1" : null);
      },
    });

    expect(outcome).toBe("done");
    expect(sent).toEqual([
      ["items.add", undefined, "local-a"],
      ["items.rename", "i1", "local-b"],
    ]);
    expect(waiting(outbox)).toEqual([]);
  });

  test("starts again with the same id when the app closed before the answer @OFF-002", async () => {
    const store = memoryStorage();
    const outbox = createOutbox(store);
    outbox.add(add("local-a"));
    let stopped = false;
    void sendChanges({
      outbox,
      userId: "ana",
      isStopped: () => stopped,
      send: () => new Promise(() => undefined),
    });
    stopped = true;

    const sent: Array<unknown> = [];
    await sendChanges({
      outbox: createOutbox(store),
      userId: "ana",
      send: (_, args) => {
        sent.push(args.changeId);
        return Promise.resolve("i1");
      },
    });
    expect(sent).toEqual(["local-a"]);
  });

  test("reports a refusal and goes on, without what depended on it @OFF-005", async () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(add("local-a"));
    outbox.add(change("local-b", "items.rename", { itemId: "local-a" }));
    outbox.add(add("local-c"));
    const sent: Array<string> = [];

    await sendChanges({
      outbox,
      userId: "ana",
      wait: noWait,
      send: (c) => {
        sent.push(c.id);
        return c.id === "local-a"
          ? Promise.reject(refusal("CONFLICT"))
          : Promise.resolve("i1");
      },
    });

    expect(sent).toEqual(["local-a", "local-c"]);
    expect(outbox.getSnapshot()).toMatchObject({
      changes: [],
      refused: [
        { id: "local-a", title: "items.add local-a", code: "CONFLICT" },
      ],
    });
  });

  test("a refusal keeps its precise reason, to show it @OFF-005 @UI-016", async () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(add("local-a"));
    await sendChanges({
      outbox,
      userId: "ana",
      wait: noWait,
      send: () => Promise.reject(appError("LIST_FULL", "For the logs.")),
    });
    const [refused] = outbox.getSnapshot().refused;
    expect(getRefusalMessage(refused)).toBe(m.refusals.LIST_FULL);
  });

  test("a refusal kept by an older version shows what its code says", () => {
    expect(getRefusalMessage({ code: "CONFLICT" })).toBe(m.errors.CONFLICT);
  });

  test("says nothing about an item that is gone, but does about an expense @OFF-003 @OFF-004", async () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(change("local-a", "items.setCompleted", { itemId: "i1" }));
    outbox.add(change("local-b", "expenses.update", { expenseId: "e1" }));
    await sendChanges({
      outbox,
      userId: "ana",
      wait: noWait,
      send: (c) =>
        Promise.reject(
          refusal(
            c.name === "items.setCompleted" ? "NOT_FOUND" : "CHANGED_MEANWHILE",
          ),
        ),
    });
    expect(outbox.getSnapshot().changes).toEqual([]);
    expect(outbox.getSnapshot().refused.map((r) => r.code)).toEqual([
      "CHANGED_MEANWHILE",
    ]);
  });

  test("waits and tries again when it sends too fast @OFF-002", async () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(add("local-a"));
    let attempts = 0;
    await sendChanges({
      outbox,
      userId: "ana",
      wait: noWait,
      send: () =>
        ++attempts <= MAX_ATTEMPTS * 2
          ? Promise.reject(refusal("RATE_LIMITED"))
          : Promise.resolve("i1"),
    });
    expect(outbox.getSnapshot()).toMatchObject({ changes: [], refused: [] });
  });

  test("gives up on a change the server keeps failing on, and says so @OFF-005", async () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(add("local-a"));
    let attempts = 0;
    await sendChanges({
      outbox,
      userId: "ana",
      wait: noWait,
      send: () => {
        attempts++;
        return Promise.reject(new Error("Server Error"));
      },
    });
    expect(attempts).toBe(MAX_ATTEMPTS);
    expect(outbox.getSnapshot().refused[0].code).toBe("unknown");
  });

  test("keeps everything when the session has expired @OFF-006", async () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(add("local-a"));
    const outcome = await sendChanges({
      outbox,
      userId: "ana",
      send: () => Promise.reject(refusal("UNAUTHENTICATED")),
    });
    expect(outcome).toBe("signedOut");
    expect(waiting(outbox)).toEqual(["local-a"]);
  });

  test("leaves another person's changes alone @OFF-006", async () => {
    const outbox = createOutbox(memoryStorage());
    outbox.add(add("local-a", "gus"));
    outbox.add(add("local-b", "ana"));
    const sent: Array<string> = [];
    await sendChanges({
      outbox,
      userId: "ana",
      send: (c) => {
        sent.push(c.id);
        return Promise.resolve("i1");
      },
    });
    expect(sent).toEqual(["local-b"]);
    expect(waiting(outbox)).toEqual(["local-a"]);
  });
});
