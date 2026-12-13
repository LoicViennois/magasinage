// The market stall behind every page (components/app/produce-field.tsx):
// small line drawings of produce, scattered by a seeded generator so the
// stall is irregular but identical on every load. Magasinage's own take on
// the starfield of loicviennois.com.

export type Glyph = "leaf" | "apple" | "carrot" | "herb" | "tomato" | "pear";
export type Tint = "ink" | "green" | "citron";

export type Produce = {
  glyph: Glyph;
  x: number;
  y: number;
  /** Degrees. */
  rotate: number;
  scale: number;
  opacity: number;
  tint: Tint;
};

export type Random = () => number;

/** Line drawings on a 24px grid, centred on (12, 12). */
export const GLYPHS: Record<Glyph, string> = {
  leaf: "M5 19C5 11 11 5 19 5c0 8-6 14-14 14zM5 19l7-7",
  apple:
    "M12 8c-3-2-7 0-7 4 0 5 3 8.5 5 8.5 1 0 1.4-.5 2-.5s1 .5 2 .5c2 0 5-3.5 5-8.5 0-4-4-6-7-4zM12 8c0-2 1-3.5 2.5-4",
  carrot:
    "M5 19l9.5-9.5 2.5 2.5L7.5 21.5zM15.5 8.5C15.5 6.5 16.5 4 19 3M15.5 8.5c2 0 4.5-1 5.5-3.5",
  herb: "M12 21V7M12 12c-2.5 0-4.5-2-4.5-4.5M12 16c2.5 0 4.5-2 4.5-4.5M12 7c0-2 1-3.5 2-4",
  tomato:
    "M5.5 14a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M8.5 8.5l3.5 2 3.5-2M12 10.5V5.5",
  pear: "M12 6c-2 0-3 2-3 4 0 1.5-3 3-3 6.5S8.5 21 12 21s6-1 6-4.5-3-5-3-6.5c0-2-1-4-3-4zM12 6c0-1.5.5-2.5 1.5-3",
};

const NAMES = Object.keys(GLYPHS) as Array<Glyph>;

export function mulberry32(seed: number): Random {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const round = (value: number) => Math.round(value * 100) / 100;

/** A piece of produce at (x, y), with a random kind, tilt, size and tint. */
export function makeProduce(random: Random, x: number, y: number): Produce {
  const roll = random();
  return {
    glyph: NAMES[Math.floor(random() * NAMES.length)],
    x: round(x),
    y: round(y),
    rotate: Math.round(random() * 70 - 35),
    scale: round(0.8 + random() * 0.35),
    opacity: round(0.55 + random() * 0.45),
    tint: roll < 0.55 ? "ink" : roll < 0.85 ? "green" : "citron",
  };
}

/**
 * `count` pieces scattered over a `size`-pixel square tile, kept `gap`
 * pixels apart (wrapping around the tile's edges) so none overlap.
 */
export function scatter(
  seed: number,
  size: number,
  count: number,
  gap = 56,
): Array<Produce> {
  const random = mulberry32(seed);
  const placed: Array<Produce> = [];
  for (let tries = 0; placed.length < count && tries < count * 50; tries++) {
    const x = random() * size;
    const y = random() * size;
    const clear = placed.every((other) => {
      const dx = Math.min(Math.abs(other.x - x), size - Math.abs(other.x - x));
      const dy = Math.min(Math.abs(other.y - y), size - Math.abs(other.y - y));
      return Math.hypot(dx, dy) >= gap;
    });
    if (clear) placed.push(makeProduce(random, x, y));
  }
  return placed;
}
