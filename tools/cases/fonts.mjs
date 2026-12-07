// Локальная копия шрифта Manrope (кириллица, латиница, расширенная латиница со знаком ₽): node fonts.mjs <папка с google.css>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2];
const css = readFileSync(join(dir, "google.css"), "utf8");
const keep = new Map();
for (const m of css.matchAll(/\/\* ([a-z-]+) \*\/\s*@font-face \{[^}]*?src: url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)[^}]*?unicode-range: ([^;]+);/g)) {
  if (["cyrillic", "latin", "latin-ext"].includes(m[1])) keep.set(m[1], { url: m[2], range: m[3] });
}
let out = "/* Manrope (SIL OFL 1.1), локальная копия для демо: вариативный шрифт, насыщенность 400–800. */\n";
for (const [name, f] of keep) {
  const res = await fetch(f.url);
  if (!res.ok) throw new Error(f.url + " " + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(join(dir, "fonts", `manrope-${name}.woff2`), buf);
  out += `@font-face { font-family: 'Manrope'; font-style: normal; font-weight: 400 800; font-display: swap; src: url(../fonts/manrope-${name}.woff2) format('woff2'); unicode-range: ${f.range}; }\n`;
  console.log(name, buf.length);
}
writeFileSync(join(dir, "fonts.css"), out);
