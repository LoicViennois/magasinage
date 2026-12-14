import { useState } from "react";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { RoundButton } from "#/components/app/round-button";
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
 * The round "add" button of phone apps (see `RoundButton`). It opens a
 * bottom sheet titled like the button, with the form `children`.
 */
export function PhoneAddButton({
  label,
  disabled = false,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <AddSheet
      label={label}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <DrawerTrigger
          render={<RoundButton aria-label={label} disabled={disabled} />}
        >
          <Plus aria-hidden="true" />
        </DrawerTrigger>
      }
    >
      {children}
    </AddSheet>
  );
}

/**
 * The bottom sheet of a round button, titled like it, with the form
 * `children` and a Done button. `trigger` goes inside the sheet's root, for
 * a `DrawerTrigger`.
 */
export function AddSheet({
  label,
  open,
  onOpenChange,
  fullHeight = false,
  header,
  trigger,
  children,
}: {
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fullHeight?: boolean;
  header?: ReactNode;
  trigger?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      {trigger}
      <DrawerContent
        fullHeight={fullHeight}
        className="pb-[env(safe-area-inset-bottom)]"
      >
        {header ?? (
          <DrawerHeader className="flex-row items-center justify-between gap-3 pb-2 text-left!">
            <DrawerTitle className="lettering text-2xl">{label}</DrawerTitle>
            <DrawerClose render={<Button variant="ghost" size="sm" />}>
              {m.common.done}
            </DrawerClose>
          </DrawerHeader>
        )}
        <div
          className={
            fullHeight
              ? "flex-1 overflow-y-auto px-4 pt-2 pb-5"
              : "px-4 pt-2 pb-5"
          }
        >
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
