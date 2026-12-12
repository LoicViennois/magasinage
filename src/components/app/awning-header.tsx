import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "#/components/ui/button";
import { appConfig } from "#/config";
import { m } from "#/i18n";
import { useAwningBackLink, useAwningTitle } from "./awning-title";

/**
 * The app's storefront: a striped awning with the shop's name on it.
 * `children` are the controls on its right (theme, account). A page can
 * put its own title there instead, with a way back (useSetAwningTitle).
 */
export function AwningHeader({ children }: { children?: ReactNode }) {
  const title = useAwningTitle();
  return (
    <header className="awning sticky top-0 z-20">
      <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4">
        {title === null ? <Wordmark /> : <PageTitle title={title} />}
        {children && (
          <div className="flex shrink-0 items-center gap-1">{children}</div>
        )}
      </div>
    </header>
  );
}

function PageTitle({ title }: { title: string }) {
  const backLink = useAwningBackLink();
  const backClassName = buttonVariants({
    variant: "awning",
    size: "icon",
    className: "-ml-2 shrink-0",
  });
  return (
    <div className="flex min-w-0 items-center gap-1">
      {backLink.to === "/groups/$groupId" ? (
        <Link
          to="/groups/$groupId"
          params={backLink.params}
          search={backLink.search}
          aria-label={m.common.back}
          className={backClassName}
        >
          <ArrowLeft aria-hidden="true" className="size-6" />
        </Link>
      ) : (
        <Link to="/" aria-label={m.common.back} className={backClassName}>
          <ArrowLeft aria-hidden="true" className="size-6" />
        </Link>
      )}
      {/* Trimmed to its capitals, so they sit in the middle of the bar,
          at the same height as the app name. The even padding gives the
          accents and descenders room inside the truncating box. */}
      <h1 className="-my-[0.3em] min-w-0 truncate py-[0.3em] lettering text-[1.85rem] leading-none [text-box:trim-both_cap_alphabetic]">
        {title}
      </h1>
    </div>
  );
}

function Wordmark() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2 rounded-lg pr-1 lettering text-[1.85rem] leading-none outline-none focus-visible:ring-3 focus-visible:ring-white/60"
    >
      <BagMark />
      {/* Trimmed to its capitals, so they sit in the middle of the bar. */}
      <span className="[text-box:trim-both_cap_alphabetic]">
        {appConfig.name}
      </span>
    </Link>
  );
}

/** The bag from the app icon, drawn white to sit on the awning. */
function BagMark() {
  return (
    <svg viewBox="80 70 352 352" className="size-8 shrink-0" aria-hidden="true">
      <path
        d="M188 188V154c0-37.6 30.4-68 68-68s68 30.4 68 68v34"
        fill="none"
        stroke="currentColor"
        strokeWidth="30"
        strokeLinecap="round"
      />
      <path
        d="M138 180h236c16 0 28.4 12.2 29.8 28.1l15.4 168c1.7 18.6-12.9 34.9-31.6 34.9H124.4c-18.7 0-33.3-16.3-31.6-34.9l15.4-168C109.6 192.2 122 180 138 180z"
        fill="currentColor"
      />
      <path
        d="M196 312l42 42 82-88"
        fill="none"
        stroke="var(--awning)"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
