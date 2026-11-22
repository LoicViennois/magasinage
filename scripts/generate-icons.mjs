// Renders public/icon.svg into the PNG sizes browsers and app stores need.
// Run `pnpm run icons` after replacing the SVG.
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const svg = await readFile(
  new URL("../public/icon.svg", import.meta.url),
  "utf8",
);
const targets = [
  { file: "icon-192.png", size: 192, padding: 0, fullBleed: false },
  { file: "icon-512.png", size: 512, padding: 0, fullBleed: false },
  // Maskable icons keep the artwork inside the central 80% safe zone.
  { file: "icon-maskable-512.png", size: 512, padding: 0.1, fullBleed: true },
  // iOS masks apple-touch-icon itself and fills transparency with black.
  { file: "apple-touch-icon.png", size: 180, padding: 0, fullBleed: true },
  { file: "favicon-32.png", size: 32, padding: 0, fullBleed: false },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, padding, fullBleed } of targets) {
  const inset = Math.round(size * padding);
  const background = fullBleed
    ? "linear-gradient(135deg,#10b981 0%,#059669 55%,#047857 100%)"
    : "transparent";
  // For full-bleed icons (maskable, iOS), let the gradient extend edge to edge
  // without an inner rounded-square seam.
  const artwork = fullBleed ? svg.replaceAll(/<rect[^>]*\/>/g, "") : svg;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0;background:${background};display:grid;place-items:center;width:${size}px;height:${size}px">
      <div style="width:${size - inset * 2}px;height:${size - inset * 2}px">${artwork.replace("<svg", '<svg width="100%" height="100%"')}</div>
    </body>`,
  );
  await page.screenshot({
    path: new URL(`../public/${file}`, import.meta.url).pathname,
    omitBackground: !fullBleed,
  });
}
await browser.close();
process.stdout.write(`Generated ${targets.length} icons in public/.\n`);
