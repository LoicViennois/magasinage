const MASK = "•••";

/** The first character of `text` (a whole code point), or "". */
function initial(text: string) {
  return Array.from(text)[0] ?? "";
}

/**
 * Keeps the first letter of the address, the first letter of the domain
 * and its last label: camille@gmail.com → c•••@g•••.com.
 */
export function redactEmail(email: string) {
  const at = email.lastIndexOf("@");
  const local = at === -1 ? email : email.slice(0, at);
  const labels = at === -1 ? [] : email.slice(at + 1).split(".");
  const domain = labels.length > 0 ? `${initial(labels[0])}${MASK}` : MASK;
  const tld = labels.length > 1 ? `.${labels[labels.length - 1]}` : "";
  return `${initial(local)}${MASK}@${domain}${tld}`;
}
