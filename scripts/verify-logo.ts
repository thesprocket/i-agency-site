/**
 * Численная проверка знака «///» (src/lib/logoGeometry.ts) и его 3D-модели (src/lib/logoMesh.ts).
 * Правила руководителя: три одинаковых слеша, строго горизонтальные торцы одной ширины,
 * один наклон, равные промежутки, общие верхняя и нижняя линии, ничего не пересекается.
 * Запуск: npm run verify:logo — код 1, если хоть одна проверка не прошла.
 */
import {
  LOGO_BOX,
  LOGO_DEPTH,
  LOGO_END,
  LOGO_H,
  LOGO_OUTLINES,
  LOGO_PITCH,
  LOGO_RUN,
  LOGO_ANGLE,
} from "../src/lib/logoGeometry";
import { makeLogoGeometries } from "../src/lib/logoMesh";

const EPS = 1e-6;
let failed = 0;
const check = (name: string, ok: boolean, detail: string) => {
  console.log(`${ok ? "OK  " : "FAIL"}  ${name}  (${detail})`);
  if (!ok) failed++;
};
const spread = (a: number[]) => Math.max(...a) - Math.min(...a);
const f = (n: number) => n.toFixed(4);

console.log(
  `Знак «///»: высота ${LOGO_H}, торец ${LOGO_END}, сдвиг ${LOGO_RUN}, шаг ${LOGO_PITCH}, угол ${LOGO_ANGLE.toFixed(2)}°\n`,
);

// --- Плоский контур ---
const O = LOGO_OUTLINES;
check("три слеша", O.length === 3 && O.every((o) => o.length === 4), `${O.length} контура`);

const topY = O.flatMap((o) => [o[0][1], o[1][1]]);
const botY = O.flatMap((o) => [o[2][1], o[3][1]]);
check("все верхние углы на одной линии", spread(topY) < EPS, `разброс ${f(spread(topY))}`);
check("все нижние углы на одной линии", spread(botY) < EPS, `разброс ${f(spread(botY))}`);

const ends = O.flatMap((o) => [o[1][0] - o[0][0], o[2][0] - o[3][0]]);
check("все 6 торцов одной ширины", spread(ends) < EPS, ends.map(f).join(", "));

const slopes = O.flatMap((o) => [
  (o[0][0] - o[3][0]) / (o[0][1] - o[3][1]), // левая сторона
  (o[1][0] - o[2][0]) / (o[1][1] - o[2][1]), // правая сторона
]);
check("все 6 сторон параллельны (один наклон)", spread(slopes) < EPS, slopes.map(f).join(", "));
check("наклон вправо — «/», а не «\\»", slopes.every((s) => s > 0), `dx/dy = ${f(slopes[0])}`);

const gaps = [0, 1].map((i) => O[i + 1][3][0] - O[i][2][0]);
check("промежутки равны", Math.abs(gaps[0] - gaps[1]) < EPS, gaps.map(f).join(", "));
check("слеши не пересекаются", gaps.every((g) => g > 0), `минимальный промежуток ${f(Math.min(...gaps))}`);

const perp = LOGO_END / Math.hypot(1, LOGO_RUN / LOGO_H);
const perpGap = gaps[0] / Math.hypot(1, LOGO_RUN / LOGO_H);
console.log(`      толщина штриха поперёк ${f(perp)}, просвет поперёк ${f(perpGap)}`);

const xs = O.flat().map((p) => p[0]);
check(
  "знак отцентрован",
  Math.abs(Math.min(...xs) + Math.max(...xs)) < EPS && Math.abs(LOGO_BOX.minY + LOGO_BOX.maxY) < EPS,
  `x ${f(Math.min(...xs))}…${f(Math.max(...xs))}`,
);

// --- 3D-модель ---
const geos = makeLogoGeometries();
geos.forEach((g, i) => {
  const pos = g.getAttribute("position");
  const pts: [number, number, number][] = [];
  for (let k = 0; k < pos.count; k++) pts.push([pos.getX(k), pos.getY(k), pos.getZ(k)]);
  const zs = pts.map((p) => p[2]);
  const ys = pts.map((p) => p[1]);
  const depth = Math.max(...zs) - Math.min(...zs);
  // Силуэт: каждая вершина модели не выходит за плоский контур, а углы контура в модели есть.
  const o = O[i];
  const inside = pts.every(([x, y]) => {
    if (y > LOGO_BOX.maxY + EPS || y < LOGO_BOX.minY - EPS) return false;
    const t = (y - o[3][1]) / (o[0][1] - o[3][1]);
    const left = o[3][0] + t * (o[0][0] - o[3][0]);
    const right = o[2][0] + t * (o[1][0] - o[2][0]);
    return x >= left - EPS && x <= right + EPS;
  });
  const hasCorners = o.every(([cx, cy]) => pts.some(([x, y]) => Math.abs(x - cx) < EPS && Math.abs(y - cy) < EPS));
  check(
    `3D-слеш ${i + 1}: силуэт точно по контуру`,
    inside && hasCorners,
    `${inside ? "ни одна вершина не выходит" : "есть вершины за контуром"}, ${hasCorners ? "все 4 угла на месте" : "угла нет"}`,
  );
  check(
    `3D-слеш ${i + 1}: глубина и высота`,
    Math.abs(depth - LOGO_DEPTH) < EPS && Math.abs(Math.max(...ys) - Math.min(...ys) - LOGO_H) < EPS,
    `глубина ${f(depth)}, высота ${f(Math.max(...ys) - Math.min(...ys))}`,
  );
});

// Все три 3D-слеша — одна и та же форма, сдвинутая на шаг.
const sig = (g: (typeof geos)[number], dx: number) => {
  const p = g.getAttribute("position");
  const out: string[] = [];
  for (let k = 0; k < p.count; k++) out.push(`${(p.getX(k) - dx).toFixed(5)},${p.getY(k).toFixed(5)},${p.getZ(k).toFixed(5)}`);
  return out.join(";");
};
const s0 = sig(geos[0], 0);
check(
  "3D-слеши одинаковые (совпадают после сдвига на шаг)",
  geos.every((g, i) => sig(g, i * LOGO_PITCH) === s0),
  `${geos[0].getAttribute("position").count} вершин в каждом`,
);

console.log(failed ? `\n${failed} проверок не прошли` : "\nВсе проверки пройдены");
process.exit(failed ? 1 : 0);
