import { cn } from "#/lib/utils";
import { useId } from "react";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronDown, MapPin } from "lucide-react";
import { buttonVariants } from "#/components/ui/button";
import { appConfig } from "#/config";
import { m } from "#/i18n";
import {
  AwningActionSlot,
  useAwningBackLink,
  useAwningTitle,
  useAwningTitleExtras,
} from "./awning-title";

/**
 * The app's top bar, like the other loicviennois.com apps: logo and name on
 * frosted glass. `children` are the controls on its right. A page can put its own title
 * there instead, with a way back (useSetAwningTitle), and its own action before
 * the controls (AwningAction).
 */
export function AwningHeader({ children }: { children?: ReactNode }) {
  const title = useAwningTitle();
  const isMode = useAwningBackLink() === null;
  const { over } = useAwningTitleExtras();
  return (
    <header
      className={cn(
        "app-bar sticky top-0 z-20",
        over !== undefined && "app-bar-secondary",
      )}
    >
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4">
        {title === null ? <Wordmark /> : <PageTitle title={title} />}
        {children && (
          <div className="flex shrink-0 items-center sm:gap-1">
            <AwningActionSlot />
            {!isMode && children}
          </div>
        )}
      </div>
    </header>
  );
}

function PageTitle({ title }: { title: string }) {
  const backLink = useAwningBackLink();
  const { over, menu } = useAwningTitleExtras();
  const hintId = useId();
  const backClassName = buttonVariants({
    variant: "ghost",
    size: "icon",
    className: "-ml-2 shrink-0",
  });
  return (
    <div className="flex min-w-0 items-center gap-1">
      {backLink === null ? null : backLink.to === "/groups/$groupId" ? (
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
      <div className="min-w-0">
        {over !== undefined && (
          <p className="flex items-center gap-1 text-xs leading-tight text-muted-foreground">
            <MapPin aria-hidden="true" className="size-3 shrink-0" />
            <span className="truncate">{over}</span>
          </p>
        )}
        <h1 className="flex min-w-0 lettering text-lg leading-none sm:text-xl">
          {menu ? (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={menu.open}
              aria-describedby={hintId}
              onClick={menu.onOpen}
              // Taller than the text, for the finger, without moving it.
              className="-my-2.5 flex min-w-0 cursor-pointer items-center gap-1 rounded-lg py-2.5 pr-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <TitleText>{title}</TitleText>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
            </button>
          ) : (
            <TitleText>{title}</TitleText>
          )}
        </h1>
        {menu && (
          <span id={hintId} hidden>
            {menu.hint}
          </span>
        )}
      </div>
    </div>
  );
}

/** The even padding gives the accents and descenders room inside the box. */
function TitleText({ children }: { children: string }) {
  return (
    <span className="-my-[0.3em] min-w-0 truncate py-[0.3em]">{children}</span>
  );
}

function Wordmark() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2.5 rounded-lg pr-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <BagMark />
      <span className="lettering text-lg leading-none sm:text-xl">
        {appConfig.name}
      </span>
    </Link>
  );
}

/** The bag from the app icon, in the app's accent. */
export function BagMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg
      viewBox="80 70 352 352"
      className={cn("shrink-0 text-primary", className)}
      aria-hidden="true"
    >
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
        stroke="var(--primary-foreground)"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
