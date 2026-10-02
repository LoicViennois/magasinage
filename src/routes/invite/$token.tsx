import { useEffect, useRef, useState } from "react";
import {
  createFileRoute,
  Link,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { FormMessage } from "#/components/app/form-message";
import { RoutePending } from "#/components/app/route-status";
import { Button } from "#/components/ui/button";
import { Field, FieldLabel } from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { AuthLayout } from "#/features/auth/auth-layout";
import { getAuthErrorMessage } from "#/features/auth/errors";
import { m } from "#/i18n";
import { authClient } from "#/lib/auth-client";
import { clearAuthTokenCache } from "#/lib/auth-token";
import { toast } from "#/components/ui/toast";
import { notifyError } from "#/lib/notify";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({ meta: [{ title: m.invite.title }] }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  // Captured once: queries must not read the clock themselves.
  const [now] = useState(() => Date.now());
  const preview = useQuery(api.invitations.preview, { token, now });
  const { isAuthenticated, isLoading } = useConvexAuth();
  const accept = useMutation(api.invitations.accept);
  const navigate = useNavigate();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [waitingForSession, setWaitingForSession] = useState(false);
  const accepting = useRef(false);

  const join = async (groupId: Id<"groups">) => {
    if (accepting.current) {
      return;
    }
    accepting.current = true;
    setPending(true);
    try {
      await accept({ token });
      await navigate({ to: "/groups/$groupId", params: { groupId } });
    } catch (error) {
      notifyError(error);
      accepting.current = false;
      setPending(false);
    }
  };

  // A new guest session reaches Convex asynchronously: accept the invite
  // once Convex sees the user as authenticated.
  useEffect(() => {
    if (waitingForSession && isAuthenticated && preview?.status === "valid") {
      setWaitingForSession(false);
      void join(preview.groupId);
    }
  });

  if (preview === undefined || isLoading) {
    return (
      <AuthLayout title={m.invite.title}>
        <RoutePending />
      </AuthLayout>
    );
  }

  if (preview.status === "invalid") {
    return (
      <AuthLayout title={m.invite.title}>
        <FormMessage message={{ tone: "error", text: m.invite.invalid }} />
      </AuthLayout>
    );
  }

  const joinAsGuest = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = guestName.trim();
    if (!name) {
      return;
    }
    setPending(true);
    const signIn = await authClient.signIn.anonymous();
    if (signIn.error) {
      toast.add({ title: getAuthErrorMessage(signIn.error), type: "error" });
      setPending(false);
      return;
    }
    await authClient.updateUser({ name });
    clearAuthTokenCache();
    await router.invalidate();
    setWaitingForSession(true);
  };

  const description = preview.alreadyMember
    ? m.invite.alreadyMember(preview.groupName)
    : m.invite.invitedTo(preview.groupName);

  if (isAuthenticated) {
    return (
      <AuthLayout title={m.invite.title} description={description}>
        {preview.alreadyMember ? (
          <Button
            className="w-full"
            onClick={() =>
              void navigate({
                to: "/groups/$groupId",
                params: { groupId: preview.groupId },
              })
            }
          >
            {m.invite.open}
          </Button>
        ) : (
          <Button
            className="w-full"
            disabled={pending}
            onClick={() => void join(preview.groupId)}
          >
            {m.invite.join}
          </Button>
        )}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={m.invite.title} description={description}>
      <div className="flex flex-col gap-4">
        <form
          onSubmit={(event) => void joinAsGuest(event)}
          className="flex flex-col gap-3"
        >
          <Field>
            <FieldLabel htmlFor="guest-name">{m.guest.nameLabel}</FieldLabel>
            <Input
              id="guest-name"
              value={guestName}
              onChange={(event) => setGuestName(event.target.value)}
              placeholder={m.guest.namePlaceholder}
              autoComplete="given-name"
              maxLength={60}
              required
            />
          </Field>
          <Button type="submit" disabled={pending || !guestName.trim()}>
            {m.guest.join}
          </Button>
        </form>
        <Link
          to="/login"
          search={{ redirect: `/invite/${token}` }}
          className="text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          {m.guest.haveAccount}
        </Link>
      </div>
    </AuthLayout>
  );
}
