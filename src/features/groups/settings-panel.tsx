import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { BookOpen, ChevronRight, Receipt, Store, Users } from "lucide-react";
import { api } from "#convex/_generated/api";
import { useCachedQuery } from "#/features/offline/queries";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/i18n";
import { InviteSection, LeaveOrDelete } from "./members-panel";
import type { Group, InviteLinks } from "./members-panel";
import { RenameGroup } from "./rename-group";

/**
 * The group's Settings tab: its name for owners to change, links to the four settings sub-pages (Members,
 * Expenses, Stores, Item catalog), the invite link directly accessible without
 * entering Members, and leave/delete actions.
 */
export function SettingsPanel({
  group,
  links,
}: {
  group: Group;
  links: InviteLinks;
}) {
  const me = useCachedQuery(api.users.me);
  const isGuest = me?.kind === "guest";
  const isPhone = useIsMobile();

  const items = [
    {
      to: "/groups/$groupId/settings/members" as const,
      title: m.groups.settingsMembersTitle,
      hint: m.groups.membersCount(group.members.length),
      icon: Users,
    },
    {
      to: "/groups/$groupId/settings/expenses" as const,
      title: m.groups.settingsExpensesTitle,
      hint: m.groups.settingsExpensesHint,
      icon: Receipt,
    },
    {
      to: "/groups/$groupId/settings/stores" as const,
      title: m.groups.settingsStoresTitle,
      hint: m.groups.settingsStoresHint,
      icon: Store,
    },
    {
      to: "/groups/$groupId/settings/catalog" as const,
      title: m.groups.settingsCatalogTitle,
      hint: m.groups.settingsCatalogHint,
      icon: BookOpen,
    },
  ];

  return (
    // On a phone, room at the bottom so the round button hides nothing.
    <div className={cn("flex flex-col gap-8", isPhone && "pb-20")}>
      {group.myRole === "owner" && <RenameGroup group={group} />}

      <nav aria-label={m.groups.settingsNavLabel}>
        <ul className="divide-y divide-dashed overflow-hidden rounded-3xl border bg-card">
          {items.map(({ to, title, hint, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                params={{ groupId: group._id }}
                className="group flex min-h-16 items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
                >
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-foreground">
                    {title}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {hint}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Shown while the user loads too, so the section never pops in. */}
      {me !== null && !isGuest && <InviteSection group={group} links={links} />}

      <section className="flex flex-wrap justify-end gap-2 border-t pt-6">
        <LeaveOrDelete group={group} />
      </section>
    </div>
  );
}
