import gsap from "gsap";
import type { SceneApi } from "@/components/three/Scene";
import { motion } from "@/lib/motion";

const WORD = "I-agency";

type Dom = {
  root: HTMLElement;
  overlay: HTMLElement;
  typed: HTMLElement;
  counter: HTMLElement;
  /** Подпись под знаком (название и курсор). */
  caption: HTMLElement;
};

/** Куда встаёт знак рядом с подписью (доли экрана, см. motion.lockX/lockY/lockH). */
export type CaptionLock = { lockX: number; lockY: number; lockH: number; shift: number };

/**
 * Раскадровка интро. Знак — три слеша «///».
 * 0.35  первый слеш прорисовывается сверху вниз
 * 1.00  второй — через ровно тот же интервал
 * 1.65  третий — через тот же интервал
 * 2.35  знак уменьшается и встаёт в строку с подписью (знак в 2 раза выше заглавной)
 * 2.95  появляется курсор-слеш
 * 3.10  печатается «I-agency», каждая буква — одинаковый шаг; связка всё время по центру экрана
 * 4.40  переход в hero (метка "hero" таймлайна)
 */
/** Слеши появляются с равным шагом и с одинаковой длительностью. */
export const SLASH_START = 0.35;
export const SLASH_STEP = 0.65;
export const SLASH_DRAW = 0.6;
/** Шаг печати одной буквы, одинаковый для всех букв. */
export const TYPE_STEP = 0.085;

export function buildIntroTimeline(api: SceneApi, dom: Dom, onDone: () => void, lock: CaptionLock) {
  const { parts, camera, glint } = api;
  const q = gsap.utils.selector(dom.root);
  const heroAt = 4.4;
  const typeAt = 3.1;
  const typeDur = WORD.length * TYPE_STEP;

  // Начальное состояние: части скрыты срезом, свет выключен.
  gsap.set(motion, { env: 0, heroMix: 0, pointerMix: 0, lock: 0, lockX: lock.lockX, lockY: lock.lockY, lockH: lock.lockH, capShift: lock.shift });
  gsap.set(motion.reveal, { 0: 0, 1: 0, 2: 0 });
  gsap.set(camera.position, { x: 0.5, y: 0.25, z: 8 });
  gsap.set(glint.position, { x: -12 });
  parts.forEach((p) => gsap.set(p, { visible: true }));
  dom.typed.textContent = "";
  gsap.set(dom.caption, { autoAlpha: 0, xPercent: -50, yPercent: -50, x: lock.shift * window.innerWidth });

  const tl = gsap.timeline({
    onComplete: onDone,
    onUpdate() {
      dom.counter.textContent = String(Math.round(this.progress() * 100)).padStart(3, "0");
    },
  });
  tl.addLabel("hero", heroAt);

  // Свет и медленный наезд камеры. Со сборкой камера должна стоять, пока знак встаёт к подписи.
  tl.to(motion, { env: 1, duration: 0.6, ease: "power2.out" }, 0.1);
  tl.to(camera.position, { x: 0, y: 0, z: 7, duration: 2.3, ease: "power1.inOut" }, 0);

  // 1. Три слеша прорисовываются сверху вниз по очереди, с одинаковым шагом.
  [0, 1, 2].forEach((i) => {
    tl.to(motion.reveal, { [i]: 1, duration: SLASH_DRAW, ease: "power2.out" }, SLASH_START + i * SLASH_STEP);
  });

  // 2. Сборка: знак уменьшается и встаёт на своё место рядом с подписью, затем появляется курсор.
  tl.to(motion, { lock: 1, duration: 0.7, ease: "power3.inOut" }, 2.35);
  tl.to(dom.caption, { autoAlpha: 1, duration: 0.2, ease: "none" }, 2.95);
  // Пока печатается слово, связка плавно смещается так, чтобы оставаться по центру.
  tl.to(motion, { capShift: 0, duration: typeDur, ease: "none" }, typeAt);
  tl.to(dom.caption, { x: 0, duration: typeDur, ease: "none" }, typeAt);

  // 3. Печатаем название: буквы появляются с одинаковым шагом.
  const typing = { n: 0 };
  tl.to(
    typing,
    {
      n: WORD.length,
      duration: typeDur,
      ease: `steps(${WORD.length})`,
      onUpdate: () => {
        dom.typed.textContent = WORD.slice(0, Math.round(typing.n));
      },
    },
    typeAt,
  );

  // 4. Переход в hero.
  tl.to(dom.overlay, { autoAlpha: 0, y: -18, duration: 0.6, ease: "power2.in" }, heroAt);
  tl.to(motion, { heroMix: 1, duration: 1.4, ease: "power3.inOut" }, heroAt + 0.1);
  tl.fromTo(
    q(".js-line"),
    { yPercent: 110, y: 0 },
    { yPercent: 0, y: 0, duration: 1.1, ease: "expo.out", stagger: 0.08 },
    heroAt + 0.45,
  );
  tl.fromTo(
    q(".js-fade"),
    { autoAlpha: 0, y: 14 },
    { autoAlpha: 1, y: 0, duration: 0.9, ease: "power2.out", stagger: 0.06 },
    heroAt + 0.65,
  );
  tl.to(motion, { pointerMix: 1, duration: 1.6, ease: "power2.out" }, heroAt + 1);

  return tl;
}
