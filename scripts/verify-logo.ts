/**
 * Численная проверка геометрии знака из public/models/logo-silver.glb.
 * Запуск: npm run verify:logo  — код 1, если хоть одно правило нарушено.
 *
 * Ожидаемая форма: часть 1 — палка «\» (4 угла); часть 2 — две палки, слитые
 * общим верхним торцом в «Λ» (7 углов: ВЛ, ВП, НП₃, НЛ₃, внутр., НП₂, НЛ₂).
 */
import { frontOutlines, type Pt } from "./glb";

const TOL = 1e-4;
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "OK  " : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) failed++;
};
const slope = (a: Pt, b: Pt) => (b[0] - a[0]) / (b[1] - a[1]); // dx/dy
const f = (n: number) => n.toFixed(4);

const [bar1, lambda] = frontOutlines();
check("в модели 2 части: палка и «Λ»", bar1.length === 4 && lambda.length === 7, `${bar1.length} + ${lambda.length} углов`);

const [b1TL, b1TR, b1BR, b1BL] = bar1;
const [lTL, lTR, l3BR, l3BL, inner, l2BR, l2BL] = lambda;

const top = b1TL[1];
const bottom = b1BL[1];
const tops = [b1TL, b1TR, lTL, lTR].map((p) => p[1]);
const bottoms = [b1BR, b1BL, l3BR, l3BL, l2BR, l2BL].map((p) => p[1]);
check("все верхние торцы на одной линии", tops.every((y) => Math.abs(y - top) < TOL), tops.map(f).join(", "));
check("все нижние торцы на одной линии", bottoms.every((y) => Math.abs(y - bottom) < TOL), bottoms.map(f).join(", "));

const w1 = b1TR[0] - b1TL[0];
check("палка 1: верх и низ одной ширины", Math.abs(w1 - (b1BR[0] - b1BL[0])) < TOL, `${f(w1)} / ${f(b1BR[0] - b1BL[0])}`);
check("палка 2: ширина низа = ширине палки 1", Math.abs(l2BR[0] - l2BL[0] - w1) < TOL, f(l2BR[0] - l2BL[0]));

const s1L = slope(b1TL, b1BL), s1R = slope(b1TR, b1BR);
const s2L = slope(lTL, l2BL), s2R = slope(inner, l2BR);
const s3R = slope(lTR, l3BR), s3L = slope(inner, l3BL);
check("палка 1: стороны параллельны", Math.abs(s1L - s1R) < TOL, `${f(s1L)} / ${f(s1R)}`);
check("палки 1 и 2 параллельны (левые стороны)", Math.abs(s1L - s2L) < TOL, `${f(s1L)} / ${f(s2L)}`);
check("палка 2: стороны параллельны", Math.abs(s2L - s2R) < TOL, `${f(s2L)} / ${f(s2R)}`);
check("палка 3: стороны параллельны", Math.abs(s3L - s3R) < TOL, `${f(s3R)} / ${f(s3L)}`);
check("палка 3 наклонена сильнее", Math.abs(s3R) > Math.abs(s2L), `|${f(s3R)}| > |${f(s2L)}|`);

// Где должен быть внутренний угол, если стороны строго параллельны.
const xR2 = (y: number) => lTR[0] + s1L * (y - lTR[1]); // правая сторона палки 2
const xL3 = (y: number) => l3BL[0] + s3R * (y - l3BL[1]); // левая сторона палки 3
const yIdeal = (l3BL[0] - s3R * l3BL[1] - lTR[0] + s1L * lTR[1]) / (s1L - s3R);
const ideal: Pt = [xR2(yIdeal), yIdeal];
const off = Math.hypot(inner[0] - ideal[0], inner[1] - ideal[1]);
check(
  "внутренний угол «Λ» на пересечении сторон",
  off < TOL,
  `в модели (${f(inner[0])}, ${f(inner[1])}), должен быть (${f(ideal[0])}, ${f(ideal[1])}); ошибка ${f(off)} = ${((off / (top - bottom)) * 100).toFixed(2)}% высоты`,
);
void xL3;

console.log(failed ? `\n${failed} проверок не прошли` : "\nВсе проверки пройдены");
process.exit(failed ? 1 : 0);
