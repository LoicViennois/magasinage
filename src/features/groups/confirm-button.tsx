import { useState } from "react";
import type { ReactElement, ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import { useIsLive } from "#/features/offline/queries";
import { m } from "#/i18n";

/**
 * A destructive button that asks for confirmation in an accessible dialog.
 * What it does needs the server: it waits for the network (OFF-001).
 * `compact`: an icon-only button, named by `label`.
 * `confirmLabel`: the dialog's confirm button, `label` by default.
 * `trigger`: a button of its own, showing `icon` and `text`.
 */
export function ConfirmButton({
  label,
  confirmLabel = label,
  description,
  onConfirm,
  icon,
  compact = false,
  trigger,
  text,
}: {
  label: string;
  confirmLabel?: string;
  description: string;
  onConfirm: () => void;
  icon?: ReactNode;
  compact?: boolean;
  trigger?: ReactElement;
  text?: string;
}) {
  const [open, setOpen] = useState(false);
  const live = useIsLive();

  // The dialog closes at once, so a refusal's message is not behind it.
  const confirm = () => {
    setOpen(false);
    onConfirm();
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger
        disabled={!live}
        render={
          trigger ??
          (compact ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            />
          ) : (
            <Button variant="destructive" />
          ))
        }
      >
        {icon}
        {text ?? (!compact && label)}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{label}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{m.common.cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={!live}
            onClick={confirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
