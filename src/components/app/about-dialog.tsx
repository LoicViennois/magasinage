import { Coffee, Info, MessageCircle } from "lucide-react";
import { BagMark } from "#/components/app/awning-header";
import { buttonVariants } from "#/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "#/components/ui/dialog";
import { appConfig } from "#/config";
import { m } from "#/i18n";
import {
  CONTACT_EMAIL,
  REPO_URL,
  SPONSOR_URL,
  commitSha,
  commitUrl,
  shortSha,
} from "#/lib/build-info";

const contactHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  `[${appConfig.name}] Hello`,
)}`;

/**
 * The "About" button and its dialog, as on the other loicviennois.com apps:
 * build, copyright, feedback, sponsoring and license.
 */
export function AboutDialog() {
  return (
    <Dialog>
      <DialogTrigger
        aria-label={m.about.title}
        title={m.about.title}
        className={buttonVariants({ variant: "ghost", size: "icon" })}
      >
        <Info aria-hidden="true" className="size-5" />
      </DialogTrigger>
      <DialogContent className="gap-4 rounded-3xl sm:max-w-xl">
        <DialogTitle className="lettering text-2xl font-bold">
          {m.about.title}
        </DialogTitle>
        <div className="space-y-4 leading-relaxed [&_a]:font-semibold [&_a]:whitespace-nowrap [&_a]:text-foreground [&_a]:underline [&_a]:decoration-primary [&_a]:decoration-2 [&_a]:underline-offset-2">
          <div className="flex items-center gap-3">
            <BagMark className="size-10" />
            <p>
              <span className="font-bold">{appConfig.name}</span>,{" "}
              {m.about.build}{" "}
              <a
                href={commitUrl}
                title={commitSha}
                target="_blank"
                rel="noopener"
                data-testid="commit-link"
                className="font-digits"
              >
                {shortSha}
              </a>
              <br />
              <span className="text-muted-foreground">
                {m.about.copyright}{" "}
                <a
                  href="https://www.loicviennois.com/"
                  target="_blank"
                  rel="noopener"
                >
                  Loïc Viennois
                </a>
              </span>
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <section className="rounded-2xl bg-tint p-4">
              <h3 className="mb-1 flex items-center gap-2 font-bold">
                <MessageCircle className="size-4" aria-hidden="true" />
                {m.about.feedback}
              </h3>
              <ul className="space-y-1 text-muted-foreground">
                <li>
                  {m.about.bugOrIdea}
                  <br />
                  <a
                    href={`${REPO_URL}/issues/new`}
                    target="_blank"
                    rel="noopener"
                  >
                    {m.about.openIssue}
                  </a>
                </li>
                <li>
                  {m.about.sayHi}
                  <br />
                  <a href={contactHref}>{CONTACT_EMAIL}</a>
                </li>
              </ul>
            </section>
            <section className="rounded-2xl bg-tint p-4">
              <h3 className="mb-1 flex items-center gap-2 font-bold">
                <Coffee className="size-4" aria-hidden="true" />
                {m.about.coffee}
              </h3>
              <p className="text-muted-foreground">
                {m.about.free}
                <br />
                <a href={SPONSOR_URL} target="_blank" rel="noopener">
                  {m.about.sponsor}
                </a>
              </p>
            </section>
          </div>
          <p className="border-t border-line pt-4 text-xs text-muted-foreground">
            {m.about.licenseBefore}
            <a
              href={`${REPO_URL}/blob/main/LICENSE`}
              target="_blank"
              rel="noopener"
            >
              {m.about.license}
            </a>
            {m.about.licenseAfter}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
