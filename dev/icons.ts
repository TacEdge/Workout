/**
 * Draws the home-screen icons into public/: node --import tsx dev/icons.ts
 *
 * Family of Peaks: a child, a parent and a grandparent who are also three rising peaks. Two colours, one
 * rule for all three figures: the same rounding, and the same air under each head and between neighbours.
 * If the drawing changes, give the files a new name: a phone keeps the icon it has for as long as the
 * address is the same.
 */
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const LIME = "#BCD747";
const FOREST = "#112411";
const FIGURES = [
  "M83.6,412Q63.6,412 75.1,395.6L99.3,361Q128,320 156.1,361.3L179.3,395.5Q190.6,412 170.6,412Z",
  "M188.6,375.4Q178.5,360.5 187.8,345.1L214.3,300.9Q240,258 265.1,301.3L319.3,394.7Q329.3,412 309.3,412L233.5,412Q213.5,412 202.3,395.5Z",
  "M302.7,328.3Q293.7,312.7 302.3,296.9L336.2,234Q360,190 382.4,234.7L462.1,394.1Q471,412 451,412L371.3,412Q351.3,412 341.3,394.7Z",
].join("");
const HEADS = [[128, 284.6, 43], [240, 219.5, 47], [360, 147.2, 52]] as const;
/** The middle of the drawing as the eye sees it, a little towards its heavier side. */
const MIDDLE = "-273.5 -261.4";

const icon = (scale: number, corner = 0): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${corner}" fill="${LIME}"/>` +
  `<g fill="${FOREST}" transform="translate(256 256) scale(${scale}) translate(${MIDDLE})"><path d="${FIGURES}"/>` +
  `${HEADS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join("")}</g></svg>\n`;

const FULL = 0.94;
/** Android may cut a maskable icon to any shape, down to a circle four fifths as wide. All of it stays inside. */
const INSIDE_THE_CIRCLE = 0.82;

writeFileSync("public/peaks.svg", icon(FULL, 112)); // the browser tab
const browser = await chromium.launch();
for (const [file, size, scale] of [
  ["peaks180.png", 180, FULL], // iPhone and iPad, which round the corners themselves
  ["peaks192.png", 192, FULL],
  ["peaks512.png", 512, FULL],
  ["peaksmaskable512.png", 512, INSIDE_THE_CIRCLE],
] as const) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${icon(scale)}`);
  await page.screenshot({ path: `public/${file}` });
  await page.close();
}
await browser.close();
