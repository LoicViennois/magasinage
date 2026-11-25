import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { RoutePending } from "#/components/app/route-status";
import { buttonVariants } from "#/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { MembersPanel } from "#/features/groups/members-panel";
import { ItemList } from "#/features/items/item-list";
import { m } from "#/i18n";

export const Route = createFileRoute("/_authed/groups/$groupId")({
  component: GroupPage,
});

function GroupPage() {
  const groupId = Route.useParams().groupId as Id<"groups">;
  // Throws NOT_FOUND for non-members; the route error component shows it.
  const group = useQuery(api.groups.get, { groupId });

  if (group === undefined) {
    return <RoutePending />;
  }

  return (
    <div className="flex flex-col gap-7">
      <div className="flex items-start gap-2">
        <Link
          to="/"
          aria-label={m.common.back}
          className={buttonVariants({
            variant: "ghost",
            size: "icon",
            className: "-ml-2 shrink-0",
          })}
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>
        <h1 className="min-w-0 lettering text-4xl leading-none break-words">
          {group.name}
        </h1>
      </div>
      <Tabs defaultValue="list" className="gap-0">
        <TabsList variant="marker">
          <TabsTrigger value="list">{m.groups.listTab}</TabsTrigger>
          <TabsTrigger value="members">{m.groups.membersTab}</TabsTrigger>
        </TabsList>
        <TabsContent value="list" className="pt-6">
          <ItemList groupId={group._id} />
        </TabsContent>
        <TabsContent value="members" className="pt-6">
          <MembersPanel group={group} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
