import { convexQuery } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import { api } from "#convex/_generated/api";

/**
 * Whether the app still needs its first (admin) account. Usable in route
 * guards on the server and the client.
 */
export async function needsAdmin(queryClient: QueryClient) {
  const status = await queryClient.ensureQueryData(
    convexQuery(api.users.setupStatus, {}),
  );
  return status.needsAdmin;
}
