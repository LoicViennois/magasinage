import { en } from "./en";
import { fr } from "./fr";

export type Messages = typeof en;

export const messages = { en, fr } satisfies Record<string, Messages>;

export type Locale = keyof typeof messages;
