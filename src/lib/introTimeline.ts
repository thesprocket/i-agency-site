import gsap from "gsap";
import type { SceneApi } from "@/components/three/Scene";
import { motion } from "@/lib/motion";

const WORD = "I-agency";

type Dom = {
  root: HTMLElement;
  overlay: HTMLElement;
  typed: HTMLElement;
  counter: HTMLElement;
};

/**
 * Раскадровка интро (≈3.7 с до перехода в hero). Знак — три слеша «///».
 * 0.35  первый слеш прорисовывается сверху вниз
 * 1.00  второй — через ровно тот же интервал
 * 1.65  третий — через тот же интервал
 * 2.70  печатается «I-agency»
 * 3.70  интро уходит, логотип занимает место в hero, проявляется интерфейс
 */
/** Слеши появляются с равным шагом и с одинаковой длительностью. */
export const SLASH_START = 0.35;
export const SLASH_STEP = 0.65;
export const SLASH_DRAW = 0.6;
/** Момент, когда интро заканчивается и начинается переход в hero. */
export const INTRO_HERO_AT = 3.7;

export function buildIntroTimeline(api: SceneApi, dom: Dom, onDone: () => void) {
  const { parts, camera, glint } = api;
  const q = gsap.utils.selector(dom.root);

  // Начальное состояние: части скрыты срезом, свет выключен.
  gsap.set(motion, { env: 0, heroMix: 0, pointerMix: 0 });
  gsap.set(motion.reveal, { 0: 0, 1: 0, 2: 0 });
  gsap.set(camera.position, { x: 0.5, y: 0.25, z: 8 });
  gsap.set(glint.position, { x: -12 });
  parts.forEach((p) => gsap.set(p, { visible: true }));
  dom.typed.textContent = "";

  const tl = gsap.timeline({
    onComplete: onDone,
    onUpdate() {
      dom.counter.textContent = String(Math.round(this.progress() * 100)).padStart(3, "0");
    },
  });

  // Свет и медленный наезд камеры на всё интро.
  tl.to(motion, { env: 1, duration: 0.6, ease: "power2.out" }, 0.1);
  tl.to(camera.position, { x: 0, y: 0, z: 7, duration: 3.6, ease: "power1.inOut" }, 0);

  // 1. Три слеша прорисовываются сверху вниз по очереди, с одинаковым шагом.
  [0, 1, 2].forEach((i) => {
    tl.to(motion.reveal, { [i]: 1, duration: SLASH_DRAW, ease: "power2.out" }, SLASH_START + i * SLASH_STEP);
  });

  // 2. Печатаем название.
  const typing = { n: 0 };
  tl.to(
    typing,
    {
      n: WORD.length,
      duration: 0.65,
      ease: "none",
      onUpdate: () => {
        dom.typed.textContent = WORD.slice(0, Math.round(typing.n));
      },
    },
    2.7,
  );

  // 3. Переход в hero (все моменты — от INTRO_HERO_AT).
  tl.to(dom.overlay, { autoAlpha: 0, y: -18, duration: 0.6, ease: "power2.in" }, INTRO_HERO_AT);
  tl.to(motion, { heroMix: 1, duration: 1.4, ease: "power3.inOut" }, INTRO_HERO_AT + 0.1);
  tl.fromTo(
    q(".js-line"),
    { yPercent: 110, y: 0 },
    { yPercent: 0, y: 0, duration: 1.1, ease: "expo.out", stagger: 0.08 },
    INTRO_HERO_AT + 0.45,
  );
  tl.fromTo(
    q(".js-fade"),
    { autoAlpha: 0, y: 14 },
    { autoAlpha: 1, y: 0, duration: 0.9, ease: "power2.out", stagger: 0.06 },
    INTRO_HERO_AT + 0.65,
  );
  tl.to(motion, { pointerMix: 1, duration: 1.6, ease: "power2.out" }, INTRO_HERO_AT + 1);

  return tl;
}
