import { describe, expect, it } from "vitest";
import { GLYPHS, scatter } from "./produce";

const EXPECTED_GLYPHS = [
  "leaf",
  "apple",
  "pear",
  "carrot",
  "broccoli",
  "mushroom",
  "cherry",
  "banana",
];

describe("produce backdrop glyphs", () => {
  it("defines the 8 expected single-path produce glyphs", () => {
    expect(Object.keys(GLYPHS)).toEqual(EXPECTED_GLYPHS);
    for (const d of Object.values(GLYPHS)) {
      expect(d.length).toBeGreaterThan(0);
      expect(d.startsWith("M")).toBe(true);
    }
  });

  it("scatters deterministically for a given seed", () => {
    expect(scatter(1987, 613, 10, 80)).toEqual(scatter(1987, 613, 10, 80));
  });

  it("honors the minimum toroidal gap between placed items", () => {
    const size = 613;
    const gap = 80;
    const items = scatter(1987, size, 10, gap);
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const dx = Math.min(
          Math.abs(items[i].x - items[j].x),
          size - Math.abs(items[i].x - items[j].x),
        );
        const dy = Math.min(
          Math.abs(items[i].y - items[j].y),
          size - Math.abs(items[i].y - items[j].y),
        );
        expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(gap);
      }
    }
  });

  it("renders all 8 glyphs across the ProduceField layer seeds", () => {
    const layerA = scatter(1987, 613, 10, 80);
    const layerB = scatter(2026, 419, 3, 150);
    const seen = new Set([...layerA, ...layerB].map((item) => item.glyph));
    expect(seen).toEqual(new Set(EXPECTED_GLYPHS));
  });
});
