import { createFileRoute } from "@tanstack/react-router";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { useSetAwningTitle } from "#/components/app/awning-title";
import { RoutePending } from "#/components/app/route-status";
import { GroupCatalogSection } from "#/features/items/group-catalog-section";
import { useCachedQuery } from "#/features/offline/queries";
import { m } from "#/i18n";

export const Route = createFileRoute(
  "/_authed/groups/$groupId_/settings/catalog",
)({
  head: () => ({ meta: [{ title: m.groups.settingsCatalogTitle }] }),
  component: GroupCatalogSettingsPage,
});

function GroupCatalogSettingsPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  const group = useCachedQuery(api.groups.get, { groupId });
  const me = useCachedQuery(api.users.me);

  useSetAwningTitle(group ? m.groups.settingsCatalogTitle : undefined, {
    to: "/groups/$groupId",
    params: { groupId },
    search: { tab: "settings" },
  });

  if (group === undefined) {
    return <RoutePending />;
  }

  return (
    <GroupCatalogSection groupId={group._id} isGuest={me?.kind === "guest"} />
  );
}
