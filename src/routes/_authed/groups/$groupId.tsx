import { useCallback, useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ListChecks, Receipt, SlidersHorizontal, Users } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useCachedQuery } from "#/features/offline/queries";
import type { Id } from "#convex/_generated/dataModel";
import { AwningAction, useSetAwningTitle } from "#/components/app/awning-title";
import { BottomTabBar } from "#/components/app/bottom-tab-bar";
import type { BottomTab } from "#/components/app/bottom-tab-bar";
import { RoutePending } from "#/components/app/route-status";
import { Button } from "#/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { ExpenseSettingsForm } from "#/features/expenses/expense-settings";
import { ExpensesPanel } from "#/features/expenses/expenses-panel";
import { GroupRoundButton } from "#/features/groups/group-round-button";
import { MembersPanel, useInviteLinks } from "#/features/groups/members-panel";
import { ItemList } from "#/features/items/item-list";
import { OrganizeList } from "#/features/items/store-manager";
import { useGroupStores, useItems } from "#/features/items/use-list";
import type { ListRef } from "#/features/items/use-list";
import { ListsSheet } from "#/features/lists/lists-sheet";
import { useOpenListId } from "#/features/lists/open-list";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";

export type GroupTab = "list" | "expenses" | "members";

const VALID_TABS: ReadonlySet<string> = new Set([
  "list",
  "expenses",
  "members",
]);

export const Route = createFileRoute("/_authed/groups/$groupId")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: GroupTab; organize?: true } => {
    const raw = search.tab;
    if (search.organize === true) {
      // The list and the expenses have a mode to organize them.
      return raw === "expenses"
        ? { tab: raw, organize: true }
        : { organize: true };
    }
    if (typeof raw === "string") {
      if (VALID_TABS.has(raw)) {
        return { tab: raw as GroupTab };
      }
      // The tab's former name, in addresses kept from before.
      if (raw === "settings") {
        return { tab: "members" };
      }
    }
    return {};
  },
  component: GroupPage,
});

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The previous page is the tab this mode was opened from. */
    fromTab?: boolean;
  }
}

/**
 * The group's views, in the order of the navigation bar. A new view is one
 * more entry here, with its label and icon, and its page in `pageOf`.
 * Read at render, for the labels follow the language.
 */
const viewsOf = (): ReadonlyArray<BottomTab<GroupTab>> => [
  { value: "list", label: m.groups.listTab, icon: ListChecks },
  { value: "expenses", label: m.groups.expensesTab, icon: Receipt },
  { value: "members", label: m.groups.membersTab, icon: Users },
];

function GroupPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  const navigate = Route.useNavigate();
  const router = useRouter();
  const search = Route.useSearch();
  const searchTab = search.tab ?? "list";
  // Throws NOT_FOUND for non-members; the route error component shows it.
  const group = useCachedQuery(api.groups.get, { groupId });
  const [tab, setTab] = useState<GroupTab>(searchTab);
  useEffect(() => {
    setTab(searchTab);
  }, [searchTab]);
  // What the button on the awning opens in place of the tab's page.
  const modeTitle =
    tab === "list"
      ? m.stores.organize
      : tab === "expenses"
        ? m.expenses.settingsTitle
        : undefined;
  const organizing = modeTitle !== undefined && search.organize === true;
  const settingsFormId = useId();
  const lists = useCachedQuery(api.lists.list, { groupId }) ?? [];
  const [openListId, openList] = useOpenListId(groupId);
  // A list just deleted, by anyone, gives way to the main one.
  const secondary = lists.find((list) => list._id === openListId);
  const list: ListRef = { groupId, listId: secondary?._id };
  const [listsOpen, setListsOpen] = useState(false);
  const showLists = useCallback(() => setListsOpen(true), []);
  // The group's name goes on the awning, so the list gets the room. On the
  // list tab, it opens the group's lists; a secondary one shows its own name.
  const listName = tab === "list" ? secondary?.name : undefined;
  useSetAwningTitle(
    group && (organizing ? modeTitle : (listName ?? group.name)),
    organizing ? null : undefined,
    {
      over: listName && (organizing ? listName : group?.name),
      menu:
        tab === "list" && !organizing
          ? { hint: m.lists.switch, open: listsOpen, onOpen: showLists }
          : undefined,
    },
  );
  // A phone picks the view from a bar at the bottom of the screen;
  // a computer keeps tabs at the top.
  const isPhone = useIsMobile();
  const inviteLinks = useInviteLinks(groupId);
  const tabs = viewsOf();

  if (group === undefined) {
    return <RoutePending />;
  }

  // In the history, so the phone's back button closes the mode too.
  const openMode = () =>
    navigate({
      search: (prev) => ({ ...prev, organize: true }),
      state: { fromTab: true },
    });
  const closeMode = () => {
    if (router.state.location.state.fromTab) {
      router.history.back();
    } else {
      void navigate({
        search: (prev) => ({ ...prev, organize: undefined }),
        replace: true,
      });
    }
  };
  const onModeButton = () => {
    if (!organizing) {
      void openMode();
      return;
    }
    // The settings are saved first; nothing to save while they load.
    const form = document.getElementById(settingsFormId);
    if (form instanceof HTMLFormElement) {
      form.requestSubmit();
    } else {
      closeMode();
    }
  };

  const pageOf = (value: GroupTab): ReactNode => {
    if (value === "list") {
      if (organizing) {
        return <OrganizeList key={list.listId} list={list} />;
      }
      return <ItemList key={list.listId} list={list} />;
    }
    if (value === "expenses") {
      if (organizing) {
        return (
          <ExpenseSettingsForm
            group={group}
            formId={settingsFormId}
            onDone={closeMode}
          />
        );
      }
      return <ExpensesPanel group={group} />;
    }
    return <MembersPanel group={group} links={inviteLinks} />;
  };

  const select = (value: GroupTab) => {
    setTab(value);
    // Keep the active tab in the URL (replacing history) so browser/phone
    // back from sub-pages (Reimbursements) always returns here.
    void navigate({
      search: (prev) => ({
        ...prev,
        organize: undefined,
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
      {modeTitle !== undefined && (
        <AwningAction>
          {/* One button for both, so it keeps the focus as the mode changes. */}
          <Button
            variant={organizing ? "default" : "ghost"}
            size={organizing ? "default" : "icon"}
            aria-label={organizing ? undefined : modeTitle}
            title={organizing ? undefined : modeTitle}
            className={organizing ? "rounded-full px-5" : "text-primary"}
            onClick={onModeButton}
          >
            {organizing ? (
              m.common.done
            ) : (
              <SlidersHorizontal aria-hidden="true" className="size-5" />
            )}
          </Button>
        </AwningAction>
      )}
      <ListsSheet
        groupId={groupId}
        lists={lists}
        openId={secondary?._id}
        onOpenList={openList}
        open={listsOpen}
        onOpenChange={setListsOpen}
      />
      <KeepGroupStores groupId={groupId} />
      {[undefined, ...lists.map((l) => l._id)].map((listId) => (
        <KeepList key={listId ?? "main"} list={{ groupId, listId }} />
      ))}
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
          adds an expense on expenses, and sends an invite link on members.
          A mode opened from the awning has none. */}
      {isPhone && !organizing && (
        <GroupRoundButton
          group={group}
          list={list}
          tab={tab}
          links={inviteLinks}
        />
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

/**
 * Keeps a list up to date on the device while its group is open, so that it
 * opens at once, even without network (LST-003).
 */
function KeepList({ list }: { list: ListRef }) {
  useItems(list);
  return null;
}

/** The same, for the stores an expense can be named after. */
function KeepGroupStores({ groupId }: { groupId: Id<"groups"> }) {
  useGroupStores(groupId);
  return null;
}
