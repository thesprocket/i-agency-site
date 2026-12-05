/**
 * Плоские версии знака «///» из той же геометрии, что и 3D (src/lib/logoGeometry.ts):
 *  - public/brand/i-agency-mark-white.svg и i-agency-mark-black.svg,
 *  - src/app/icon.svg (иконка вкладки).
 * Запуск: npm run brand
 */
import { writeFileSync } from "node:fs";
import { LOGO_BOX, LOGO_OUTLINES, type Pt } from "../src/lib/logoGeometry";

const S = 100;
const PAD = 4;
const r = (n: number) => +n.toFixed(4);
const pts = (l: Pt[]) => l.map(([x, y]) => `${r(x * S)},${r(-y * S)}`).join(" ");
const polys = LOGO_OUTLINES.map((l) => `<polygon points="${pts(l)}"/>`).join("");
const box = LOGO_BOX;
const vb = [box.minX * S - PAD, -box.maxY * S - PAD, (box.maxX - box.minX) * S + PAD * 2, (box.maxY - box.minY) * S + PAD * 2]
  .map(r)
  .join(" ");
const mark = (fill: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><g fill="${fill}">${polys}</g></svg>\n`;

writeFileSync("public/brand/i-agency-mark-white.svg", mark("#fff"));
writeFileSync("public/brand/i-agency-mark-black.svg", mark("#000"));

// Иконка вкладки: чёрный скруглённый квадрат, знак по центру, 74 % по большей стороне.
const big = Math.max(box.maxX - box.minX, box.maxY - box.minY) * S;
const scale = 190 / big;
writeFileSync(
  "src/app/icon.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-128 -128 256 256"><rect x="-128" y="-128" width="256" height="256" rx="56" fill="#000"/><g fill="#fff" transform="scale(${r(scale)})">${polys}</g></svg>\n`,
);
console.log(`brand: 3 слеша, рамка ${r(box.maxX - box.minX)} × ${r(box.maxY - box.minY)}`);
