import { ConvexError } from "convex/values";

// Stable error codes the client can branch on. Messages are for logs;
// codes and reasons are the contract.
export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "ACCOUNT_REQUIRED"
  | "NOT_FOUND"
  | "INVALID_ARGUMENT"
  | "CONFLICT"
  | "CHANGED_MEANWHILE"
  | "ALREADY_SETTLED"
  | "RATE_LIMITED";

/**
 * Every reason the backend refuses an action for, with its code. Adding one
 * requires its message in every language: see `refusals` in src/i18n/en.ts.
 */
export const refusals = {
  // Who may act
  SIGNED_OUT: "UNAUTHENTICATED",
  ACCOUNT_REQUIRED: "ACCOUNT_REQUIRED",
  ADMIN_ONLY: "FORBIDDEN",
  OWNER_ONLY: "FORBIDDEN",
  RATE_LIMITED: "RATE_LIMITED",

  // Changes made without network
  CHANGE_ID_INVALID: "INVALID_ARGUMENT",
  CHANGED_MEANWHILE: "CHANGED_MEANWHILE",
  ALREADY_SETTLED: "ALREADY_SETTLED",

  // Accounts and sign-up links
  ACCOUNT_NOT_FOUND: "NOT_FOUND",
  OWN_ACCOUNT: "INVALID_ARGUMENT",
  SIGNUP_LINK_NOT_FOUND: "NOT_FOUND",

  // Groups, members and invite links
  GROUP_NOT_FOUND: "NOT_FOUND",
  TOO_MANY_GROUPS: "CONFLICT",
  GROUP_FULL: "CONFLICT",
  LAST_OWNER: "CONFLICT",
  MEMBER_NOT_FOUND: "NOT_FOUND",
  OWN_MEMBERSHIP: "INVALID_ARGUMENT",
  OWN_ROLE: "INVALID_ARGUMENT",
  GUEST_AS_OWNER: "ACCOUNT_REQUIRED",
  INVITE_LINK_NOT_FOUND: "NOT_FOUND",
  INVITE_LINK_INVALID: "NOT_FOUND",

  // Lists, items, stores and emojis
  LIST_NOT_FOUND: "NOT_FOUND",
  TOO_MANY_LISTS: "CONFLICT",
  LIST_NAME_TAKEN: "CONFLICT",
  ITEM_NOT_FOUND: "NOT_FOUND",
  LIST_FULL: "CONFLICT",
  DONE_ITEM_MOVED: "CONFLICT",
  STORE_NOT_FOUND: "NOT_FOUND",
  REMOVED_STORE_NOT_FOUND: "NOT_FOUND",
  TOO_MANY_STORES: "CONFLICT",
  STORE_NAME_TAKEN: "CONFLICT",
  NOT_AN_EMOJI: "INVALID_ARGUMENT",
  TOO_MANY_EMOJIS: "CONFLICT",
  DEFAULT_ITEM: "CONFLICT",

  // Expenses and reimbursements
  EXPENSE_NOT_FOUND: "NOT_FOUND",
  REMOVED_EXPENSE_NOT_FOUND: "NOT_FOUND",
  NOT_AN_EXPENSE: "CONFLICT",
  AMOUNT_INVALID: "INVALID_ARGUMENT",
  DATE_INVALID: "INVALID_ARGUMENT",
  PAYER_NOT_MEMBER: "INVALID_ARGUMENT",
  NO_MEMBERS: "CONFLICT",
  NO_PARTICIPANT: "INVALID_ARGUMENT",
  PARTICIPANT_NOT_MEMBER: "INVALID_ARGUMENT",
  DUPLICATE_PARTICIPANT: "INVALID_ARGUMENT",
  SHARES_MISSING: "INVALID_ARGUMENT",
  SHARE_AMOUNT_INVALID: "INVALID_ARGUMENT",
  SHARE_AMOUNTS_SUM: "INVALID_ARGUMENT",
  SHARE_PERCENTAGE_INVALID: "INVALID_ARGUMENT",
  SHARE_PERCENTAGES_SUM: "INVALID_ARGUMENT",
  REIMBURSEMENT_NOT_FOUND: "NOT_FOUND",
  NOT_A_REIMBURSEMENT: "CONFLICT",
  REIMBURSEMENT_TO_SELF: "INVALID_ARGUMENT",
  REIMBURSEMENT_NOT_MEMBER: "INVALID_ARGUMENT",

  // Any text field
  TEXT_REQUIRED: "INVALID_ARGUMENT",
  TEXT_TOO_LONG: "INVALID_ARGUMENT",
} as const satisfies Record<string, AppErrorCode>;

export type AppErrorReason = keyof typeof refusals;

export type AppErrorData = {
  code: AppErrorCode;
  reason: AppErrorReason;
  message: string;
};

export function appError(reason: AppErrorReason, message: string) {
  return new ConvexError<AppErrorData>({
    code: refusals[reason],
    reason,
    message,
  });
}
