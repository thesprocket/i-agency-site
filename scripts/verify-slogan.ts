/**
 * Проверка таймингов слогана: прогоняет настоящий таймлайн из src/lib/sloganLoop.ts
 * (без браузера, на заглушках элементов) и измеряет для каждого слова, когда плашка
 * начинает выделять, когда выделено полностью и когда снова гаснет.
 * Запуск: npm run verify:slogan — код 1, если тайминги слов не равны.
 */
import { SLOGAN, SLOGAN_STEP, buildSloganLoop } from "../src/lib/sloganLoop";

type Fake = { scaleX: number; color: string; transformOrigin: string };
const words = SLOGAN.flat().filter((t) => t.hl);
const parts = words.map(() => ({
  bg: { scaleX: 0, color: "", transformOrigin: "" } as Fake,
  text: { scaleX: 1, color: "#fff", transformOrigin: "" } as Fake,
}));
const elements = parts.map(
  (p) =>
    ({
      querySelector: (sel: string) => (sel === ".word-bg" ? p.bg : p.text),
    }) as unknown as HTMLElement,
);

const tl = buildSloganLoop(elements);
tl.pause();
const cycle = tl.duration();
const DT = 0.01;

type Span = { start: number; full: number; fullEnd: number; end: number };
const spans: Partial<Span>[] = words.map(() => ({}));
let maxSimultaneous = 0;
for (let t = 0; t <= cycle + 1e-9; t += DT) {
  tl.seek(t, false);
  let visible = 0;
  parts.forEach((p, i) => {
    const s = spans[i];
    const v = p.bg.scaleX;
    if (v > 0.001) visible++;
    if (v > 0.001 && s.start === undefined) s.start = t;
    if (v >= 0.999 && s.full === undefined) s.full = t;
    if (v >= 0.999) s.fullEnd = t;
    if (s.start !== undefined && v <= 0.001 && s.end === undefined && t > s.start) s.end = t;
  });
  maxSimultaneous = Math.max(maxSimultaneous, visible);
}

const f = (n?: number) => (n === undefined ? "—" : n.toFixed(2));
console.log(`цикл ${cycle.toFixed(2)} с, шаг на слово ${SLOGAN_STEP.toFixed(2)} с\n`);
console.log("слово      начало  выделено  держится  погасло  всего");
const totals: number[] = [];
const holds: number[] = [];
spans.forEach((s, i) => {
  const total = (s.end ?? NaN) - (s.start ?? NaN);
  const hold = (s.fullEnd ?? NaN) - (s.full ?? NaN);
  totals.push(total);
  holds.push(hold);
  console.log(
    `${words[i].text.padEnd(10)} ${f(s.start).padStart(6)}  ${f(s.full).padStart(8)}  ${hold.toFixed(2).padStart(8)}  ${f(s.end).padStart(7)}  ${total.toFixed(2).padStart(5)}`,
  );
});

const starts = spans.map((s) => s.start ?? NaN);
const gaps = starts.slice(1).map((s, i) => s - starts[i]);
const spread = (a: number[]) => Math.max(...a) - Math.min(...a);
const TOL = DT * 1.5;
let failed = 0;
const check = (name: string, ok: boolean, detail: string) => {
  console.log(`${ok ? "OK  " : "FAIL"}  ${name}  (${detail})`);
  if (!ok) failed++;
};
console.log("");
check("все слова выделяются одинаково долго", spread(totals) <= TOL, `разброс ${spread(totals).toFixed(3)} с`);
check("все слова держатся выделенными одинаково", spread(holds) <= TOL, `разброс ${spread(holds).toFixed(3)} с`);
check("интервал между словами одинаковый", spread(gaps) <= TOL, gaps.map((g) => g.toFixed(2)).join(", "));
check(
  "после последнего слова цикл стартует через тот же интервал",
  Math.abs(cycle - starts[starts.length - 1] + starts[0] - SLOGAN_STEP) <= TOL,
  `${(cycle - starts[starts.length - 1] + starts[0]).toFixed(2)} с`,
);
check("в каждый момент выделено не больше одного слова", maxSimultaneous <= 1, `максимум ${maxSimultaneous}`);
console.log(failed ? `\n${failed} проверок не прошли` : "\nВсе проверки пройдены");
process.exit(failed ? 1 : 0);
