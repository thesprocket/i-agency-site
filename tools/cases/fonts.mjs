// Локальные копии шрифтов демо (кириллица, латиница, расширенная латиница со знаком ₽): node fonts.mjs <папка с google.css>
// google.css — ответ Google Fonts на запрос с User-Agent браузера (вариативные woff2), в папке должна быть подпапка fonts.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2];
const css = readFileSync(join(dir, "google.css"), "utf8");
const WEIGHT = { Manrope: "400 800", Oswald: "500 700" };
const keep = new Map();
for (const m of css.matchAll(/\/\* ([a-z-]+) \*\/\s*@font-face \{\s*font-family: '([^']+)';[^}]*?src: url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)[^}]*?unicode-range: ([^;]+);/g)) {
  if (["cyrillic", "latin", "latin-ext"].includes(m[1]) && WEIGHT[m[2]]) keep.set(`${m[2]}|${m[1]}`, { family: m[2], subset: m[1], url: m[3], range: m[4] });
}
let out = "/* Manrope и Oswald (SIL OFL 1.1), локальные копии для демо: вариативные шрифты. */\n";
for (const f of keep.values()) {
  const res = await fetch(f.url);
  if (!res.ok) throw new Error(f.url + " " + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  const file = `${f.family.toLowerCase()}-${f.subset}.woff2`;
  writeFileSync(join(dir, "fonts", file), buf);
  out += `@font-face { font-family: '${f.family}'; font-style: normal; font-weight: ${WEIGHT[f.family]}; font-display: swap; src: url(../fonts/${file}) format('woff2'); unicode-range: ${f.range}; }\n`;
  console.log(file, buf.length);
}
writeFileSync(join(dir, "fonts.css"), out);
