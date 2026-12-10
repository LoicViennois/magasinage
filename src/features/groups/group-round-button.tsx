import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation } from "convex/react";
import { cn } from "cn";
import { Copy, Link2, Plus } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useCachedQuery, useIsLive } from "#/features/offline/queries";
import { AddSheet } from "#/components/app/phone-add-button";
import { RoundButton } from "#/components/app/round-button";
import { AddExpenseForm } from "#/features/expenses/expense-form";
import { AddItemForm } from "#/features/items/item-list";
import { m } from "#/i18n";
import { notifyError } from "#/lib/notify";
import { ShareIcon, copyInvite, inviteUrl, shareInvite } from "./members-panel";
import type { Group, InviteLinks } from "./members-panel";
import { canShare } from "./share";

/** What the round button does, after the tab and the group's invite links. */
type Action =
  "add" | "addExpense" | "create" | "share" | "copy" | "loading" | "none";

/**
 * The group page's round button, on a phone. It stays put and changes its
 * icon with the tab: on the list it adds an item; on expenses it adds an
 * expense; on the members it creates an invite link when none is running,
 * then sends it with the device's share sheet (or copies it, when the device
 * cannot share). Guests cannot invite, so it goes away on their members tab.
 * It sits above the navigation bar.
 */
export function GroupRoundButton({
  group,
  tab,
  expenseView = "expenses",
  links,
}: {
  group: Group;
  tab: "list" | "expenses" | "stores" | "members";
  expenseView?: "expenses" | "reimbursements";
  links: InviteLinks;
}) {
  const me = useCachedQuery(api.users.me);
  const createInvitation = useMutation(api.invitations.create);
  const live = useIsLive();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pending, setPending] = useState(false);
  // The group page only renders in the browser, after sign-in.
  const [shareable] = useState(canShare);

  const link = links?.[0];
  const isGuest = me?.kind === "guest" || me === null;
  // What the button does on the members tab.
  const membersAction: Action = isGuest
    ? "none"
    : me === undefined || links === undefined
      ? "loading"
      : !link
        ? "create"
        : shareable
          ? "share"
          : "copy";
  const action: Action =
    tab === "list"
      ? "add"
      : tab === "expenses"
        ? expenseView === "expenses"
          ? "addExpense"
          : "none"
        : tab === "stores"
          ? "none"
          : membersAction;
  const hidden =
    tab === "stores" ||
    (tab === "expenses" && expenseView !== "expenses") ||
    (tab === "members" && isGuest);
  const opensSheet = action === "add" || action === "addExpense";

  const labels: Record<Action, string> = {
    add: m.items.addTitle,
    addExpense: m.expenses.addTitle,
    create: m.groups.newInviteLink,
    share: m.groups.sendInviteLink,
    copy: m.groups.copyInviteLink,
    loading: m.groups.newInviteLink,
    none: m.groups.newInviteLink,
  };

  const onClick = async () => {
    if (opensSheet) {
      setSheetOpen(true);
    } else if (action === "create") {
      setPending(true);
      try {
        // The new link shows up in `links`, and the button turns to share.
        await createInvitation({ groupId: group._id });
      } catch (error) {
        notifyError(error);
      } finally {
        setPending(false);
      }
    } else if (link && action === "share") {
      await shareInvite(group, inviteUrl(link.token));
    } else if (link && action === "copy") {
      await copyInvite(inviteUrl(link.token));
    }
  };

  // The icons, stacked: when the button's job changes (another tab, or a
  // link was created), the new icon turns in as the old one turns out.
  const icons: Array<[ReactNode, boolean]> = [
    [<Plus key="add" aria-hidden="true" />, opensSheet],
    [
      <Link2 key="create" aria-hidden="true" />,
      action === "create" || action === "loading" || action === "none",
    ],
    [<ShareIcon key="share" />, action === "share"],
    [<Copy key="copy" aria-hidden="true" />, action === "copy"],
  ];

  const sheetLabel =
    tab === "expenses" ? m.expenses.addTitle : m.items.addTitle;

  return (
    <AddSheet
      label={sheetLabel}
      open={sheetOpen}
      onOpenChange={setSheetOpen}
      trigger={
        <RoundButton
          aria-label={labels[action]}
          data-action={action}
          aria-haspopup={opensSheet ? "dialog" : undefined}
          aria-expanded={opensSheet ? sheetOpen : undefined}
          // Saved data shown without network cannot change (spec UI-007).
          disabled={action === "loading" || pending || (opensSheet && !live)}
          onClick={() => void onClick()}
          className={cn(
            // Above the navigation bar and the screen's bottom edge.
            "bottom-[calc(var(--bottom-bar-height)+env(safe-area-inset-bottom)+1rem)] transition-[opacity,scale,visibility] duration-300 motion-reduce:transition-none",
            hidden && "invisible scale-50 opacity-0",
          )}
        >
          <span className="relative size-7 [&>span]:absolute [&>span]:inset-0 [&>span]:flex [&>span]:items-center [&>span]:justify-center [&_svg]:size-7">
            {icons.map(([icon, current], i) => (
              <span
                key={i}
                className={cn(
                  "transition-[opacity,rotate,scale] duration-300 ease-out motion-reduce:transition-none",
                  current
                    ? "scale-100 rotate-0 opacity-100"
                    : "scale-50 -rotate-90 opacity-0",
                )}
              >
                {icon}
              </span>
            ))}
          </span>
        </RoundButton>
      }
    >
      {tab === "expenses" ? (
        sheetOpen && (
          <AddExpenseForm
            group={group}
            autoFocus
            onSaved={() => setSheetOpen(false)}
          />
        )
      ) : (
        <AddItemForm groupId={group._id} autoFocus />
      )}
    </AddSheet>
  );
}
