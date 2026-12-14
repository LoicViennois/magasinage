import type { ComponentType, SVGProps } from "react";
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cn } from "cn";
import { useKeyboardOpen } from "#/hooks/use-keyboard-open";

/** One destination of the bar. */
export type BottomTab<TValue extends string> = {
  value: TValue;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
};

/**
 * The navigation bar at the bottom of a phone screen, within reach of the
 * thumb: one tab per destination, the current one marked by an accent-tinted pill
 * behind its icon. It goes inside the `Tabs` root whose panels it picks.
 *
 * It stays below the screen's bottom edge (home bar, gesture area) and goes
 * away while the on-screen keyboard is up, rather than riding above it.
 * `--bottom-bar-height` (styles.css) is its height without that edge, for
 * what sits above it.
 */
export function BottomTabBar<TValue extends string>({
  label,
  tabs,
}: {
  label: string;
  tabs: ReadonlyArray<BottomTab<TValue>>;
}) {
  const keyboardOpen = useKeyboardOpen();
  return (
    <TabsPrimitive.List
      aria-label={label}
      data-slot="bottom-tab-bar"
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-bg/85 backdrop-blur-md pb-[env(safe-area-inset-bottom)] transition-transform duration-200 motion-reduce:transition-none",
        keyboardOpen && "invisible translate-y-full",
      )}
    >
      {tabs.map(({ value, label: text, icon: Icon }) => (
        <TabsPrimitive.Tab
          key={value}
          value={value}
          className="group/tab flex h-(--bottom-bar-height) min-w-0 flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold text-muted-foreground outline-none select-none data-active:text-foreground"
        >
          <span className="flex h-8 w-16 items-center justify-center rounded-full transition-colors group-focus-visible/tab:ring-3 group-focus-visible/tab:ring-ring/50 group-data-active/tab:bg-primary/15 group-data-active/tab:text-emerald-text">
            <Icon aria-hidden="true" className="size-6" />
          </span>
          <span className="truncate">{text}</span>
        </TabsPrimitive.Tab>
      ))}
    </TabsPrimitive.List>
  );
}
