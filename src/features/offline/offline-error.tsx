import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { RouteError } from "#/components/app/route-status";
import { Button } from "#/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "#/components/ui/empty";
import { m } from "#/i18n";

/** No network, and no session known on this device to open the app with. */
export class OfflineError extends Error {
  constructor() {
    super("Offline, and no session saved on this device");
    this.name = "OfflineError";
  }
}

/**
 * The signed-in pages' error page: like the offline page of the service
 * worker (spec UI-007) when the network is missing, which retries by
 * itself when it is back.
 */
export function OfflineAwareError(props: ErrorComponentProps) {
  return props.error instanceof OfflineError ? (
    <OfflinePage />
  ) : (
    <RouteError {...props} />
  );
}

function OfflinePage() {
  const router = useRouter();
  useEffect(() => {
    const retry = () => void router.invalidate();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [router]);

  return (
    <main className="flex min-h-[60svh] items-center justify-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{m.offline.title}</h1>
          </EmptyTitle>
          <EmptyDescription>{m.offline.description}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={() => void router.invalidate()}>
            {m.common.retry}
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
