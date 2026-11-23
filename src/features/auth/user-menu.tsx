import { useQuery } from "convex/react";
import { Link } from "@tanstack/react-router";
import { LogOut, UserRound } from "lucide-react";
import { api } from "#convex/_generated/api";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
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
import { commitSha, commitUrl, shortSha } from "#/lib/build-info";
import { useSignOut } from "./use-sign-out";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return letters.toUpperCase();
}

export function UserMenu() {
  const me = useQuery(api.users.me);
  const signOut = useSignOut();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="rounded-full" />}
      >
        <span className="sr-only">{m.auth.accountMenu}</span>
        <Avatar aria-hidden="true">
          {me?.image && <AvatarImage src={me.image} alt="" />}
          <AvatarFallback>{me ? initials(me.name) : ""}</AvatarFallback>
        </Avatar>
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
              href={commitUrl}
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
