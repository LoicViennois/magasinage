import { createFileRoute } from "@tanstack/react-router";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { useSetAwningTitle } from "#/components/app/awning-title";
import { RoutePending } from "#/components/app/route-status";
import { MembersPanel, useInviteLinks } from "#/features/groups/members-panel";
import { useCachedQuery } from "#/features/offline/queries";
import { m } from "#/i18n";

export const Route = createFileRoute(
  "/_authed/groups/$groupId_/settings/members",
)({
  head: () => ({ meta: [{ title: m.groups.settingsMembersTitle }] }),
  component: GroupMembersSettingsPage,
});

function GroupMembersSettingsPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  const group = useCachedQuery(api.groups.get, { groupId });
  const inviteLinks = useInviteLinks(groupId);

  useSetAwningTitle(group ? m.groups.settingsMembersTitle : undefined, {
    to: "/groups/$groupId",
    params: { groupId },
    search: { tab: "settings" },
  });

  if (group === undefined) {
    return <RoutePending />;
  }

  return <MembersPanel group={group} links={inviteLinks} />;
}
