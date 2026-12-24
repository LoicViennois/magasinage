/**
 * `onFocus` of a field usually retyped (an amount, a name): selects the whole value, so typing replaces
 * it. Again on the next frame, since the tap that gave the focus then places
 * the caret.
 */
export function selectOnFocus(event: React.FocusEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  input.select();
  requestAnimationFrame(() => {
    if (document.activeElement === input) {
      input.select();
    }
  });
}
