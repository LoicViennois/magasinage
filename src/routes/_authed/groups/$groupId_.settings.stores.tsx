import { createFileRoute } from "@tanstack/react-router";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { useSetAwningTitle } from "#/components/app/awning-title";
import { RoutePending } from "#/components/app/route-status";
import { StoresPanel } from "#/features/items/store-manager";
import { useCachedQuery } from "#/features/offline/queries";
import { m } from "#/i18n";

export const Route = createFileRoute(
  "/_authed/groups/$groupId_/settings/stores",
)({
  head: () => ({ meta: [{ title: m.groups.settingsStoresTitle }] }),
  component: GroupStoresSettingsPage,
});

function GroupStoresSettingsPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  const group = useCachedQuery(api.groups.get, { groupId });

  useSetAwningTitle(group ? m.groups.settingsStoresTitle : undefined, {
    to: "/groups/$groupId",
    params: { groupId },
    search: { tab: "settings" },
  });

  if (group === undefined) {
    return <RoutePending />;
  }

  return <StoresPanel groupId={group._id} />;
}
