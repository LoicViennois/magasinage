import { createFileRoute } from "@tanstack/react-router";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { useSetAwningTitle } from "#/components/app/awning-title";
import { RoutePending } from "#/components/app/route-status";
import { ReimbursementsPanel } from "#/features/expenses/reimbursements-panel";
import { useCachedQuery } from "#/features/offline/queries";
import { m } from "#/i18n";

export const Route = createFileRoute(
  "/_authed/groups/$groupId_/reimbursements",
)({
  head: () => ({ meta: [{ title: m.expenses.reimbursementsTitle }] }),
  component: GroupReimbursementsPage,
});

function GroupReimbursementsPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  const group = useCachedQuery(api.groups.get, { groupId });

  useSetAwningTitle(group ? m.expenses.reimbursementsTitle : undefined, {
    to: "/groups/$groupId",
    params: { groupId },
    search: { tab: "expenses" },
  });

  if (group === undefined) {
    return <RoutePending />;
  }

  return <ReimbursementsPanel group={group} />;
}
