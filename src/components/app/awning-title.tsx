import { createContext, use, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

type AwningTitle = {
  title: string | null;
  setTitle: (t: string | null) => void;
};

const AwningTitleContext = createContext<AwningTitle | null>(null);

/** Lets a page put its own title on the awning, in place of the app name. */
export function AwningTitleProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState<string | null>(null);
  const value = useMemo(() => ({ title, setTitle }), [title]);
  return <AwningTitleContext value={value}>{children}</AwningTitleContext>;
}

/** The title a page put on the awning, if any. */
export function useAwningTitle() {
  return use(AwningTitleContext)?.title ?? null;
}

/**
 * Shows `title` on the awning, with a way back home, while the calling
 * page is open. `undefined` (still loading) keeps the app name.
 */
export function useSetAwningTitle(title: string | undefined) {
  const setTitle = use(AwningTitleContext)?.setTitle;
  useEffect(() => {
    if (!setTitle || title === undefined) return;
    setTitle(title);
    return () => setTitle(null);
  }, [setTitle, title]);
}
