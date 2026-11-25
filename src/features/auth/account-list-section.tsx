import { usePaginatedQuery } from "convex/react";
import { api } from "#convex/_generated/api";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { locale, m } from "#/i18n";

const PAGE_SIZE = 20;

/**
 * Admin only: every account of the app, newest first. The backend redacts
 * emails.
 */
export function AccountListSection() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.users.listAccounts,
    {},
    { initialNumItems: PAGE_SIZE },
  );

  const formatDate = (timestamp: number) =>
    new Date(timestamp).toLocaleDateString(locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  return (
    <section aria-labelledby="account-list-heading" className="space-y-3">
      <h2 id="account-list-heading" className="lettering text-2xl">
        {m.accountList.sectionTitle}
      </h2>
      {results.length > 0 && (
        <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
          {results.map((account) => (
            <li
              key={account._id}
              className="flex items-start justify-between gap-3 px-5 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{account.name}</p>
                <p className="truncate text-muted-foreground">
                  {account.email ?? m.accountList.noEmail}
                </p>
                <p className="text-xs text-muted-foreground">
                  {m.accountList.createdOn(formatDate(account._creationTime))}
                </p>
              </div>
              <Badge variant="secondary">
                {m.accountList.kinds[account.kind]}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {status === "CanLoadMore" && (
        <Button variant="outline" onClick={() => loadMore(PAGE_SIZE)}>
          {m.accountList.loadMore}
        </Button>
      )}
    </section>
  );
}
