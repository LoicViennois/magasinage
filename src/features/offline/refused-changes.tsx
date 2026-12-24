import { TriangleAlert } from "lucide-react";
import { Button } from "#/components/ui/button";
import { m } from "#/i18n";
import { getRefusalMessage } from "#/lib/errors";
import { useOutboxStatus } from "./use-outbox";

/**
 * The changes the server refused, and why, until the member closes the
 * message: a change can be refused long after it was made (spec OFF-005).
 */
export function RefusedChanges() {
  const { refused, dismissRefused } = useOutboxStatus();
  if (refused.length === 0) {
    return null;
  }
  return (
    <section
      role="alert"
      aria-labelledby="refused-changes"
      className="mb-6 flex flex-col gap-3 rounded-3xl border border-destructive bg-card px-4 py-3"
    >
      <h2
        id="refused-changes"
        className="flex items-start gap-2 font-semibold text-destructive"
      >
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        {m.offline.refusedTitle(refused.length)}
      </h2>
      <ul className="flex flex-col gap-2 text-sm">
        {refused.map((refusal) => (
          <li key={refusal.id}>
            <span className="block font-medium break-words">
              {refusal.title}
            </span>
            <span className="block text-muted-foreground">
              {getRefusalMessage(refusal)}
            </span>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        onClick={dismissRefused}
      >
        {m.offline.dismiss}
      </Button>
    </section>
  );
}
