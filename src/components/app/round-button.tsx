import { createPortal } from "react-dom";
import type { ComponentProps } from "react";
import { cn } from "cn";
import { Button } from "#/components/ui/button";

/**
 * The round button of phone apps, in the bottom-right corner within reach
 * of the thumb.
 *
 * It goes straight into `body`: Safari on iPhone clips a fixed element to
 * a sideways scroller around it (the group page's sliding pages), which
 * would hide it. Phone layouts only render in the browser, so `document`
 * is there.
 */
export function RoundButton({
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return createPortal(
    <Button
      data-slot="round-button"
      className={cn(
        "fixed right-4 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-lg shadow-primary/30 [&_svg:not([class*='size-'])]:size-7",
        className,
      )}
      {...props}
    />,
    document.body,
  );
}
