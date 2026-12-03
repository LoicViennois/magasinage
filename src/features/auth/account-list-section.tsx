import { useMutation } from "convex/react";
import { UserX } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useSessionPaginatedQuery } from "#/features/offline/queries";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { ConfirmButton } from "#/features/groups/confirm-button";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";

const PAGE_SIZE = 20;

/**
 * Admin only: every account of the app, newest first. The backend redacts
 * emails. The admin can delete any account but their own.
 */
export function AccountListSection() {
  const { results, status, loadMore } = useSessionPaginatedQuery(
    api.users.listAccounts,
    {},
    { initialNumItems: PAGE_SIZE },
  );
  const deleteAccount = useMutation(api.users.deleteAccount);

  const onDelete = async (account: (typeof results)[number]) => {
    try {
      await deleteAccount({ userId: account._id });
      notifySuccess(m.accountList.deleted(account.name));
    } catch (error) {
      notifyError(error);
    }
  };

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
              <div className="flex shrink-0 items-center gap-1">
                <Badge variant="secondary">
                  {m.accountList.kinds[account.kind]}
                </Badge>
                {account.kind !== "admin" && (
                  <ConfirmButton
                    compact
                    label={m.accountList.delete(account.name)}
                    confirmLabel={m.accountList.deleteAction}
                    description={m.accountList.deleteConfirm(account.name)}
                    icon={<UserX aria-hidden="true" />}
                    onConfirm={() => void onDelete(account)}
                  />
                )}
              </div>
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
