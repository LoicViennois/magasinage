import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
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
          onPointerDown={pages.onPointerDown}
          onPointerMove={pages.onPointerMove}
          onPointerUp={pages.onPointerUp}
          onPointerCancel={pages.onPointerUp}
          // The app moves the pages sideways (see `useSwipePages`); the
          // browser only scrolls the screen up and down.
          className="relative -mx-4 flex touch-pan-y items-start overflow-hidden"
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
                "min-h-[60svh] w-full flex-none px-4 pt-5",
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

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** How far the finger must go before the gesture counts as a swipe. */
const SLOP_PX = 8;
/** How far back the finger's speed is measured, when it lets go. */
const FLICK_WINDOW_MS = 80;
/** A finger faster than this (pages per ms) turns the page, however short. */
const FLICK_SPEED = 0.0006;
/** The glide to rest: never slower than this, never faster than that. */
const GLIDE_MAX_MS = 260;
const GLIDE_MIN_MS = 140;
/** Past the first or last page, the pages follow the finger this much. */
const EDGE_RESISTANCE = 0.3;

/**
 * Where a glide of `t` (0 to 1) stands, starting at speed `s` (in distances
 * per glide) and coming to rest smoothly: a cubic that keeps the finger's
 * speed at the start and ends without a jolt.
 */
function glideCurve(t: number, s: number) {
  return s * t + (3 - 2 * s) * t * t + (s - 2) * t * t * t;
}

/** Each page's offset when the pages stand at `position`. */
function offset(position: number) {
  return `translateX(${(-position * 100).toFixed(3)}%)`;
}

type Glide = {
  from: number;
  to: number;
  start: number;
  duration: number;
  began: number;
  frame: number;
  animations: Array<Animation>;
};

/**
 * Drives the side-by-side pages. The app moves them itself, with a
 * transform: the browser scrolls the screen up and down only, so it adds no
 * fling or snap of its own. The pages follow a sideways finger, then glide
 * to the page it was heading for, which becomes the current tab. Choosing a
 * tab glides to its page. The marker under the tabs, and whatever follows
 * the pages (`onSlide`), move along.
 */
function useSwipePages(tab: Tab, setTab: (tab: Tab) => void) {
  const listRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const listeners = useRef(new Set<(position: number) => void>());
  // Where the pages stand: 0 on the first page, 1 on the second, and in
  // between while they move.
  const at = useRef(tabs.indexOf(tab));
  const glide = useRef<Glide>(undefined);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    from: number;
    swiping: boolean;
    trail: Array<{ x: number; time: number }>;
  }>(undefined);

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

  /** Puts the pages, the marker and what follows them at `position`. */
  const moveTo = useCallback(
    (position: number) => {
      at.current = position;
      const scroller = scrollerRef.current;
      if (scroller) {
        for (const page of Array.from(scroller.children)) {
          (page as HTMLElement).style.transform = offset(position);
        }
      }
      place(position);
    },
    [place],
  );

  // Where a glide under way stands now, and stops it there.
  const stopGlide = () => {
    const g = glide.current;
    if (!g) return;
    glide.current = undefined;
    cancelAnimationFrame(g.frame);
    const t = Math.min((performance.now() - g.began) / g.duration, 1);
    for (const a of g.animations) a.cancel();
    moveTo(g.from + (g.to - g.from) * glideCurve(t, g.start));
  };

  useLayoutEffect(() => {
    if (!glide.current && !drag.current?.swiping) moveTo(at.current);
    // The marker follows the tabs' new sizes; the pages move in percents.
    const onResize = () => place(at.current);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  });

  useEffect(
    () => () => {
      const g = glide.current;
      if (g) cancelAnimationFrame(g.frame);
    },
    [],
  );

  // The other page shows its top, so a page chosen while scrolled down a
  // long list starts at its top too.
  const toTop = () => {
    const list = listRef.current;
    if (list && list.getBoundingClientRect().top < 0) {
      window.scrollTo({
        top: 0,
        behavior: reducedMotion() ? "instant" : "smooth",
      });
    }
  };

  // The pages are at rest: the page shown becomes the current tab.
  const settle = (current: Tab) => {
    const next = tabs[Math.round(at.current)] as Tab | undefined;
    if (next && next !== current) {
      // The page shown becomes current before the pages stop sliding, or
      // it would lose its height for a moment, and the screen jump.
      flushSync(() => setTab(next));
      toTop();
    }
    sliding(false);
  };

  // Glides the pages to `to`, carried on at `speed` (pages per ms).
  const glideTo = (to: number, speed: number, current: Tab) => {
    stopGlide();
    const scroller = scrollerRef.current;
    const from = at.current;
    const distance = to - from;
    if (!scroller || Math.abs(distance) < 0.001 || reducedMotion()) {
      moveTo(to);
      settle(current);
      return;
    }
    sliding(true);
    // The finger's speed, if it goes the right way, sets the pace.
    const along = Math.sign(distance) === Math.sign(speed) ? speed : 0;
    const duration = Math.min(
      Math.max(
        along === 0 ? GLIDE_MAX_MS : (2 * Math.abs(distance)) / Math.abs(along),
        GLIDE_MIN_MS,
      ),
      GLIDE_MAX_MS,
    );
    const start = Math.min(Math.max((along * duration) / distance, 0), 3);
    const points = Array.from({ length: 21 }, (_, i) =>
      glideCurve(i / 20, start).toFixed(4),
    );
    const easing = CSS.supports("transition-timing-function", "linear(0, 1)")
      ? `linear(${points.join(", ")})`
      : "ease-out";
    // The pages' own transform rests on the target; the animation, run by
    // the browser off the main thread, carries them there.
    at.current = to;
    const animations = Array.from(scroller.children, (page) => {
      (page as HTMLElement).style.transform = offset(to);
      return page.animate(
        [{ transform: offset(from) }, { transform: offset(to) }],
        { duration, easing },
      );
    });
    const g: Glide = {
      from,
      to,
      start,
      duration,
      began: performance.now(),
      frame: 0,
      animations,
    };
    glide.current = g;
    // The marker and the round button follow along.
    const step = (now: number) => {
      if (glide.current !== g) return;
      const t = Math.min((now - g.began) / duration, 1);
      place(from + distance * glideCurve(t, start));
      if (t < 1) g.frame = requestAnimationFrame(step);
    };
    g.frame = requestAnimationFrame(step);
    void Promise.all(animations.map((a) => a.finished)).then(
      () => {
        if (glide.current !== g) return;
        glide.current = undefined;
        cancelAnimationFrame(g.frame);
        moveTo(to);
        settle(current);
      },
      () => undefined,
    );
  };

  const onPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    // A mouse selects text; a handle that reorders the list keeps its drag.
    if (event.pointerType === "mouse" || drag.current) return;
    if (
      (event.target as Element).closest('[aria-roledescription="sortable"]')
    ) {
      return;
    }
    // A finger on gliding pages catches them where they are.
    stopGlide();
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      from: at.current,
      swiping: false,
      trail: [],
    };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const scroller = scrollerRef.current;
    if (!d || d.id !== event.pointerId || !scroller) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.swiping) {
      if (Math.abs(dx) < SLOP_PX && Math.abs(dy) < SLOP_PX) return;
      // Mostly up or down: the screen scrolls, the pages stay.
      if (Math.abs(dy) >= Math.abs(dx)) {
        drag.current = undefined;
        return;
      }
      d.swiping = true;
      d.x = event.clientX;
      scroller.setPointerCapture(event.pointerId);
      sliding(true);
    }
    const width = scroller.clientWidth || 1;
    let position = d.from - (event.clientX - d.x) / width;
    const last = tabs.length - 1;
    if (position < 0) position *= EDGE_RESISTANCE;
    if (position > last) position = last + (position - last) * EDGE_RESISTANCE;
    moveTo(position);
    const now = performance.now();
    d.trail.push({ x: event.clientX, time: now });
    while (d.trail.length > 2 && now - d.trail[0].time > FLICK_WINDOW_MS) {
      d.trail.shift();
    }
  };

  // The finger lets go: the pages glide to the page it was heading for. A
  // quick flick turns the page even when short.
  const onPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = undefined;
    if (!d.swiping) return;
    const width = scrollerRef.current?.clientWidth || 1;
    const first = d.trail[0] as (typeof d.trail)[number] | undefined;
    const last = d.trail.at(-1);
    const elapsed = first && last ? last.time - first.time : 0;
    const speed =
      event.type === "pointerup" &&
      first &&
      last &&
      elapsed > 0 &&
      performance.now() - last.time < 100
        ? -(last.x - first.x) / width / elapsed
        : 0;
    const from = at.current;
    const base = Math.floor(from);
    const to = Math.min(
      Math.max(
        Math.abs(speed) > FLICK_SPEED
          ? speed > 0
            ? base + 1
            : base
          : Math.round(from),
        0,
      ),
      tabs.length - 1,
    );
    glideTo(to, speed, tab);
  };

  const select = (value: Tab) => {
    // Marked before the tab changes, so the page leaving keeps its height
    // while it slides out.
    if (value !== tab) sliding(true);
    setTab(value);
    glideTo(tabs.indexOf(value), 0, value);
  };

  return {
    listRef,
    markerRef,
    scrollerRef,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onSlide,
    select,
  };
}
