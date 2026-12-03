import { createFileRoute } from "@tanstack/react-router";
import { api } from "#convex/_generated/api";
import { useCachedQuery } from "#/features/offline/queries";
import { GuestBanner } from "#/features/auth/guest-banner";
import { CreateGroupForm } from "#/features/groups/create-group-form";
import { GroupList } from "#/features/groups/group-list";
import { PhoneAddButton } from "#/components/app/phone-add-button";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";

export const Route = createFileRoute("/_authed/")({
  head: () => ({ meta: [{ title: m.groups.title }] }),
  component: GroupsPage,
});

function GroupsPage() {
  const me = useCachedQuery(api.users.me);
  const isGuest = me?.kind === "guest";
  const isPhone = useIsMobile();
  return (
    <div
      className={isPhone ? "flex flex-col gap-8 pb-20" : "flex flex-col gap-8"}
    >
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
      {me &&
        !isGuest &&
        (isPhone ? (
          <PhoneAddButton label={m.groups.createTitle}>
            <CreateGroupForm inSheet />
          </PhoneAddButton>
        ) : (
          <CreateGroupForm />
        ))}
    </div>
  );
}
