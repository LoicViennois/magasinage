import { ConvexError } from "convex/values";

// Stable error codes the client can branch on. Messages are for humans;
// codes are the contract.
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

export type AppErrorData = {
  code: AppErrorCode;
  message: string;
};

export function appError(code: AppErrorCode, message: string) {
  return new ConvexError<AppErrorData>({ code, message });
}
