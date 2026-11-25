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
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="lettering text-4xl leading-none sm:text-5xl">
          {m.groups.title}
        </h1>
        <p className="text-pretty text-muted-foreground">
          {m.groups.description}
        </p>
      </div>
      {isGuest && <GuestBanner />}
      <GroupList />
      {me && !isGuest && <CreateGroupForm />}
    </div>
  );
}
