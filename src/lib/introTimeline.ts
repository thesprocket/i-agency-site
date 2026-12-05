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
 * Раскадровка интро (≈4.3 с до перехода в hero). Знак — модель logo-silver.glb:
 * часть 1 — палка «I», часть 2 — «Λ» (вторая и третья палки с общим верхом).
 * 0.35  сверху вниз прорисовывается палка «I»
 * 1.05  пауза: «I» стоит, курсор под знаком мигает (мигание самой палки убрано — давало мерцание)
 * 1.95  сверху вниз прорисовывается «Λ» — обе ноги одновременно от общей вершины
 * 3.1   печатается «I-agency»
 * 4.3   интро уходит, логотип занимает место в hero, проявляется интерфейс
 */
/** Момент, когда интро заканчивается и начинается переход в hero. */
export const INTRO_HERO_AT = 4.3;

export function buildIntroTimeline(api: SceneApi, dom: Dom, onDone: () => void) {
  const { parts, camera, glint } = api;
  const q = gsap.utils.selector(dom.root);

  // Начальное состояние: части скрыты срезом, свет выключен.
  gsap.set(motion, { env: 0, heroMix: 0, pointerMix: 0 });
  gsap.set(motion.reveal, { 0: 0, 1: 0 });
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
  tl.to(camera.position, { x: 0, y: 0, z: 7, duration: 4.2, ease: "power1.inOut" }, 0);

  // 1. Палка «I» прорисовывается сверху вниз.
  tl.to(motion.reveal, { 0: 1, duration: 0.6, ease: "power2.out" }, 0.35);

  // 2. «Λ» прорисовывается сверху вниз — обе ноги от общей вершины.
  tl.to(motion.reveal, { 1: 1, duration: 0.8, ease: "power2.out" }, 1.95);

  // 3. Бегущего блика нет: на полированных плоских гранях он вспыхивал всей гранью (мерцание).

  // 4. Печатаем название.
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
    3.1,
  );

  // 5. Переход в hero.
  tl.to(dom.overlay, { autoAlpha: 0, y: -18, duration: 0.6, ease: "power2.in" }, 4.3);
  tl.to(motion, { heroMix: 1, duration: 1.4, ease: "power3.inOut" }, 4.4);
  tl.fromTo(
    q(".js-line"),
    { yPercent: 110, y: 0 },
    { yPercent: 0, y: 0, duration: 1.1, ease: "expo.out", stagger: 0.08 },
    4.75,
  );
  tl.fromTo(
    q(".js-fade"),
    { autoAlpha: 0, y: 14 },
    { autoAlpha: 1, y: 0, duration: 0.9, ease: "power2.out", stagger: 0.06 },
    4.95,
  );
  tl.to(motion, { pointerMix: 1, duration: 1.6, ease: "power2.out" }, 5.3);

  return tl;
}
