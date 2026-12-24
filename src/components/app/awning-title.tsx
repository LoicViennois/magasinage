import { createContext, use, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

export type AwningBackLink =
  | { to: "/" }
  | {
      to: "/groups/$groupId";
      params: { groupId: string };
      search?: { tab?: "list" | "expenses" | "members"; organize?: true };
    };

/** What a page adds to its title. */
export type AwningTitleExtras = {
  /** Above the title, smaller: marks a secondary list, on a tinted awning. */
  over?: string;
  /** Makes the title a button, which opens a menu. */
  menu?: {
    /** What the button does, for screen readers. */
    hint: string;
    open: boolean;
    onOpen: () => void;
  };
};

type AwningTitleState = {
  title: string | null;
  extras?: AwningTitleExtras;
  /** `null` in a mode of the page, which its own action closes. */
  backLink: AwningBackLink | null;
};

type AwningTitleContextValue = AwningTitleState & {
  setAwning: (state: AwningTitleState) => void;
  /** Where the awning shows the page's own action. */
  actionSlot: HTMLElement | null;
  setActionSlot: (slot: HTMLElement | null) => void;
};

const DEFAULT_BACK: AwningBackLink = { to: "/" };

const AwningTitleContext = createContext<AwningTitleContextValue | null>(null);

/** Lets a page put its own title on the awning, in place of the app name. */
export function AwningTitleProvider({ children }: { children: ReactNode }) {
  const [state, setAwning] = useState<AwningTitleState>({
    title: null,
    backLink: DEFAULT_BACK,
  });
  const [actionSlot, setActionSlot] = useState<HTMLElement | null>(null);
  const value = useMemo(
    () => ({ ...state, setAwning, actionSlot, setActionSlot }),
    [state, actionSlot],
  );
  return <AwningTitleContext value={value}>{children}</AwningTitleContext>;
}

/** The title a page put on the awning, if any. */
export function useAwningTitle() {
  return use(AwningTitleContext)?.title ?? null;
}

/** What the page added to its title. */
export function useAwningTitleExtras(): AwningTitleExtras {
  return use(AwningTitleContext)?.extras ?? {};
}

/** Where the awning's back arrow leads (home by default), if it has one. */
export function useAwningBackLink(): AwningBackLink | null {
  const context = use(AwningTitleContext);
  return context ? context.backLink : DEFAULT_BACK;
}

/** The place on the awning for the page's own action (see `AwningAction`). */
export function AwningActionSlot() {
  const setActionSlot = use(AwningTitleContext)?.setActionSlot;
  return <div ref={setActionSlot} className="contents" />;
}

/** Shows a page's own action on the awning, before the app's controls. */
export function AwningAction({ children }: { children: ReactNode }) {
  const slot = use(AwningTitleContext)?.actionSlot;
  return slot ? createPortal(children, slot) : null;
}

/**
 * Shows `title` on the awning, with a way back (`backLink`, home by default),
 * while the calling page is open. `undefined` (still loading) keeps the app name.
 * A `null` back link is for a mode of the page: no way back and none of the
 * app's controls, only the page's `AwningAction` to close it.
 * `extras.menu.onOpen` must be stable.
 */
export function useSetAwningTitle(
  title: string | undefined,
  backLink?: AwningBackLink | null,
  extras: AwningTitleExtras = {},
) {
  const setAwning = use(AwningTitleContext)?.setAwning;
  const isMode = backLink === null;
  const backTo = backLink?.to;
  const backGroupId =
    backLink && backLink.to === "/groups/$groupId"
      ? backLink.params.groupId
      : undefined;
  const backTab =
    backLink && backLink.to === "/groups/$groupId"
      ? backLink.search?.tab
      : undefined;
  const backOrganize =
    backLink && backLink.to === "/groups/$groupId"
      ? backLink.search?.organize
      : undefined;

  const { over, menu } = extras;
  const { hint, open = false, onOpen } = menu ?? {};

  useEffect(() => {
    if (!setAwning || title === undefined) return;
    const resolvedBack: AwningBackLink =
      backTo === "/groups/$groupId" && backGroupId
        ? {
            to: "/groups/$groupId",
            params: { groupId: backGroupId },
            search: { tab: backTab, organize: backOrganize },
          }
        : DEFAULT_BACK;
    setAwning({
      title,
      backLink: isMode ? null : resolvedBack,
      extras: {
        over,
        menu: hint && onOpen ? { hint, open, onOpen } : undefined,
      },
    });
    return () => setAwning({ title: null, backLink: DEFAULT_BACK });
  }, [
    setAwning,
    title,
    isMode,
    backTo,
    backGroupId,
    backTab,
    backOrganize,
    over,
    hint,
    open,
    onOpen,
  ]);
}
