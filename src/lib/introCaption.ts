import { LOGO_H, LOGO_W } from "@/lib/logoGeometry";
import type { CaptionLock } from "@/lib/introTimeline";
import { stageRect } from "@/lib/stage";

/**
 * Подпись интро — вариант «Строка» (выбор руководителя, 5 декабря 2026):
 * знак слева, «I-agency» справа, знак ровно в 2 раза выше заглавной буквы
 * и стоит по центру высоты заглавных.
 */
export const CAPTION_RATIO = 2;

/**
 * Раскладывает подпись и возвращает место для 3D-знака.
 * Метрики шрифта берутся из canvas: высота заглавной «I» и положение базовой линии,
 * чтобы знак вставал точно по буквам, а не «на глаз».
 */
export function layoutCaption(caption: HTMLElement, logoBox: HTMLElement, word: HTMLElement): CaptionLock {
  // Замеры — в итоговом положении: связка по центру экрана (GSAP потом держит тот же центр).
  caption.style.transform = "translate(-50%, -50%)";
  sizeCapLogo(caption, logoBox);
  // Доли — от холста, а не от окна: на iPhone холст выше видимой части (см. stageRect).
  // 3D-знак всё равно берёт место из DOM в каждом кадре (Stage.tsx); эти доли — запасной вариант.
  const r = logoBox.getBoundingClientRect();
  const s = stageRect();
  const W = s.width;
  const H = s.height;
  return {
    lockX: (r.left + r.width / 2 - (s.left + W / 2)) / W,
    lockY: -(r.top + r.height / 2 - (s.top + H / 2)) / H,
    lockH: r.height / H,
    // Пока слово не напечатано, связка сдвинута вправо на половину слова — так видимая часть
    // (знак и курсор) стоит по центру экрана. Во время печати сдвиг плавно уходит в ноль.
    shift: word.getBoundingClientRect().width / 2 / W,
  };
}

/**
 * Размер и высота места знака по метрикам шрифта. Вызывать заново, когда загрузится шрифт:
 * на первом заходе с телефона Unbounded приходит позже, и по запасному шрифту знак вставал мимо букв (8 декабря 2026).
 * Трансформ самой подписи не трогает (им управляет GSAP).
 */
export function sizeCapLogo(caption: HTMLElement, logoBox: HTMLElement) {
  const cs = getComputedStyle(caption);
  const size = parseFloat(cs.fontSize);
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
  const capH = ctx.measureText("I").actualBoundingBoxAscent;
  const m = ctx.measureText("I-agency");
  const ascent = m.fontBoundingBoxAscent;
  const descent = m.fontBoundingBoxDescent;

  const h = capH * CAPTION_RATIO;
  logoBox.style.height = `${h}px`;
  logoBox.style.width = `${(h * LOGO_W) / LOGO_H}px`;

  // Строка подписи: line-height = 1em. Базовая линия от верха строки — по метрикам шрифта.
  // Центр знака ставим на середину заглавных букв.
  const baseline = (size - (ascent + descent)) / 2 + ascent;
  logoBox.style.transform = `translateY(${baseline - capH / 2 - size / 2}px)`;
  caption.style.setProperty("--cap-h", `${capH}px`);
}
