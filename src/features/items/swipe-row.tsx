import { useRef, useState } from "react";
import { cn } from "cn";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "#/components/ui/button";

/** How far a row slides to the left when the keyboard reaches its trash, in px. */
const REVEAL_PX = 80;
/** A finger has to travel this far before it is a swipe, in px. */
const SWIPE_SLOP_PX = 8;
/** A row slid past this share of its width is removed when let go. */
const REMOVE_SHARE = 0.4;
/** Or a flick faster than this (px per ms), once past a short distance. */
const REMOVE_FLICK = 0.6;
/** A row slid to the right past this share of its width opens for editing. */
const EDIT_SHARE = 0.25;
/** How long the row takes to leave, in ms. */
const LEAVE_MS = 160;

/**
 * A row that slides to the left under a finger over a red background; let go
 * past 40% of the width (or with a flick) and `onRemove` runs. Short of that,
 * the row springs back. With `onEdit`, it also slides to the right: let go
 * past 25% of the width (or with a flick) and it springs back and opens for
 * editing. Without `onRemove`, it does not slide to the left. The trash (and edit) buttons stay behind the row for the keyboard
 * and screen readers: focusing one slides the row a little open.
 */
export function SwipeRow({
  as: Tag = "li",
  ref,
  style,
  className,
  innerClassName,
  surface = "bg-card",
  idleSurface,
  dragging = false,
  draggable = false,
  disabled = false,
  removeLabel,
  onRemove,
  editLabel,
  onEdit,
  children,
}: {
  as?: "li" | "div";
  ref?: React.Ref<HTMLElement>;
  style?: React.CSSProperties;
  className?: string;
  /** Padding of the sliding part. */
  innerClassName?: string;
  /** The row's background, which hides the trash until it slides. */
  surface?: string;
  /** Instead of `surface` while the row is at rest (the red is hidden then). */
  idleSurface?: string;
  /** The row is being dragged. */
  dragging?: boolean;
  /** A long press picks the row up. */
  draggable?: boolean;
  /** Disables swiping and the hidden remove button (e.g. while inline-editing). */
  disabled?: boolean;
  removeLabel: string;
  onRemove?: () => void;
  editLabel?: string;
  /** Called from the pointer or click event, so it can open the keyboard. */
  onEdit?: () => void;
  children: React.ReactNode;
}) {
  const enabled = !disabled;
  const row = useRef<HTMLElement>(null);
  // While a finger drags the row, or the row leaves: how far it has slid.
  const [sliding, setSliding] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  // The side whose button the keyboard is on: -1 trash, 1 edit.
  const [focused, setFocused] = useState<-1 | 0 | 1>(0);
  const swipe = useRef<{
    id: number;
    x: number;
    y: number;
    swiping: boolean;
    width: number;
    last: number;
    lastTime: number;
    velocity: number;
  }>(undefined);
  const justSwiped = useRef(false);
  const onPointerDown = (event: React.PointerEvent) => {
    if (
      !enabled ||
      leaving ||
      swipe.current ||
      (event.pointerType === "mouse" && event.button !== 0) ||
      (event.target as Element).closest("[data-no-swipe]")
    ) {
      return;
    }
    swipe.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      swiping: false,
      width: row.current?.clientWidth ?? 0,
      last: 0,
      lastTime: event.timeStamp,
      velocity: 0,
    };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const s = swipe.current;
    if (!s || s.id !== event.pointerId) {
      return;
    }
    // Picked up for a drag: the row follows the drag, not the slide.
    if (dragging && !s.swiping) {
      swipe.current = undefined;
      return;
    }
    const dx = event.clientX - s.x;
    const dy = event.clientY - s.y;
    if (!s.swiping) {
      if (Math.abs(dx) < SWIPE_SLOP_PX && Math.abs(dy) < SWIPE_SLOP_PX) {
        return;
      }
      // Mostly up or down, the page scrolls; the row does not go to a side
      // that does nothing.
      if (Math.abs(dy) >= Math.abs(dx) || !(dx > 0 ? onEdit : onRemove)) {
        swipe.current = undefined;
        return;
      }
      s.swiping = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const position = Math.min(
      onEdit ? s.width : 0,
      Math.max(onRemove ? -s.width : 0, dx),
    );
    const elapsed = event.timeStamp - s.lastTime;
    if (elapsed > 0) {
      s.velocity = (position - s.last) / elapsed;
      s.last = position;
      s.lastTime = event.timeStamp;
    }
    setSliding(position);
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const s = swipe.current;
    if (!s || s.id !== event.pointerId) {
      return;
    }
    swipe.current = undefined;
    if (!s.swiping) {
      return;
    }
    // The click that follows the lift must not activate row controls.
    justSwiped.current = true;
    setTimeout(() => (justSwiped.current = false), 0);
    const position = sliding ?? 0;
    if (
      onEdit &&
      event.type === "pointerup" &&
      (position > s.width * EDIT_SHARE ||
        (s.velocity > REMOVE_FLICK && position > SWIPE_SLOP_PX * 4))
    ) {
      setSliding(null);
      // Now, not after the animation: a phone only opens its keyboard for a
      // field focused while the finger's event is handled.
      onEdit();
      return;
    }
    const far =
      event.type === "pointerup" && position < -s.width * REMOVE_SHARE;
    const flick =
      event.type === "pointerup" &&
      s.velocity < -REMOVE_FLICK &&
      position < -SWIPE_SLOP_PX * 4;
    if (!onRemove || (!far && !flick)) {
      setSliding(null);
      return;
    }
    // Out of the way, then removed (the list closes the gap).
    setLeaving(true);
    setSliding(-s.width);
    setTimeout(onRemove, LEAVE_MS);
  };

  const offset = sliding ?? (enabled ? focused * REVEAL_PX : 0);

  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        row.current = node;
        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      }}
      style={style}
      className={cn("relative overflow-hidden", className)}
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={(event) => {
          if (justSwiped.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        style={{
          transform: `translateX(${offset}px)`,
          // Under the finger: no easing, or the row lags behind it.
          transitionDuration: leaving
            ? `${LEAVE_MS}ms`
            : sliding !== null
              ? "0s"
              : undefined,
        }}
        // A long press must not select text or open the context menu.
        onContextMenu={
          draggable ? (event) => event.preventDefault() : undefined
        }
        className={cn(
          "relative z-10 flex touch-pan-y items-center motion-safe:transition-transform",
          draggable && "select-none [-webkit-touch-callout:none]",
          innerClassName,
          offset === 0 && idleSurface ? idleSurface : surface,
        )}
      >
        {children}
      </div>
      {/* The green under a row slid right, and edit for the keyboard. */}
      {onEdit && (
        <div
          className={cn(
            "absolute inset-0 z-0 flex items-center justify-start bg-primary text-primary-foreground",
            offset <= 0 && "pointer-events-none opacity-0",
          )}
        >
          <Button
            variant="ghost"
            aria-label={editLabel}
            title={editLabel}
            className="h-full rounded-none text-inherit hover:bg-transparent hover:text-inherit"
            style={{ width: REVEAL_PX }}
            disabled={!enabled}
            onFocus={() => setFocused(1)}
            onBlur={() => setFocused(0)}
            onClick={() => {
              setFocused(0);
              onEdit();
            }}
          >
            <Pencil aria-hidden="true" className="size-6" />
          </Button>
        </div>
      )}
      {/* The red under the row, and the trash for the keyboard. */}
      <div
        className={cn(
          "absolute inset-0 z-0 flex items-center justify-end bg-destructive text-white dark:text-neutral-900",
          // Hidden at rest, so no red fringe shows at the rounded corners.
          offset >= 0 && !leaving && "pointer-events-none opacity-0",
        )}
      >
        <Button
          variant="ghost"
          aria-label={removeLabel}
          title={removeLabel}
          className="h-full rounded-none text-inherit hover:bg-transparent hover:text-inherit"
          style={{ width: REVEAL_PX }}
          disabled={!enabled || !onRemove}
          // Reached with the keyboard, the trash slides into view.
          onFocus={() => setFocused(-1)}
          onBlur={() => setFocused(0)}
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" className="size-6" />
        </Button>
      </div>
    </Tag>
  );
}
