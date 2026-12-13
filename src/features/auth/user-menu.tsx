import { Link } from "@tanstack/react-router";
import { LogOut, UserRound } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useCurrentGroup } from "#/features/groups/current-group";
import { useCachedQuery } from "#/features/offline/queries";
import { PersonAvatar } from "#/components/app/person-avatar";
import { Avatar, AvatarFallback } from "#/components/ui/avatar";
import { Button } from "#/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { m } from "#/i18n";
import { commitSha, historyUrl, shortSha } from "#/lib/build-info";
import { useSignOut } from "./use-sign-out";

export function UserMenu() {
  const me = useCachedQuery(api.users.me);
  // On a group's pages, the avatar shows my color in that group.
  const group = useCurrentGroup();
  const color = group?.members.find(
    (member) => member.userId === me?._id,
  )?.color;
  const signOut = useSignOut();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" />}>
        <span className="sr-only">{m.auth.accountMenu}</span>
        <span aria-hidden="true">
          {me ? (
            <PersonAvatar
              name={me.name}
              image={me.image}
              color={color}
              className="ring-2 ring-white/70"
            />
          ) : (
            <Avatar>
              <AvatarFallback className="bg-citron" />
            </Avatar>
          )}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        {me && (
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <span className="block truncate font-medium text-foreground">
                {me.name}
              </span>
              <span className="block truncate text-xs font-normal">
                {me.kind === "guest" ? m.guest.badge : me.email}
              </span>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link to="/account" />}>
          <UserRound aria-hidden="true" />
          {me?.kind === "guest" ? m.guest.createAccount : m.auth.account}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void signOut()}>
          <LogOut aria-hidden="true" />
          {m.auth.signOut}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {/* The running build, to know which code is online. */}
        <DropdownMenuItem
          render={
            <a
              href={historyUrl}
              title={commitSha}
              target="_blank"
              rel="noopener"
            />
          }
          className="text-xs text-muted-foreground"
        >
          {m.shell.build} <span className="font-mono">{shortSha}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
