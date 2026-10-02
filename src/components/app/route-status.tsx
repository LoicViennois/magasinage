import { Link, useRouter } from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { Button, buttonVariants } from "#/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "#/components/ui/empty";
import { Spinner } from "#/components/ui/spinner";
import { m } from "#/i18n";
import { getErrorMessage } from "#/lib/errors";

export function RouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="flex min-h-[60svh] items-center justify-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{m.errors.pageTitle}</h1>
          </EmptyTitle>
          <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button onClick={() => void router.invalidate()}>
            {m.common.retry}
          </Button>
          <Link to="/" className={buttonVariants({ variant: "outline" })}>
            {m.common.goHome}
          </Link>
        </EmptyContent>
      </Empty>
    </main>
  );
}

export function RouteNotFound() {
  return (
    <main className="flex min-h-[60svh] items-center justify-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <h1>{m.errors.notFoundTitle}</h1>
          </EmptyTitle>
          <EmptyDescription>{m.errors.notFoundDescription}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link to="/" className={buttonVariants()}>
            {m.common.goHome}
          </Link>
        </EmptyContent>
      </Empty>
    </main>
  );
}

export function RoutePending() {
  return (
    <div
      className="flex min-h-[40svh] items-center justify-center"
      role="status"
    >
      <Spinner aria-hidden="true" className="size-6" />
      <span className="sr-only">{m.common.loading}</span>
    </div>
  );
}
