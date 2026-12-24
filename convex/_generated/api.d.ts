/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as appliedChanges from "../appliedChanges.js";
import type * as auth from "../auth.js";
import type * as crons from "../crons.js";
import type * as emojiCatalog from "../emojiCatalog.js";
import type * as expenses from "../expenses.js";
import type * as groups from "../groups.js";
import type * as http from "../http.js";
import type * as invitations from "../invitations.js";
import type * as items from "../items.js";
import type * as lib_access from "../lib/access.js";
import type * as lib_commonItems from "../lib/commonItems.js";
import type * as lib_demo from "../lib/demo.js";
import type * as lib_email from "../lib/email.js";
import type * as lib_emailTemplates from "../lib/emailTemplates.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_expenseMath from "../lib/expenseMath.js";
import type * as lib_expenseValidators from "../lib/expenseValidators.js";
import type * as lib_functions from "../lib/functions.js";
import type * as lib_itemEmoji from "../lib/itemEmoji.js";
import type * as lib_itemText from "../lib/itemText.js";
import type * as lib_lists from "../lib/lists.js";
import type * as lib_profiles from "../lib/profiles.js";
import type * as lib_rateLimit from "../lib/rateLimit.js";
import type * as lib_redact from "../lib/redact.js";
import type * as lib_tokens from "../lib/tokens.js";
import type * as lib_validation from "../lib/validation.js";
import type * as lists from "../lists.js";
import type * as seed from "../seed.js";
import type * as signupInvitations from "../signupInvitations.js";
import type * as stores from "../stores.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  appliedChanges: typeof appliedChanges;
  auth: typeof auth;
  crons: typeof crons;
  emojiCatalog: typeof emojiCatalog;
  expenses: typeof expenses;
  groups: typeof groups;
  http: typeof http;
  invitations: typeof invitations;
  items: typeof items;
  "lib/access": typeof lib_access;
  "lib/commonItems": typeof lib_commonItems;
  "lib/demo": typeof lib_demo;
  "lib/email": typeof lib_email;
  "lib/emailTemplates": typeof lib_emailTemplates;
  "lib/errors": typeof lib_errors;
  "lib/expenseMath": typeof lib_expenseMath;
  "lib/expenseValidators": typeof lib_expenseValidators;
  "lib/functions": typeof lib_functions;
  "lib/itemEmoji": typeof lib_itemEmoji;
  "lib/itemText": typeof lib_itemText;
  "lib/lists": typeof lib_lists;
  "lib/profiles": typeof lib_profiles;
  "lib/rateLimit": typeof lib_rateLimit;
  "lib/redact": typeof lib_redact;
  "lib/tokens": typeof lib_tokens;
  "lib/validation": typeof lib_validation;
  lists: typeof lists;
  seed: typeof seed;
  signupInvitations: typeof signupInvitations;
  stores: typeof stores;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("../betterAuth/_generated/component.js").ComponentApi<"betterAuth">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
