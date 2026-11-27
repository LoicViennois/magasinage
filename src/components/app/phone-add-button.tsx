import { useState } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "#/components/ui/drawer";
import { m } from "#/i18n";

/**
 * The round "add" button of phone apps, in the bottom-right corner within
 * reach of the thumb. It opens a bottom sheet titled like the button, with
 * the form `children` and a Done button.
 *
 * The button goes straight into `body`: Safari on iPhone clips a fixed
 * element to a sideways scroller around it (the group page's sliding
 * pages), which would hide it.
 */
export function PhoneAddButton({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
      {createPortal(
        <DrawerTrigger
          render={
            <Button
              aria-label={label}
              className="fixed right-4 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-30 size-14 rounded-full shadow-lg shadow-primary/30 [&_svg:not([class*='size-'])]:size-7"
            />
          }
        >
          <Plus aria-hidden="true" />
        </DrawerTrigger>,
        document.body,
      )}
      <DrawerContent className="pb-[env(safe-area-inset-bottom)]">
        <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
          <DrawerTitle className="lettering text-2xl">{label}</DrawerTitle>
          <DrawerClose render={<Button variant="ghost" size="sm" />}>
            {m.common.done}
          </DrawerClose>
        </DrawerHeader>
        <div className="px-4 pt-2 pb-5">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}
