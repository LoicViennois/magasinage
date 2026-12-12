import { createFileRoute } from "@tanstack/react-router";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { useSetAwningTitle } from "#/components/app/awning-title";
import { RoutePending } from "#/components/app/route-status";
import { ExpenseSettingsForm } from "#/features/expenses/expense-settings";
import { useCachedQuery } from "#/features/offline/queries";
import { m } from "#/i18n";

export const Route = createFileRoute(
  "/_authed/groups/$groupId_/expenses-settings",
)({
  head: () => ({ meta: [{ title: m.expenses.settingsTitle }] }),
  component: GroupExpenseSettingsPage,
});

function GroupExpenseSettingsPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  const group = useCachedQuery(api.groups.get, { groupId });

  useSetAwningTitle(group ? m.expenses.settingsTitle : undefined, {
    to: "/groups/$groupId",
    params: { groupId },
    search: { tab: "expenses" },
  });

  if (group === undefined) {
    return <RoutePending />;
  }

  return <ExpenseSettingsForm group={group} />;
}
