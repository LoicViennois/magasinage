import { appConfig } from "#/config";
import { messages } from "./messages";

/**
 * UI strings for the configured locale. The locale is fixed per app in
 * src/config.ts, which keeps server and client rendering identical.
 */
export const m = messages[appConfig.locale];

export const locale = appConfig.locale;
