/**
 * Pickers (payer select, date) share the look of the text inputs next to
 * them: same pill shape, height, background and right inset, so the chevron
 * sits where the currency symbol of the amount field does.
 */
export const PICKER_TRIGGER_CLASS =
  "h-11! w-full rounded-full border-input bg-card pr-4 pl-2 text-base shadow-none hover:bg-card dark:bg-card dark:hover:bg-card";

/** Right inset of the suffix (currency symbol, chevron) inside a field. */
export const FIELD_SUFFIX_CLASS =
  "pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted-foreground";
