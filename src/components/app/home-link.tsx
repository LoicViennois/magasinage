import { buttonVariants } from "#/components/ui/button";
import { m } from "#/i18n";

const homeUrl = "https://www.loicviennois.com/";

/**
 * Link back to loicviennois.com, the hub of all the author's projects, as
 * on every one of them. The mark is the home page's logo (a gravity-assist
 * flyby): the flown leg follows the other bar icons, the planet and the
 * planned leg take this app's accent.
 */
export function HomeLink() {
  return (
    <a
      href={homeUrl}
      aria-label={m.shell.moreProjects}
      title={m.shell.moreProjects}
      className={buttonVariants({ variant: "awning", size: "icon" })}
    >
      <svg viewBox="3 1.5 26 29" aria-hidden="true" className="size-6">
        <circle cx="15.66" cy="20.3" r="4.8" className="fill-awning-accent" />
        <g
          fill="none"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path
            d="M9.92 2L6.95 20.77A7.2 7.2 0 0 0 8.59 26.58"
            stroke="currentColor"
          />
          <path
            d="M8.59 26.58A7.2 7.2 0 0 0 14.06 29.1L25.06 29.1"
            strokeDasharray="0.01 4"
            className="stroke-awning-accent"
          />
        </g>
      </svg>
    </a>
  );
}
