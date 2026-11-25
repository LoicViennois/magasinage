import { Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { ChevronRight, Users } from "lucide-react";
import { api } from "#convex/_generated/api";
import { RoutePending } from "#/components/app/route-status";
import { Badge } from "#/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty";
import { m } from "#/i18n";

export function GroupList() {
  const groups = useQuery(api.groups.list);

  if (groups === undefined) {
    return <RoutePending />;
  }

  if (groups.length === 0) {
    return (
      <Empty className="border-2">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Users aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>{m.groups.empty}</EmptyTitle>
          <EmptyDescription>{m.groups.emptyHint}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
      {groups.map((group) => (
        <li key={group._id}>
          <Link
            to="/groups/$groupId"
            params={{ groupId: group._id }}
            className="flex items-center justify-between gap-3 py-4 pr-4 pl-5 outline-none hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <span className="truncate lettering text-[1.375rem] leading-tight">
              {group.name}
            </span>
            <span className="flex shrink-0 items-center gap-3">
              {group.role === "owner" && (
                <Badge variant="sticker">{m.groups.owner}</Badge>
              )}
              <ChevronRight
                className="size-5 text-muted-foreground"
                aria-hidden="true"
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
