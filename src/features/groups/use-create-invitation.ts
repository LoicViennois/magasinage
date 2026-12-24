import { useIsMutating, useMutation } from "@tanstack/react-query";
import { useConvex } from "convex/react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { useIsLive } from "#/features/offline/queries";
import { notifyError } from "#/lib/notify";

/**
 * Creates the group's invite link, for the two buttons that do. `disabled`
 * while the server is out of reach (OFF-001), and while a link is being
 * created, from either button and whatever tab was opened since: asking again
 * would only queue one more.
 */
export function useCreateInvitation(groupId: Id<"groups">) {
  const convex = useConvex();
  const live = useIsLive();
  const mutationKey = ["invitations.create", groupId];
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: () => convex.mutation(api.invitations.create, { groupId }),
    // Convex knows better than the browser whether there is network.
    networkMode: "always",
    onError: notifyError,
  });
  const creating = useIsMutating({ mutationKey }) > 0;
  return { create: () => mutate(), disabled: !live || creating };
}
