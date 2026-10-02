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
        render={
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full"
            aria-label={m.auth.accountMenu}
          />
        }
      >
        <Avatar>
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
