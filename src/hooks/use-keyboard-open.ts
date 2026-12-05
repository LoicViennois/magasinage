import { useSyncExternalStore } from "react";

/** A drop in height this big, with a field focused, is the on-screen keyboard. */
const KEYBOARD_MIN_PX = 120;

/** Whether a text field has the focus, so the keyboard may be up. */
function typing() {
  const el = document.activeElement;
  return (
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement &&
      !["button", "checkbox", "radio", "submit", "reset", "file"].includes(
        el.type,
      )) ||
    (el instanceof HTMLElement && el.isContentEditable)
  );
}

// The tallest the window has been at its current width: the keyboard is
// what takes a chunk of it away (the viewport resizes its content, see the
// root route). A new width is a rotation, which starts over.
let tallest = { width: 0, height: 0 };

function snapshot() {
  const { innerWidth: width, innerHeight: height } = window;
  tallest =
    tallest.width === width
      ? { width, height: Math.max(tallest.height, height) }
      : { width, height };
  return typing() && tallest.height - height >= KEYBOARD_MIN_PX;
}

function subscribe(onChange: () => void) {
  window.addEventListener("resize", onChange);
  document.addEventListener("focusin", onChange);
  document.addEventListener("focusout", onChange);
  return () => {
    window.removeEventListener("resize", onChange);
    document.removeEventListener("focusin", onChange);
    document.removeEventListener("focusout", onChange);
  };
}

/**
 * Whether the on-screen keyboard is up, for what sits at the bottom of the
 * screen and would otherwise ride above it (a navigation bar). False while
 * rendering on the server.
 */
export function useKeyboardOpen() {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
