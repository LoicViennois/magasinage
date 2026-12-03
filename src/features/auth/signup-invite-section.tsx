import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Copy, Link2, Trash2 } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useSessionPaginatedQuery } from "#/features/offline/queries";
import { submitForm } from "#/components/form/submit-form";
import { TextField } from "#/components/form/text-field";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Spinner } from "#/components/ui/spinner";
import { locale, m } from "#/i18n";
import { notifyError, notifySuccess } from "#/lib/notify";
import { MAX_NAME_LENGTH } from "./validation";

const PAGE_SIZE = 20;

type SignupLink = FunctionReturnType<
  typeof api.signupInvitations.list
>["page"][number];

const signupUrl = (token: string) =>
  `${window.location.origin}/signup/${token}`;

const formatDate = (timestamp: number) =>
  new Date(timestamp).toLocaleDateString(locale, {
    day: "numeric",
    month: "long",
  });

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    notifySuccess(m.groups.copied);
  } catch (error) {
    notifyError(error);
  }
}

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
  const create = useMutation(api.signupInvitations.create);
  const [link, setLink] = useState<string | null>(null);

  const form = useForm({
    defaultValues: { name: "" },
    onSubmit: async ({ value }) => {
      try {
        const { token } = await create({ name: value.name.trim() });
        setLink(signupUrl(token));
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
            <Button type="submit" variant="outline" disabled={isSubmitting}>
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
      {link && (
        <div className="flex gap-2">
          <Label htmlFor="signup-link" className="sr-only">
            {m.signupInvite.linkLabel}
          </Label>
          <Input
            id="signup-link"
            readOnly
            value={link}
            onFocus={(event) => event.target.select()}
          />
          <Button variant="outline" onClick={() => void copyToClipboard(link)}>
            <Copy aria-hidden="true" />
            {m.groups.copy}
          </Button>
        </div>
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
  const name = link.name ?? m.signupInvite.unnamed;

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
        {link.status === "pending" && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={m.signupInvite.copyLink(name)}
            onClick={() => void copyToClipboard(signupUrl(link.token))}
          >
            <Copy aria-hidden="true" />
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
