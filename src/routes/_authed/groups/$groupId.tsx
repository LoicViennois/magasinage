import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import { api } from "#convex/_generated/api";
import { useCachedQuery } from "#/features/offline/queries";
import type { Id } from "#convex/_generated/dataModel";
import { useSetAwningTitle } from "#/components/app/awning-title";
import { RoutePending } from "#/components/app/route-status";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { GroupRoundButton } from "#/features/groups/group-round-button";
import type { OnSlide } from "#/features/groups/group-round-button";
import { MembersPanel, useInviteLinks } from "#/features/groups/members-panel";
import { ItemList } from "#/features/items/item-list";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";

export const Route = createFileRoute("/_authed/groups/$groupId")({
  component: GroupPage,
});

const tabs = ["list", "members"] as const;
type Tab = (typeof tabs)[number];

function GroupPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  // Throws NOT_FOUND for non-members; the route error component shows it.
  const group = useCachedQuery(api.groups.get, { groupId });
  // The group's name goes on the awning, so the list gets the room.
  useSetAwningTitle(group?.name);
  const [tab, setTab] = useState<Tab>("list");
  const pages = useSwipePages(tab, setTab);
  // Swiping between the pages is for phones; computers keep plain tabs.
  const isPhone = useIsMobile();
  const inviteLinks = useInviteLinks(groupId);

  if (group === undefined) {
    return <RoutePending />;
  }

  return (
    <Tabs value={tab} onValueChange={pages.select} className="gap-0">
      <TabsList variant="marker" ref={pages.listRef} className="relative">
        <TabsTrigger value="list" className="after:hidden">
          {m.groups.listTab}
        </TabsTrigger>
        <TabsTrigger value="members" className="after:hidden">
          {m.groups.membersTab}
        </TabsTrigger>
        {/* The citron stroke, slid along with the pages. */}
        <span
          ref={pages.markerRef}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute bottom-[-4px] left-0 h-1.5 w-0 rounded-full bg-citron",
            // On a phone it follows the finger, so it must not lag behind.
            !isPhone &&
              "transition-[transform,width] duration-300 motion-reduce:transition-none",
          )}
        />
      </TabsList>
      {/* On a phone, both pages side by side: a horizontal scroller that
          snaps to one, so a swipe follows the finger and can go back before
          letting go. Edge to edge, so the pages slide in from the side of
          the screen. A computer shows one page at a time. `relative` holds
          the pages' absolutely placed bits (screen-reader labels) inside the
          scroller, or the page off to the side would widen the screen. */}
      {/* One button for both pages, so it stays put while they slide. */}
      {isPhone && (
        <GroupRoundButton
          group={group}
          tab={tab}
          links={inviteLinks}
          onSlide={pages.onSlide}
        />
      )}
      {isPhone ? (
        <div
          ref={pages.scrollerRef}
          onScroll={pages.onScroll}
          className="relative -mx-4 flex snap-x snap-mandatory items-start overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((value) => (
            <TabsContent
              key={value}
              value={value}
              keepMounted
              // The other page stays on screen next to this one, so it is not
              // `hidden`; `inert` keeps it out of the keyboard and screen
              // reader path.
              render={(props) => <div {...props} hidden={false} />}
              inert={value !== tab}
              className={cn(
                "min-h-[60svh] w-full flex-none snap-start snap-always px-4 pt-5",
                // Out of view, a page takes no height: the page shown sets
                // the height, so the screen scrolls only when it overflows.
                // While the pages slide, both take their own height, so the
                // one coming in shows whole.
                value !== tab &&
                  "h-0 min-h-0 in-data-sliding:h-auto in-data-sliding:min-h-[60svh]",
              )}
            >
              {value === "list" ? (
                <ItemList groupId={group._id} />
              ) : (
                <MembersPanel group={group} links={inviteLinks} />
              )}
            </TabsContent>
          ))}
        </div>
      ) : (
        tabs.map((value) => (
          <TabsContent key={value} value={value} className="pt-5">
            {value === "list" ? (
              <ItemList groupId={group._id} />
            ) : (
              <MembersPanel group={group} links={inviteLinks} />
            )}
          </TabsContent>
        ))
      )}
    </Tabs>
  );
}

function motion(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
}

/** How long the scroller must stay still before its page counts as chosen. */
const SETTLE_MS = 120;

/**
 * Drives the side-by-side pages: the scroller's position moves the marker
 * under the tabs as the finger goes, and the page it settles on becomes the
 * current tab. Choosing a tab scrolls to its page.
 */
function useSwipePages(tab: Tab, setTab: (tab: Tab) => void) {
  const listRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const listeners = useRef(new Set<(position: number) => void>());

  /** Follows the pages as they slide (see `place`). */
  const onSlide: OnSlide = useCallback((listener) => {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }, []);

  // While the pages slide, the scroller is marked, so both take their own
  // height (see the pages' classes).
  const sliding = (on: boolean) => {
    scrollerRef.current?.toggleAttribute("data-sliding", on);
  };

  // Places the marker at `position`: 0 under the first tab, 1 under the
  // second, and in between while a swipe is under way. Whatever follows the
  // pages moves along.
  const place = useCallback((position: number) => {
    for (const listener of listeners.current) listener(position);
    const marker = markerRef.current;
    const triggers = listRef.current?.querySelectorAll<HTMLElement>(
      "[data-slot=tabs-trigger]",
    );
    if (!marker || !triggers || triggers.length < tabs.length) return;
    const i = Math.min(Math.max(Math.floor(position), 0), tabs.length - 2);
    const t = Math.min(Math.max(position - i, 0), 1);
    const a = triggers[i];
    const b = triggers[i + 1];
    const left = a.offsetLeft + (b.offsetLeft - a.offsetLeft) * t;
    const width = a.offsetWidth + (b.offsetWidth - a.offsetWidth) * t;
    marker.style.transform = `translateX(${left}px)`;
    marker.style.width = `${width}px`;
  }, []);

  const position = () => {
    const scroller = scrollerRef.current;
    if (!scroller || scroller.clientWidth === 0) return tabs.indexOf(tab);
    return scroller.scrollLeft / scroller.clientWidth;
  };

  useLayoutEffect(() => {
    place(position());
    const onResize = () => {
      // Keep the current page in view when the width changes.
      const scroller = scrollerRef.current;
      if (scroller) {
        scroller.scrollLeft = tabs.indexOf(tab) * scroller.clientWidth;
      }
      place(tabs.indexOf(tab));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  });

  useEffect(() => () => clearTimeout(settle.current), []);

  // The other page shows its top, so a page chosen while scrolled down a
  // long list starts at its top too.
  const toTop = () => {
    const list = listRef.current;
    if (list && list.getBoundingClientRect().top < 0) {
      window.scrollTo({ top: 0, behavior: motion() });
    }
  };

  const onScroll = () => {
    const at = position();
    place(at);
    sliding(true);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      sliding(false);
      const next = tabs[Math.round(position())] as Tab | undefined;
      if (next && next !== tab) {
        setTab(next);
        toTop();
      }
    }, SETTLE_MS);
  };

  const select = (value: Tab) => {
    // Marked before the tab changes, so the page leaving keeps its height
    // while it slides out.
    if (value !== tab) sliding(true);
    setTab(value);
    scrollerRef.current?.scrollTo({
      left: tabs.indexOf(value) * scrollerRef.current.clientWidth,
      behavior: motion(),
    });
  };

  return { listRef, markerRef, scrollerRef, onScroll, onSlide, select };
}
