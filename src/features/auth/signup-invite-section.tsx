import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Copy, Link2, Trash2 } from "lucide-react";
import { api } from "#convex/_generated/api";
import {
  useIsLive,
  useSessionPaginatedQuery,
} from "#/features/offline/queries";
import { submitForm } from "#/components/form/submit-form";
import { TextField } from "#/components/form/text-field";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Spinner } from "#/components/ui/spinner";
import {
  InviteLinkActions,
  ShareIcon,
  copyLink,
  formatDate,
  shareLink,
} from "#/features/groups/invite-link-actions";
import { canShare } from "#/features/groups/share";
import { m } from "#/i18n";
import { notifyError } from "#/lib/notify";
import { MAX_NAME_LENGTH } from "./validation";

const PAGE_SIZE = 20;

type SignupLink = FunctionReturnType<
  typeof api.signupInvitations.list
>["page"][number];

const signupUrl = (token: string) =>
  `${window.location.origin}/signup/${token}`;

function validateLinkName({ value }: { value: string }) {
  const trimmed = value.trim();
  if (!trimmed) {
    return m.signupInvite.nameRequired;
  }
  if (trimmed.length > MAX_NAME_LENGTH) {
    return m.signupInvite.nameTooLong;
  }
  return undefined;
}

/**
 * Admin only: named, single-use links to create an account without joining
 * a group first, and the history of every link created.
 */
export function SignupInviteSection() {
  const [now] = useState(() => Date.now());
  const links = useSessionPaginatedQuery(
    api.signupInvitations.list,
    { now },
    { initialNumItems: PAGE_SIZE },
  );
  const live = useIsLive();
  const create = useMutation(api.signupInvitations.create);
  // The link just created, shown with its buttons until the page is left.
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const remove = useMutation(api.signupInvitations.remove);
  const created = links.results.find(
    (signupLink) =>
      signupLink.status === "pending" && signupLink.token === createdToken,
  );
  const createdUrl =
    created?.status === "pending" ? signupUrl(created.token) : undefined;

  const form = useForm({
    defaultValues: { name: "" },
    onSubmit: async ({ value }) => {
      try {
        const { token } = await create({ name: value.name.trim() });
        setCreatedToken(token);
        form.reset();
      } catch (error) {
        notifyError(error);
      }
    },
  });

  return (
    <section aria-labelledby="signup-invite-heading" className="space-y-3">
      <h2 id="signup-invite-heading" className="lettering text-2xl">
        {m.signupInvite.sectionTitle}
      </h2>
      <p className="text-sm text-muted-foreground">
        {m.signupInvite.sectionHint}
      </p>
      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => void submitForm(form, event)}
      >
        <form.Field name="name" validators={{ onSubmit: validateLinkName }}>
          {(field) => (
            <TextField
              field={field}
              label={m.signupInvite.nameLabel}
              description={m.signupInvite.nameHint}
              placeholder={m.signupInvite.namePlaceholder}
              autoComplete="off"
              maxLength={MAX_NAME_LENGTH}
              required
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button
              type="submit"
              variant="outline"
              disabled={!live || isSubmitting}
            >
              {isSubmitting ? (
                <Spinner aria-hidden="true" />
              ) : (
                <Link2 aria-hidden="true" />
              )}
              {m.signupInvite.create}
            </Button>
          )}
        </form.Subscribe>
      </form>
      {created && createdUrl && (
        <section
          aria-labelledby="signup-link-heading"
          className="space-y-3 rounded-3xl border-2 border-dashed border-input p-5"
        >
          <h3 id="signup-link-heading" className="lettering text-xl">
            {m.signupInvite.linkFor(created.name ?? m.signupInvite.unnamed)}
          </h3>
          <InviteLinkActions
            url={createdUrl}
            expiresAt={created.expiresAt}
            shareData={{
              title: m.signupInvite.shareTitle,
              text: m.signupInvite.shareText,
            }}
            deleteDescription={m.signupInvite.revokeConfirm}
            onDelete={() =>
              void remove({ invitationId: created._id }).catch(notifyError)
            }
          />
        </section>
      )}
      {links.results.length > 0 && (
        <div className="space-y-2 pt-2">
          <h3 id="signup-links-heading" className="lettering text-xl">
            {m.signupInvite.listTitle}
          </h3>
          <ul
            aria-labelledby="signup-links-heading"
            className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card"
          >
            {links.results.map((signupLink) => (
              <SignupLinkRow key={signupLink._id} link={signupLink} />
            ))}
          </ul>
          {links.status !== "Exhausted" && (
            <Button
              variant="ghost"
              size="sm"
              disabled={links.status !== "CanLoadMore"}
              onClick={() => links.loadMore(PAGE_SIZE)}
            >
              {links.status === "LoadingMore" && <Spinner aria-hidden="true" />}
              {m.signupInvite.loadMore}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function SignupLinkRow({ link }: { link: SignupLink }) {
  const remove = useMutation(api.signupInvitations.remove);
  const live = useIsLive();
  const name = link.name ?? m.signupInvite.unnamed;
  // The list only renders in the browser, after sign-in.
  const [shareable] = useState(canShare);
  const url = link.status === "pending" ? signupUrl(link.token) : undefined;

  return (
    <li className="flex items-center justify-between gap-3 py-3 pr-3 pl-5 text-sm">
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{name}</span>
          <Badge
            variant={
              link.status === "pending"
                ? "secondary"
                : link.status === "used"
                  ? "default"
                  : "outline"
            }
          >
            {m.signupInvite.status[link.status]}
          </Badge>
        </div>
        <p className="text-muted-foreground">
          {link.status === "pending" &&
            m.signupInvite.expires(formatDate(link.expiresAt))}
          {link.status === "expired" &&
            m.signupInvite.expired(formatDate(link.expiresAt))}
          {link.status === "used" &&
            m.signupInvite.usedBy(
              link.usedByName,
              link.usedAt === undefined ? undefined : formatDate(link.usedAt),
            )}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        {url && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={m.signupInvite.copyLink(name)}
            onClick={() => void copyLink(url)}
          >
            <Copy aria-hidden="true" />
          </Button>
        )}
        {url && shareable && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={m.signupInvite.shareLink(name)}
            onClick={() =>
              void shareLink({
                title: m.signupInvite.shareTitle,
                text: m.signupInvite.shareText,
                url,
              })
            }
          >
            <ShareIcon />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={
            link.status === "pending"
              ? m.signupInvite.revokeLink(name)
              : m.signupInvite.deleteLink(name)
          }
          disabled={!live}
          onClick={() =>
            void remove({ invitationId: link._id }).catch(notifyError)
          }
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
