/**
 * The changes a member can make without network (spec OFF-001), and how the
 * ids they carry are translated once the server knows what they created.
 */
import type { FunctionArgs } from "convex/server";
import { api } from "#convex/_generated/api";
import type { AppErrorCode } from "#convex/lib/errors";
import type { ExpenseEntry } from "#/features/expenses/expense-form";

/** Every mutation here takes a `changeId` and applies it once (OFF-002). */
export const CHANGES = {
  "items.add": api.items.add,
  "items.rename": api.items.rename,
  "items.setCompleted": api.items.setCompleted,
  "items.move": api.items.move,
  "items.remove": api.items.remove,
  "items.setEmoji": api.emojiCatalog.setEmoji,
  "stores.create": api.stores.create,
  "stores.rename": api.stores.rename,
  "stores.reorder": api.stores.reorder,
  "stores.setEmoji": api.stores.setEmoji,
  "expenses.add": api.expenses.add,
  "expenses.update": api.expenses.update,
  "expenses.remove": api.expenses.remove,
  "expenses.restore": api.expenses.restore,
  "expenses.settle": api.expenses.settle,
  "expenses.updateSettlement": api.expenses.updateSettlement,
} as const;

export type ChangeName = keyof typeof CHANGES;
export type ChangeArgs<TName extends ChangeName> = Omit<
  FunctionArgs<(typeof CHANGES)[TName]>,
  "changeId"
>;

/** An expense before and after a change, to show it before it is sent. */
export type ExpensePreview = {
  before: ExpenseEntry | null;
  after: ExpenseEntry | null;
};

export type Change<TName extends ChangeName = ChangeName> = {
  [K in TName]: {
    /** Also the id of what the change creates, until the server gives one. */
    id: string;
    name: K;
    args: ChangeArgs<K>;
    userId: string;
    groupId: string;
    /** What the member did, in words, should the server refuse it. */
    title: string;
    /** When the member did it. */
    at: number;
    preview?: ExpensePreview;
  };
}[TName];

export type RefusalCode = AppErrorCode | "unknown";
export type Refusal = {
  id: string;
  userId: string;
  title: string;
  code: RefusalCode;
  /** Missing from a refusal kept by an older version of the app. */
  reason?: unknown;
};

const LOCAL_PREFIX = "local-";

export function newChangeId() {
  // Not crypto.randomUUID, which only exists on https and localhost.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return (
    LOCAL_PREFIX +
    Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
  );
}

export function isLocalId(id: string) {
  return id.startsWith(LOCAL_PREFIX);
}

/**
 * The arguments to send, with the ids given by the server in place of the
 * local ones. Null when the change is about something the server refused to
 * create: there is nothing left to change.
 */
export function resolveArgs(
  args: Record<string, unknown>,
  ids: Readonly<Record<string, string>>,
): Record<string, unknown> | null {
  const resolved = { ...args };
  const lookUp = (id: string) =>
    (isLocalId(id) ? ids[id] : id) as string | undefined;
  for (const key of ["itemId", "storeId", "expenseId", "removedId"]) {
    const id = args[key];
    if (typeof id === "string") {
      const known = lookUp(id);
      if (known === undefined) {
        return null;
      }
      resolved[key] = known;
    }
  }
  if (typeof args.beforeItemId === "string") {
    resolved.beforeItemId = lookUp(args.beforeItemId) ?? null;
  }
  if (Array.isArray(args.storeIds)) {
    resolved.storeIds = (args.storeIds as Array<string>)
      .map(lookUp)
      .filter((id) => id !== undefined);
  }
  return resolved;
}

/** Changes about an item that is gone or done: nothing to report (OFF-003). */
const MOOT_WHEN_GONE: ReadonlySet<ChangeName> = new Set([
  "items.rename",
  "items.setCompleted",
  "items.move",
  "items.remove",
]);

/** Whether the member needs to know that the server refused a change. */
export function isWorthReporting(name: ChangeName, code: RefusalCode) {
  return !(
    MOOT_WHEN_GONE.has(name) &&
    (code === "NOT_FOUND" || code === "CONFLICT")
  );
}
