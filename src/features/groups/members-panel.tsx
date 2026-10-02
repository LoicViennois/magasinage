import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { Copy, Crown, Link2, LogOut, Trash2, UserMinus } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { initials } from "#/features/auth/user-menu";
import { m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { ConfirmButton } from "./confirm-button";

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
        <h3 id="members-heading" className="text-sm font-medium">
          {m.groups.membersCount(group.members.length)}
        </h3>
        <ul className="divide-y rounded-lg border">
          {group.members.map((member) => {
            const isMe = member.userId === me?._id;
            return (
              <li
                key={member.userId}
                className="flex items-center gap-3 px-4 py-2"
              >
                <Avatar>
                  {member.image && <AvatarImage src={member.image} alt="" />}
                  <AvatarFallback>{initials(member.name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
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
                  <Badge variant="secondary">{m.groups.owner}</Badge>
                )}
                {member.kind === "guest" && (
                  <Badge variant="outline">{m.guest.badge}</Badge>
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

      {me && !isGuest && <InviteSection groupId={group._id} />}

      <section className="flex flex-wrap gap-2 border-t pt-6">
        <LeaveOrDelete group={group} />
      </section>
    </div>
  );
}

function InviteSection({ groupId }: { groupId: Group["_id"] }) {
  const createInvitation = useMutation(api.invitations.create);
  const [link, setLink] = useState<string | null>(null);

  const onCreate = async () => {
    try {
      const { token } = await createInvitation({ groupId });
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

  return (
    <section aria-labelledby="invite-heading" className="space-y-3">
      <h3 id="invite-heading" className="text-sm font-medium">
        {m.groups.invite}
      </h3>
      <p className="text-sm text-muted-foreground">{m.groups.inviteHint}</p>
      {link ? (
        <div className="flex gap-2">
          <Label htmlFor="invite-link" className="sr-only">
            {m.groups.inviteLinkLabel}
          </Label>
          <Input
            id="invite-link"
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
          />
          <Button variant="outline" onClick={() => void onCopy()}>
            <Copy aria-hidden="true" />
            {m.groups.copy}
          </Button>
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
