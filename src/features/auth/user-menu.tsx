import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { LogOut, UserRound } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useCurrentGroup } from "#/features/groups/current-group";
import { useCachedQuery } from "#/features/offline/queries";
import { useOutboxStatus } from "#/features/offline/use-outbox";
import { PersonAvatar } from "#/components/app/person-avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "#/components/ui/alert-dialog";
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
import { useSignOut } from "./use-sign-out";

export function UserMenu() {
  const me = useCachedQuery(api.users.me);
  // On a group's pages, the avatar shows my color in that group.
  const group = useCurrentGroup();
  const color = group?.members.find(
    (member) => member.userId === me?._id,
  )?.color;
  const signOut = useSignOut();

  // Changes not sent yet would be lost: ask first (OFF-006).
  const { waiting } = useOutboxStatus();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" />}>
          <span className="sr-only">{m.auth.accountMenu}</span>
          <span aria-hidden="true">
            {me ? (
              <PersonAvatar name={me.name} image={me.image} color={color} />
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
          <DropdownMenuItem
            onClick={() => {
              if (waiting > 0) {
                setConfirming(true);
              } else {
                void signOut();
              }
            }}
          >
            <LogOut aria-hidden="true" />
            {m.auth.signOut}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{m.offline.signOutTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {m.offline.signOutLoses(waiting)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{m.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                void signOut();
              }}
            >
              {m.auth.signOut}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
