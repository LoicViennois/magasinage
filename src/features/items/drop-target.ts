import { closestCenter } from "@dnd-kit/core";
import type { CollisionDetection } from "@dnd-kit/core";

/**
 * Marks each card and drop zone of the list: the target of a drag is first
 * the one the dragged row hides, then the closest place inside it.
 */
export const DROP_BLOCK = { "data-drop-block": "" };

/**
 * Where the dragged row is read from, as a share of its height from the top.
 * A row is taller than a drop zone, so it often covers two: the upper one
 * wins until the lower one is clearly the hidden one.
 */
const PROBE_SHARE = 0.25;

export const hiddenBlockFirst: CollisionDetection = (args) => {
  const { collisionRect, droppableContainers } = args;
  const probe = collisionRect.top + collisionRect.height * PROBE_SHARE;
  const blocks = new Map<Element, typeof droppableContainers>();
  for (const container of droppableContainers) {
    const node = container.node.current;
    const block = node?.closest("[data-drop-block]");
    if (!node || !block) {
      continue;
    }
    // Rows of a folded store take no room.
    if (node.getClientRects().length === 0) {
      continue;
    }
    blocks.set(block, [...(blocks.get(block) ?? []), container]);
  }

  let hidden = droppableContainers;
  let closest = Infinity;
  for (const [block, containers] of blocks) {
    // Read on screen: the rects dnd-kit keeps can predate a slide-in or a
    // layout shift. Cards and zones, unlike rows, are never moved by a sort.
    const { top, bottom } = block.getBoundingClientRect();
    const distance = Math.max(top - probe, probe - bottom, 0);
    if (distance < closest) {
      closest = distance;
      hidden = containers;
    }
  }
  return closestCenter({ ...args, droppableContainers: hidden });
};
