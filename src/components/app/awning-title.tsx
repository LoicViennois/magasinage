import { createContext, use, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type AwningBackLink =
  | { to: "/" }
  | {
      to: "/groups/$groupId";
      params: { groupId: string };
      search?: { tab?: "list" | "expenses" | "stores" | "members" };
    };

type AwningTitleState = {
  title: string | null;
  backLink: AwningBackLink;
};

type AwningTitleContextValue = AwningTitleState & {
  setAwning: (state: AwningTitleState) => void;
};

const DEFAULT_BACK: AwningBackLink = { to: "/" };

const AwningTitleContext = createContext<AwningTitleContextValue | null>(null);

/** Lets a page put its own title on the awning, in place of the app name. */
export function AwningTitleProvider({ children }: { children: ReactNode }) {
  const [state, setAwning] = useState<AwningTitleState>({
    title: null,
    backLink: DEFAULT_BACK,
  });
  const value = useMemo(() => ({ ...state, setAwning }), [state]);
  return <AwningTitleContext value={value}>{children}</AwningTitleContext>;
}

/** The title a page put on the awning, if any. */
export function useAwningTitle() {
  return use(AwningTitleContext)?.title ?? null;
}

/** Where the awning's back arrow leads (home by default). */
export function useAwningBackLink(): AwningBackLink {
  return use(AwningTitleContext)?.backLink ?? DEFAULT_BACK;
}

/**
 * Shows `title` on the awning, with a way back (`backLink`, home by default),
 * while the calling page is open. `undefined` (still loading) keeps the app name.
 */
export function useSetAwningTitle(
  title: string | undefined,
  backLink?: AwningBackLink,
) {
  const setAwning = use(AwningTitleContext)?.setAwning;
  const backTo = backLink?.to;
  const backGroupId =
    backLink && backLink.to === "/groups/$groupId"
      ? backLink.params.groupId
      : undefined;
  const backTab =
    backLink && backLink.to === "/groups/$groupId"
      ? backLink.search?.tab
      : undefined;

  useEffect(() => {
    if (!setAwning || title === undefined) return;
    const resolvedBack: AwningBackLink =
      backTo === "/groups/$groupId" && backGroupId
        ? {
            to: "/groups/$groupId",
            params: { groupId: backGroupId },
            ...(backTab ? { search: { tab: backTab } } : {}),
          }
        : DEFAULT_BACK;
    setAwning({ title, backLink: resolvedBack });
    return () => setAwning({ title: null, backLink: DEFAULT_BACK });
  }, [setAwning, title, backTo, backGroupId, backTab]);
}
