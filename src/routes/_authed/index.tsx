import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "#convex/_generated/api";
import { GuestBanner } from "#/features/auth/guest-banner";
import { CreateGroupForm } from "#/features/groups/create-group-form";
import { GroupList } from "#/features/groups/group-list";
import { m } from "#/i18n";

export const Route = createFileRoute("/_authed/")({
  head: () => ({ meta: [{ title: m.groups.title }] }),
  component: GroupsPage,
});

function GroupsPage() {
  const me = useQuery(api.users.me);
  const isGuest = me?.kind === "guest";
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {m.groups.title}
        </h1>
        <p className="text-sm text-muted-foreground">{m.groups.description}</p>
      </div>
      {isGuest && <GuestBanner />}
      {me && !isGuest && <CreateGroupForm />}
      <GroupList />
    </div>
  );
}
