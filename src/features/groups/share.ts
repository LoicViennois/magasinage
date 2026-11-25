/**
 * Which share icon the device's own share button uses: Apple's (a box
 * with an arrow) on iPhone, iPad and Mac, Android's (three linked dots)
 * elsewhere. iPadOS asks for desktop sites and says it is a Mac.
 */
export function shareIconStyle(userAgent: string): "apple" | "android" {
  return /iPhone|iPad|iPod|Macintosh/.test(userAgent) ? "apple" : "android";
}

/** Whether the device can open its share sheet (Web Share API). */
export function canShare() {
  return typeof navigator !== "undefined" && "share" in navigator;
}
