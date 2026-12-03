import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import {
  Copy,
  Crown,
  Link2,
  LogOut,
  Share,
  Share2,
  Trash2,
  UserMinus,
} from "lucide-react";
import { cn } from "cn";
import { api } from "#convex/_generated/api";
import { useCachedQuery, useSessionQuery } from "#/features/offline/queries";
import type { Id } from "#convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import { PersonAvatar } from "#/components/app/person-avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import { useIsMobile } from "#/hooks/use-mobile";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ConfirmButton } from "./confirm-button";
import { canShare, shareIconStyle } from "./share";

export type Group = FunctionReturnType<typeof api.groups.get>;
export type InviteLinks =
  FunctionReturnType<typeof api.invitations.listForGroup> | undefined;

/**
 * The group's invite links still running. The group page subscribes as soon
 * as it opens, so the members tab shows them without waiting.
 */
export function useInviteLinks(groupId: Id<"groups">): InviteLinks {
  const me = useCachedQuery(api.users.me);
  // Queries never read the clock: links expiring while the page is open
  // stay listed until the next visit, and are refused when opened.
  const [now] = useState(() => Date.now());
  return useSessionQuery(
    api.invitations.listForGroup,
    me?.kind === "guest" ? "skip" : { groupId, now },
  );
}

export function MembersPanel({
  group,
  links,
}: {
  group: Group;
  links: InviteLinks;
}) {
  const me = useCachedQuery(api.users.me);
  const removeMember = useMutation(api.groups.removeMember);
  const setRole = useMutation(api.groups.setRole);
  const isOwner = group.myRole === "owner";
  const isGuest = me?.kind === "guest";
  const isPhone = useIsMobile();

  return (
    // On a phone, room at the bottom so the round button hides nothing.
    <div className={cn("flex flex-col gap-8", isPhone && "pb-20")}>
      <section aria-labelledby="members-heading" className="space-y-3">
        <h3 id="members-heading" className="pl-1 lettering text-2xl">
          {m.groups.membersCount(group.members.length)}
        </h3>
        <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
          {group.members.map((member) => {
            const isMe = member.userId === me?._id;
            return (
              <li
                key={member.userId}
                className="flex min-h-16 items-center gap-3 py-2 pr-4 pl-4 [&>button:last-child]:-mr-2"
              >
                <PersonAvatar
                  name={member.name}
                  image={member.image}
                  className="size-10"
                />
                <p className="min-w-0 flex-1 truncate font-semibold">
                  {member.name} {isMe && m.groups.you}
                </p>
                {member.role === "owner" && (
                  <Badge variant="sticker">{m.groups.owner}</Badge>
                )}
                {member.kind === "guest" && (
                  <Badge variant="ticket">{m.guest.badge}</Badge>
                )}
                {isOwner &&
                  !isMe &&
                  member.role !== "owner" &&
                  member.kind !== "guest" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={m.groups.makeOwner(member.name)}
                      onClick={() =>
                        void setRole({
                          groupId: group._id,
                          userId: member.userId,
                          role: "owner",
                        }).catch(notifyError)
                      }
                    >
                      <Crown aria-hidden="true" />
                    </Button>
                  )}
                {isOwner && !isMe && (
                  <ConfirmButton
                    compact
                    label={m.groups.removeMember(member.name)}
                    confirmLabel={m.groups.removeMemberAction}
                    description={m.groups.removeMemberConfirm(member.name)}
                    icon={<UserMinus aria-hidden="true" />}
                    onConfirm={() =>
                      void removeMember({
                        groupId: group._id,
                        userId: member.userId,
                      }).catch(notifyError)
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Shown while the user loads too, so the section never pops in. */}
      {me !== null && !isGuest && <InviteSection group={group} links={links} />}

      <section className="flex flex-wrap gap-2 border-t pt-6">
        <LeaveOrDelete group={group} />
      </section>
    </div>
  );
}

export const inviteUrl = (token: string) =>
  `${window.location.origin}/invite/${token}`;

/** Copies an invite link, and says so. */
export async function copyInvite(url: string) {
  try {
    await navigator.clipboard.writeText(url);
    notifySuccess(m.groups.copied);
  } catch (error) {
    notifyError(error);
  }
}

/** Opens the device's share sheet with an invite link to `group`. */
export async function shareInvite(group: Group, url: string) {
  try {
    await navigator.share({
      title: group.name,
      text: m.groups.shareText(group.name),
      url,
    });
  } catch (error) {
    // Closing the share sheet is not an error.
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      notifyError(error);
    }
  }
}

const formatDate = (timestamp: number) =>
  new Date(timestamp).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
  });

/**
 * The group's invite links still running, to copy, share or revoke, and a
 * way to create one when there is none: one link serves everyone invited.
 */
function InviteSection({ group, links }: { group: Group; links: InviteLinks }) {
  const createInvitation = useMutation(api.invitations.create);

  const onCreate = async () => {
    try {
      await createInvitation({ groupId: group._id });
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <section
      aria-labelledby="invite-heading"
      className="space-y-3 rounded-3xl border-2 border-dashed border-input p-5"
    >
      <h3 id="invite-heading" className="lettering text-xl">
        {m.groups.inviteHeading}
      </h3>
      <p className="text-sm text-pretty text-muted-foreground">
        {m.groups.inviteHint}
      </p>
      {links === undefined ? (
        // Holds the create button's place while the links load.
        <Skeleton aria-hidden="true" className="h-10 w-56 rounded-full" />
      ) : links.length > 0 ? (
        <ul className="space-y-5">
          {links.map((link) => (
            <InviteLinkRow key={link._id} group={group} link={link} />
          ))}
        </ul>
      ) : (
        <Button variant="outline" onClick={() => void onCreate()}>
          <Link2 aria-hidden="true" />
          {m.groups.invite}
        </Button>
      )}
    </section>
  );
}

/**
 * The invite link's buttons: the same size, an icon over a short word.
 * Delete, Copy, then Share, the main one, under the right thumb.
 */
const tile =
  "h-auto min-h-16 flex-1 basis-0 flex-col gap-1 rounded-2xl px-2 py-2.5 [&_svg:not([class*='size-'])]:size-5";

function InviteLinkRow({
  group,
  link,
}: {
  group: Group;
  link: FunctionReturnType<typeof api.invitations.listForGroup>[number];
}) {
  const revoke = useMutation(api.invitations.revoke);
  // The members panel only renders in the browser, after sign-in.
  const [shareable] = useState(canShare);
  const url = inviteUrl(link.token);

  return (
    <li className="space-y-2">
      <div className="flex gap-2">
        <ConfirmButton
          label={m.groups.deleteLink}
          description={m.groups.revokeLinkConfirm}
          icon={<Trash2 aria-hidden="true" />}
          text={m.groups.deleteShort}
          trigger={
            <Button
              variant="destructive"
              className={tile}
              aria-label={m.groups.deleteLink}
            />
          }
          onConfirm={() =>
            void revoke({ invitationId: link._id }).catch(notifyError)
          }
        />
        <Button
          variant="outline"
          className={tile}
          aria-label={m.groups.copy}
          onClick={() => void copyInvite(url)}
        >
          <Copy aria-hidden="true" />
          {m.groups.copyShort}
        </Button>
        {shareable && (
          <Button className={tile} onClick={() => void shareInvite(group, url)}>
            <ShareIcon />
            {m.groups.share}
          </Button>
        )}
      </div>
      <p className="pl-1 text-xs text-muted-foreground">
        {m.groups.linkExpires(formatDate(link.expiresAt))}
      </p>
    </li>
  );
}

/** The share icon of the device's own share buttons. */
export function ShareIcon() {
  const style = shareIconStyle(navigator.userAgent);
  const Icon = style === "apple" ? Share : Share2;
  return <Icon aria-hidden="true" data-share-icon={style} />;
}

function LeaveOrDelete({ group }: { group: Group }) {
  const leave = useMutation(api.groups.leave);
  const remove = useMutation(api.groups.remove);
  const navigate = useNavigate();

  const run = async (action: () => Promise<null>) => {
    try {
      await action();
      await navigate({ to: "/" });
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <>
      <ConfirmButton
        label={m.groups.leave}
        description={m.groups.leaveConfirm}
        icon={<LogOut aria-hidden="true" />}
        onConfirm={() => void run(() => leave({ groupId: group._id }))}
      />
      {group.myRole === "owner" && (
        <ConfirmButton
          label={m.groups.delete}
          description={m.groups.deleteConfirm}
          icon={<Trash2 aria-hidden="true" />}
          onConfirm={() => void run(() => remove({ groupId: group._id }))}
        />
      )}
    </>
  );
}
