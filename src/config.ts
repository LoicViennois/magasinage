import type { Locale } from "#/i18n/messages";

// App identity in one place. `pnpm run init:app` rewrites these values when
// you start a new project from this template.
export const appConfig = {
  name: "Magasinage",
  shortName: "Magasinage",
  // Shown in the browser tab and on the installed app's launch screen.
  longName: "Magasinage | Liste de magasinage & comptabilité entre chums",
  description: "Liste de magasinage & comptabilité entre chums",
  locale: "fr" as Locale,
  themeColor: "#171717",
};
