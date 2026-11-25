import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { m } from "#/i18n";
import { useTheme } from "./theme";
import type { Theme } from "./theme";

const options = [
  { value: "light", icon: Sun, label: m.theme.light },
  { value: "dark", icon: Moon, label: m.theme.dark },
  { value: "system", icon: Monitor, label: m.theme.system },
] satisfies Array<{ value: Theme; icon: typeof Sun; label: string }>;

/**
 * Icon button that lets the user pick light, dark or the system theme.
 */
export function ThemeMenu() {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="awning" size="icon" aria-label={m.theme.menu} />
        }
      >
        {/* The icon follows the applied theme, set by the `dark` class. */}
        <Sun aria-hidden="true" className="dark:hidden" />
        <Moon aria-hidden="true" className="hidden dark:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{m.theme.menu}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value: Theme) => setTheme(value)}
          >
            {options.map(({ value, icon: Icon, label }) => (
              <DropdownMenuRadioItem key={value} value={value}>
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
