import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ListChecks, Receipt, Settings, Store } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useCachedQuery } from "#/features/offline/queries";
import type { Id } from "#convex/_generated/dataModel";
import { useSetAwningTitle } from "#/components/app/awning-title";
import { BottomTabBar } from "#/components/app/bottom-tab-bar";
import type { BottomTab } from "#/components/app/bottom-tab-bar";
import { RoutePending } from "#/components/app/route-status";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { ExpensesPanel } from "#/features/expenses/expenses-panel";
import { GroupRoundButton } from "#/features/groups/group-round-button";
import { MembersPanel, useInviteLinks } from "#/features/groups/members-panel";
import { ItemList } from "#/features/items/item-list";
import { StoresPanel } from "#/features/items/store-manager";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";

export type GroupTab = "list" | "expenses" | "stores" | "members";

const VALID_TABS: ReadonlySet<string> = new Set([
  "list",
  "expenses",
  "stores",
  "members",
]);

export const Route = createFileRoute("/_authed/groups/$groupId")({
  validateSearch: (search: Record<string, unknown>): { tab?: GroupTab } => {
    const raw = search.tab;
    if (typeof raw === "string" && VALID_TABS.has(raw)) {
      return { tab: raw as GroupTab };
    }
    return {};
  },
  component: GroupPage,
});

/**
 * The group's views, in the order of the navigation bar. A new view is one
 * more entry here, with its label and icon, and its page in `pageOf`.
 * Read at render, for the labels follow the language.
 */
const viewsOf = (): ReadonlyArray<BottomTab<GroupTab>> => [
  { value: "list", label: m.groups.listTab, icon: ListChecks },
  { value: "expenses", label: m.groups.expensesTab, icon: Receipt },
  { value: "stores", label: m.groups.storesTab, icon: Store },
  { value: "members", label: m.groups.membersTab, icon: Settings },
];

function GroupPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  const navigate = Route.useNavigate();
  const searchTab = Route.useSearch().tab ?? "list";
  // Throws NOT_FOUND for non-members; the route error component shows it.
  const group = useCachedQuery(api.groups.get, { groupId });
  // The group's name goes on the awning, so the list gets the room.
  useSetAwningTitle(group?.name);
  const [tab, setTab] = useState<GroupTab>(searchTab);
  useEffect(() => {
    setTab(searchTab);
  }, [searchTab]);
  // A phone picks the view from a bar at the bottom of the screen;
  // a computer keeps tabs at the top.
  const isPhone = useIsMobile();
  const inviteLinks = useInviteLinks(groupId);
  const tabs = viewsOf();

  if (group === undefined) {
    return <RoutePending />;
  }

  const pageOf = (value: GroupTab): ReactNode => {
    if (value === "list") {
      return <ItemList groupId={group._id} />;
    }
    if (value === "expenses") {
      return <ExpensesPanel group={group} />;
    }
    if (value === "stores") {
      return <StoresPanel groupId={group._id} />;
    }
    return <MembersPanel group={group} links={inviteLinks} />;
  };

  const select = (value: GroupTab) => {
    setTab(value);
    // Keep the active tab in the URL (replacing history) so browser/phone
    // back from sub-pages (Reimbursements, Settings) always returns here.
    void navigate({
      search: (prev) => ({
        ...prev,
        tab: value === "list" ? undefined : value,
      }),
      replace: true,
    });
    // The view chosen starts at its top, not where the other one was left.
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => select(value as GroupTab)}
      className="gap-0"
    >
      {isPhone ? (
        <BottomTabBar label={m.groups.views} tabs={tabs} />
      ) : (
        <TabsList variant="marker">
          {tabs.map(({ value, label }) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      )}
      {/* The round button follows the view: it adds an item on the list,
          adds an expense on expenses, adds a store on stores, and sends an
          invite link on the members. */}
      {isPhone && (
        <GroupRoundButton group={group} tab={tab} links={inviteLinks} />
      )}
      {tabs.map(({ value }) => (
        <TabsContent
          key={value}
          value={value}
          className={isPhone ? undefined : "pt-5"}
        >
          {pageOf(value)}
        </TabsContent>
      ))}
      {/* Room for the bar and the round button, so the end of the page
          is never under them. */}
      {isPhone && (
        <div
          aria-hidden="true"
          className="h-[calc(var(--bottom-bar-height)+env(safe-area-inset-bottom)+5rem)]"
        />
      )}
    </Tabs>
  );
}
