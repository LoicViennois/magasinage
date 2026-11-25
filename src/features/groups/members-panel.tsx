import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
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
import { api } from "#convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { PersonAvatar } from "#/components/app/person-avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ConfirmButton } from "./confirm-button";
import { canShare, shareIconStyle } from "./share";

type Group = FunctionReturnType<typeof api.groups.get>;

export function MembersPanel({ group }: { group: Group }) {
  const me = useQuery(api.users.me);
  const removeMember = useMutation(api.groups.removeMember);
  const setRole = useMutation(api.groups.setRole);
  const isOwner = group.myRole === "owner";
  const isGuest = me?.kind === "guest";

  return (
    <div className="flex flex-col gap-8">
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
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {member.name} {isMe && m.groups.you}
                  </p>
                  {/* Guests have a generated placeholder email. */}
                  {member.kind !== "guest" && (
                    <p className="truncate text-xs text-muted-foreground">
                      {member.email}
                    </p>
                  )}
                </div>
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
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={m.groups.removeMember(member.name)}
                    onClick={() =>
                      void removeMember({
                        groupId: group._id,
                        userId: member.userId,
                      }).catch(notifyError)
                    }
                  >
                    <UserMinus aria-hidden="true" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {me && !isGuest && <InviteSection group={group} />}

      <section className="flex flex-wrap gap-2 border-t pt-6">
        <LeaveOrDelete group={group} />
      </section>
    </div>
  );
}

function InviteSection({ group }: { group: Group }) {
  const createInvitation = useMutation(api.invitations.create);
  const [link, setLink] = useState<string | null>(null);
  // The members panel only renders in the browser, after sign-in.
  const [shareable] = useState(canShare);

  const onCreate = async () => {
    try {
      const { token } = await createInvitation({ groupId: group._id });
      setLink(`${window.location.origin}/invite/${token}`);
    } catch (error) {
      notifyError(error);
    }
  };

  const onCopy = async () => {
    if (!link) {
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      notifySuccess(m.groups.copied);
    } catch (error) {
      notifyError(error);
    }
  };

  const onShare = async () => {
    if (!link) {
      return;
    }
    try {
      await navigator.share({
        title: group.name,
        text: m.groups.shareText(group.name),
        url: link,
      });
    } catch (error) {
      // Closing the share sheet is not an error.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        notifyError(error);
      }
    }
  };

  return (
    <section
      aria-labelledby="invite-heading"
      className="space-y-3 rounded-3xl border-2 border-dashed border-input p-5"
    >
      <h3 id="invite-heading" className="lettering text-xl">
        {m.groups.invite}
      </h3>
      <p className="text-sm text-pretty text-muted-foreground">
        {m.groups.inviteHint}
      </p>
      {link ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Label htmlFor="invite-link" className="sr-only">
            {m.groups.inviteLinkLabel}
          </Label>
          <Input
            id="invite-link"
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
          />
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => void onCopy()}
            >
              <Copy aria-hidden="true" />
              {m.groups.copy}
            </Button>
            {shareable && (
              <Button className="flex-1" onClick={() => void onShare()}>
                <ShareIcon />
                {m.groups.share}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <Button variant="outline" onClick={() => void onCreate()}>
          <Link2 aria-hidden="true" />
          {m.groups.invite}
        </Button>
      )}
    </section>
  );
}

/** The share icon of the device's own share buttons. */
function ShareIcon() {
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
