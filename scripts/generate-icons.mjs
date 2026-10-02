// Renders public/icon.svg into the PNG sizes browsers and app stores need.
// Run `pnpm run icons` after replacing the SVG.
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const svg = await readFile(
  new URL("../public/icon.svg", import.meta.url),
  "utf8",
);
const targets = [
  { file: "icon-192.png", size: 192, padding: 0 },
  { file: "icon-512.png", size: 512, padding: 0 },
  // Maskable icons keep the artwork inside the central 80% safe zone.
  { file: "icon-maskable-512.png", size: 512, padding: 0.1 },
  { file: "apple-touch-icon.png", size: 180, padding: 0 },
  { file: "favicon-32.png", size: 32, padding: 0 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, padding } of targets) {
  const inset = Math.round(size * padding);
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<body style="margin:0;background:#171717;display:grid;place-items:center;width:${size}px;height:${size}px">
      <div style="width:${size - inset * 2}px;height:${size - inset * 2}px">${svg.replace("<svg", '<svg width="100%" height="100%"')}</div>
    </body>`,
  );
  await page.screenshot({
    path: new URL(`../public/${file}`, import.meta.url).pathname,
    omitBackground: padding === 0,
  });
}
await browser.close();
process.stdout.write(`Generated ${targets.length} icons in public/.\n`);
