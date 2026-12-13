import { useEffect, useRef } from "react";
import { useParams } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { useCachedQuery, useIsLive } from "#/features/offline/queries";
import { notifyError } from "#/lib/notify";

/**
 * The group of the page shown (any page under /groups/:groupId), or
 * undefined elsewhere and while it loads. The members' colors are completed
 * here, once, for groups that existed before colors did (GRP-010).
 */
export function useCurrentGroup() {
  const { groupId } = useParams({ strict: false });
  const group = useCachedQuery(
    api.groups.get,
    groupId ? { groupId: groupId as Id<"groups"> } : "skip",
  );
  const live = useIsLive();
  const ensureMemberColors = useMutation(api.groups.ensureMemberColors);
  const completed = useRef<string>(undefined);
  const missingColors = group?.members.some(
    (member) => member.color === undefined,
  );
  const id = group?._id;
  useEffect(() => {
    if (!live || !id || !missingColors || completed.current === id) {
      return;
    }
    completed.current = id;
    ensureMemberColors({ groupId: id }).catch((error: unknown) => {
      completed.current = undefined;
      notifyError(error);
    });
  }, [live, id, missingColors, ensureMemberColors]);
  return group;
}
