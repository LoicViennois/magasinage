// The market stall behind every page (components/app/produce-field.tsx):
// small line drawings of produce, scattered by a seeded generator so the
// stall is irregular but identical on every load. Magasinage's own take on
// the starfield of loicviennois.com.

export type Glyph =
  | "leaf"
  | "apple"
  | "pear"
  | "carrot"
  | "broccoli"
  | "mushroom"
  | "cherry"
  | "banana";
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
  pear: "M12 6c-2 0-3 2-3 4 0 1.5-3 3-3 6.5S8.5 21 12 21s6-1 6-4.5-3-5-3-6.5c0-2-1-4-3-4zM12 6c0-1.5.5-2.5 1.5-3",
  carrot:
    "M5.5 19.5c1.5-4.5 3.8-8.2 6.8-10.2a3.1 3.1 0 0 1 4.4 4.4c-2 3-5.7 5.3-10.2 6.8-.7.2-1.2-.3-1-1zM15.8 8.2l1.2-3.7M15.8 8.2l3.7-1.2M15.8 8.2l3.4-3.4M10 13l1.8 1.8M12.3 10.6l1.4 1.4",
  broccoli:
    "M9.5 14v5a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-5M12 14v-2.2M12 12.2l-1.8-1.4M12 12.2l1.8-1.4M7 14a3 3 0 0 1-.4-5.6A3.4 3.4 0 0 1 12 4.5a3.4 3.4 0 0 1 5.4 3.9A3 3 0 0 1 17 14z",
  mushroom:
    "M5 13.5c0-4.4 3.1-7.5 7-7.5s7 3.1 7 7.5zM9.5 13.5v4.5a2.5 2.5 0 0 0 5 0v-4.5",
  cherry:
    "M4.5 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0M13.5 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0M8.3 14.1C9.5 10.4 11.4 6.8 13 4.5c1.4 2.8 2.6 6.4 3.2 10.5M13 4.5c2.2-.2 4.2.7 5 2.4-2.1.7-4.1-.2-5-2.4z",
  banana:
    "M5.5 17.5c4.5-.5 8.5-4.5 9.5-10.5l.4-2 1.8.4-.3 1.8c1 3.2.8 6.8-1.2 9.4-2.2 2.8-6 3.8-9.7 3-1.2-.3-1.8-.9-1.5-1.5.2-.4.5-.6 1-.6zM7.8 15.2c2.8-1 5.4-3.2 6.8-6.4",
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
