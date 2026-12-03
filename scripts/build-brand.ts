/**
 * Источник знака — 3D-модель public/models/logo-silver.glb.
 * Скрипт берёт контур лицевой грани модели и генерирует:
 *  - src/lib/logoShape.ts (контуры для плоского знака на сайте),
 *  - public/brand/*.svg (белый и чёрный знак),
 *  - src/app/icon.svg (иконка вкладки).
 * Запуск: npm run brand
 */
import { writeFileSync } from "node:fs";
import { frontOutlines } from "./glb";

const outlines = frontOutlines();
const xs = outlines.flat().map((p) => p[0]);
const ys = outlines.flat().map((p) => p[1]);
const box = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };

const r = (n: number) => +n.toFixed(4);
writeFileSync(
  "src/lib/logoShape.ts",
  `// Сгенерировано scripts/build-brand.ts из public/models/logo-silver.glb — не править вручную.
// Контуры лицевой грани знака, оси: X вправо, Y вверх.
export const LOGO_OUTLINES: [number, number][][] = ${JSON.stringify(outlines.map((l) => l.map(([x, y]) => [r(x), r(y)])))};
export const LOGO_BOX = ${JSON.stringify({ minX: r(box.minX), maxX: r(box.maxX), minY: r(box.minY), maxY: r(box.maxY) })};
`,
);

const S = 100;
const PAD = 4;
const pts = (l: [number, number][]) => l.map(([x, y]) => `${r(x * S)},${r(-y * S)}`).join(" ");
const polys = outlines.map((l) => `<polygon points="${pts(l)}"/>`).join("");
const vb = `${box.minX * S - PAD} ${-box.maxY * S - PAD} ${(box.maxX - box.minX) * S + PAD * 2} ${(box.maxY - box.minY) * S + PAD * 2}`;
const mark = (fill: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><g fill="${fill}">${polys}</g></svg>\n`;

writeFileSync("public/brand/i-agency-mark-white.svg", mark("#fff"));
writeFileSync("public/brand/i-agency-mark-black.svg", mark("#000"));

const scale = 190 / ((box.maxX - box.minX) * S);
const cx = ((box.minX + box.maxX) / 2) * S;
const cy = (-(box.minY + box.maxY) / 2) * S;
writeFileSync(
  "src/app/icon.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-128 -128 256 256"><rect x="-128" y="-128" width="256" height="256" rx="56" fill="#000"/><g fill="#fff" transform="scale(${r(scale)}) translate(${r(-cx)} ${r(-cy)})">${polys}</g></svg>\n`,
);
console.log(`outlines: ${outlines.map((l) => l.length).join(" + ")} points; box ${JSON.stringify(box)}`);
