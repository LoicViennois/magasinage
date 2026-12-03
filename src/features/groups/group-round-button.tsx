import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useMutation } from "convex/react";
import { cn } from "cn";
import { Copy, Link2, Plus } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useCachedQuery, useIsLive } from "#/features/offline/queries";
import { AddSheet } from "#/components/app/phone-add-button";
import { RoundButton } from "#/components/app/round-button";
import { AddItemForm } from "#/features/items/item-list";
import { m } from "#/i18n";
import { notifyError } from "#/lib/notify";
import { ShareIcon, copyInvite, inviteUrl, shareInvite } from "./members-panel";
import type { Group, InviteLinks } from "./members-panel";
import { canShare } from "./share";

/** What the round button does, after the tab and the group's invite links. */
type Action = "add" | "create" | "share" | "copy" | "loading" | "none";

/** Listens to how far the pages have slid: 0 on the list, 1 on the members. */
export type OnSlide = (listener: (position: number) => void) => () => void;

/**
 * The group page's round button, on a phone. It stays put while the pages
 * slide and changes its icon with the tab: on the list it adds an item; on
 * the members it creates an invite link when none is running, then sends
 * it with the device's share sheet (or copies it, when the device cannot
 * share). Guests cannot invite, so it goes away on their members tab.
 *
 * The icon turns with the pages, under the finger: halfway through a
 * swipe, both icons show halfway; going back turns it back.
 */
export function GroupRoundButton({
  group,
  tab,
  links,
  onSlide,
}: {
  group: Group;
  tab: "list" | "members";
  links: InviteLinks;
  onSlide: OnSlide;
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
  // The side the icon shows most, which follows the finger: a tap right
  // after a swipe does what the icon shows, before the tab settles.
  const [side, setSide] = useState(tab);
  const action: Action = side === "list" ? "add" : membersAction;

  const button = useRef<HTMLButtonElement>(null);
  const listIcon = useRef<HTMLSpanElement>(null);
  const membersIcon = useRef<HTMLSpanElement>(null);
  const hides = useRef(isGuest);
  hides.current = isGuest;
  const position = useRef(tab === "list" ? 0 : 1);

  // Styles written straight from the scroll position, every frame, without
  // transitions: the icon is exactly where the finger is.
  useLayoutEffect(() => {
    const apply = (at: number) => {
      position.current = at;
      const p = Math.min(Math.max(at, 0), 1);
      turn(listIcon.current, 1 - p, p * 90);
      turn(membersIcon.current, p, (p - 1) * 90);
      setSide(p < 0.5 ? "list" : "members");
      // A guest's button fades away towards the members.
      const el = button.current;
      if (el) {
        const shown = hides.current ? 1 - p : 1;
        el.style.opacity = String(shown);
        el.style.scale = String(0.5 + 0.5 * shown);
        el.style.visibility = shown === 0 ? "hidden" : "";
      }
    };
    apply(position.current);
    return onSlide(apply);
  }, [onSlide, isGuest]);
  const labels: Record<Action, string> = {
    add: m.items.addTitle,
    create: m.groups.newInviteLink,
    share: m.groups.sendInviteLink,
    copy: m.groups.copyInviteLink,
    loading: m.groups.newInviteLink,
    none: m.groups.newInviteLink,
  };

  const onClick = async () => {
    if (action === "add") {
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

  // The members tab's icons, stacked: when its job changes (a link was
  // created), the new icon turns in as the old one turns out.
  const membersIcons: Array<[ReactNode, boolean]> = [
    [
      <Link2 key="create" aria-hidden="true" />,
      membersAction === "create" ||
        membersAction === "loading" ||
        membersAction === "none",
    ],
    [<ShareIcon key="share" />, membersAction === "share"],
    [<Copy key="copy" aria-hidden="true" />, membersAction === "copy"],
  ];

  return (
    <AddSheet
      label={m.items.addTitle}
      open={sheetOpen}
      onOpenChange={setSheetOpen}
      trigger={
        <RoundButton
          ref={button}
          aria-label={labels[action]}
          data-action={action}
          aria-haspopup={action === "add" ? "dialog" : undefined}
          aria-expanded={action === "add" ? sheetOpen : undefined}
          // Saved data shown without network cannot change (spec UI-007).
          disabled={
            action === "loading" || pending || (action === "add" && !live)
          }
          onClick={() => void onClick()}
        >
          <span className="relative size-7 [&>span]:absolute [&>span]:inset-0 [&>span]:flex [&>span]:items-center [&>span]:justify-center [&_svg]:size-7">
            <span ref={listIcon}>
              <Plus aria-hidden="true" />
            </span>
            <span ref={membersIcon}>
              {membersIcons.map(([icon, current], i) => (
                <span
                  key={i}
                  className={cn(
                    "absolute inset-0 flex items-center justify-center transition-[opacity,rotate,scale] duration-300 ease-out motion-reduce:transition-none",
                    current
                      ? "scale-100 rotate-0 opacity-100"
                      : "scale-50 -rotate-90 opacity-0",
                  )}
                >
                  {icon}
                </span>
              ))}
            </span>
          </span>
        </RoundButton>
      }
    >
      <AddItemForm groupId={group._id} autoFocus />
    </AddSheet>
  );
}

/** Shows an icon `amount` of the way (0 to 1), turned by `degrees`. */
function turn(el: HTMLElement | null, amount: number, degrees: number) {
  if (!el) return;
  el.style.opacity = String(amount);
  el.style.scale = String(0.5 + 0.5 * amount);
  el.style.rotate = `${degrees}deg`;
}
