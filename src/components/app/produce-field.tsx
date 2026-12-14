import { useEffect, useId, useRef } from "react";
import { GLYPHS, makeProduce, scatter } from "#/lib/produce";
import type { Produce } from "#/lib/produce";

// Two tiles of coprime sizes overlap, so the repeat never lines up into a
// visible grid. Tapping the page's background drops a new piece there.
const LAYERS = [
  { id: "produce-a", size: 613, items: scatter(1987, 613, 10, 80) },
  { id: "produce-b", size: 419, items: scatter(2026, 419, 3, 150) },
];

const SVG_NS = "http://www.w3.org/2000/svg";
// Beyond this, each new piece replaces the oldest added one.
const MAX_ADDED = 120;
// A pointer that travels further than this is a drag, not a tap.
const TAP_SLOP = 8;
// Layout containers like Tabs and TabsContent wrap a whole page (including its
// empty bottom room on phones) without being controls themselves.
const INTERACTIVE = [
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "label",
  "summary",
  "dialog",
  '[role]:not([role="tabpanel"])',
  '[tabindex]:not([role="tabpanel"])',
  '[data-slot]:not([data-slot="tabs"]):not([data-slot="tabs-content"])',
].join(", ");

function transform({ x, y, rotate, scale }: Produce) {
  return `translate(${x} ${y}) rotate(${rotate}) scale(${scale}) translate(-12 -12)`;
}

/** Magasinage's backdrop: a faint market stall fixed behind every page. */
export function ProduceField() {
  const prefix = useId();
  const addedRef = useRef<SVGGElement>(null);

  useEffect(() => {
    let press: { id: number; x: number; y: number } | undefined;

    // Pointer events rather than click: iOS sends no click for taps on
    // non-interactive content, and a scrolling touch ends in pointercancel.
    const onPointerDown = (event: PointerEvent) => {
      const onControl =
        event.target instanceof Element && event.target.closest(INTERACTIVE);
      press =
        event.isPrimary && event.button === 0 && !onControl
          ? { id: event.pointerId, x: event.clientX, y: event.clientY }
          : undefined;
    };
    const onPointerCancel = () => {
      press = undefined;
    };
    const onPointerUp = (event: PointerEvent) => {
      const start = press;
      press = undefined;
      const group = addedRef.current;
      if (!group || start?.id !== event.pointerId) return;
      const moved = Math.hypot(
        event.clientX - start.x,
        event.clientY - start.y,
      );
      // Selecting text should not leave produce behind.
      if (moved > TAP_SLOP || !(window.getSelection()?.isCollapsed ?? true)) {
        return;
      }
      // The field is fixed to the viewport: client coordinates are its own.
      const item = makeProduce(Math.random, event.clientX, event.clientY);
      const outer = document.createElementNS(SVG_NS, "g");
      outer.setAttribute("transform", transform(item));
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", GLYPHS[item.glyph]);
      path.setAttribute("class", `produce-${item.tint} produce-added`);
      path.style.setProperty("--brightness", String(item.opacity));
      outer.append(path);
      group.append(outer);
      if (group.childElementCount > MAX_ADDED) {
        group.firstElementChild?.remove();
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointercancel", onPointerCancel);
    document.addEventListener("pointerup", onPointerUp);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointercancel", onPointerCancel);
      document.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-testid="produce-field"
      className="pointer-events-none fixed inset-0 -z-10 size-full"
    >
      <defs>
        {LAYERS.map(({ id, size, items }) => (
          <pattern
            key={id}
            id={`${prefix}${id}`}
            width={size}
            height={size}
            patternUnits="userSpaceOnUse"
          >
            {items.map((item, index) => (
              <path
                key={index}
                d={GLYPHS[item.glyph]}
                transform={transform(item)}
                strokeOpacity={item.opacity}
                className={`produce-${item.tint}`}
              />
            ))}
          </pattern>
        ))}
      </defs>
      <g className="produce-stall">
        {LAYERS.map(({ id }) => (
          <rect
            key={id}
            width="100%"
            height="100%"
            fill={`url(#${prefix}${id})`}
          />
        ))}
      </g>
      <g ref={addedRef} data-testid="added-produce" />
    </svg>
  );
}
