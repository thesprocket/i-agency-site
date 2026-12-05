import gsap from "gsap";

/**
 * Слоган по строкам; слова с `hl: true` по очереди «выделяются» плашкой цвета текста,
 * знаки препинания и пробелы — нет.
 */
export const SLOGAN: { text: string; hl: boolean }[][] = [
  [{ text: "Сайты", hl: true }, { text: ",", hl: false }],
  [{ text: "которые", hl: true }],
  [{ text: "хочется", hl: true }],
  [
    { text: "забрать", hl: true },
    { text: " ", hl: false },
    { text: "себе", hl: true },
    { text: ".", hl: false },
  ],
];

/** Тайминги одного слова — одинаковые для всех слов (сек). */
export const SLOGAN_TIMING = {
  /** Плашка «выделяет» слово слева направо. */
  in: 0.3,
  /** Слово остаётся полностью выделенным ровно секунду, только потом гаснет и загорается следующее. */
  hold: 1,
  /** Плашка уходит вправо. */
  out: 0.3,
};
/** Полный шаг на одно слово: следующее начинается ровно когда закончилось предыдущее. */
export const SLOGAN_STEP = SLOGAN_TIMING.in + SLOGAN_TIMING.hold + SLOGAN_TIMING.out;

/**
 * Зацикленная анимация выделения. words — элементы `.js-word` в порядке чтения;
 * внутри каждого `.word-bg` (плашка цвета текста) и `.word-text` (текст).
 */
export function buildSloganLoop(words: HTMLElement[]) {
  const tl = gsap.timeline({ repeat: -1 });
  words.forEach((word, i) => {
    const bg = word.querySelector<HTMLElement>(".word-bg")!;
    const text = word.querySelector<HTMLElement>(".word-text")!;
    const start = i * SLOGAN_STEP;
    const outAt = start + SLOGAN_TIMING.in + SLOGAN_TIMING.hold;

    tl.set(bg, { transformOrigin: "0% 50%" }, start);
    tl.fromTo(bg, { scaleX: 0 }, { scaleX: 1, duration: SLOGAN_TIMING.in, ease: "power3.out" }, start);
    tl.to(text, { "--hl": 1, duration: SLOGAN_TIMING.in * 0.6, ease: "none" }, start + SLOGAN_TIMING.in * 0.2);

    tl.set(bg, { transformOrigin: "100% 50%" }, outAt);
    tl.to(bg, { scaleX: 0, duration: SLOGAN_TIMING.out, ease: "power3.in" }, outAt);
    tl.to(text, { "--hl": 0, duration: SLOGAN_TIMING.out * 0.6, ease: "none" }, outAt + SLOGAN_TIMING.out * 0.2);
  });
  // Цикл ровно words.length шагов, без лишней паузы в конце.
  tl.set({}, {}, words.length * SLOGAN_STEP);
  return tl;
}
