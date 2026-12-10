"use client";

import Link from "next/link";
import gsap from "gsap";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type SceneApi, arrivedInApp, stageNav, stageServerSnapshot, stageSnapshot, subscribeStage } from "@/lib/stage";
import { buildIntroTimeline } from "@/lib/introTimeline";
import { layoutCaption, sizeCapLogo } from "@/lib/introCaption";
import { SLOGAN, buildSloganLoop } from "@/lib/sloganLoop";
import Magnetic from "@/components/Magnetic";
import Header from "@/components/Header";
import LogoMark from "@/components/LogoMark";
import { useWebGL } from "@/components/three/WebGLGuard";
import StageDiag from "@/components/three/StageDiag";
import HomeReviews from "@/components/reviews/HomeReviews";

const SEEN_KEY = "ia-intro-seen";

/**
 * Заглушка сцены для браузеров без WebGL: таймлайну интро нужны объекты знака, камеры и блика.
 * С ней интро сразу перематывается в конец, и открывается hero с плоским знаком.
 */
const FLAT_API = {
  parts: [{ visible: true }, { visible: true }, { visible: true }],
  camera: { position: { x: 0, y: 0, z: 7 } },
  glint: { position: { x: 0 } },
} as unknown as SceneApi;

export default function Experience() {
  const root = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const typed = useRef<HTMLSpanElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const capLogo = useRef<HTMLSpanElement>(null);
  const capWord = useRef<HTMLSpanElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const [done, setDone] = useState(false);
  // Знак рисует общий 3D-холст (Stage.tsx); отсюда им управляет таймлайн интро.
  const stage = useSyncExternalStore(subscribeStage, stageSnapshot, stageServerSnapshot);
  // 3D есть, только если браузер умеет WebGL и холст не упал при создании.
  const webgl = useWebGL();
  const flat = !webgl || stage.failed;
  const api = flat ? FLAT_API : stage.api;

  // Слоган: после интро слова по очереди «выделяются», бесконечно, с равными таймингами.
  useEffect(() => {
    if (!done || !root.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const words = Array.from(root.current.querySelectorAll<HTMLElement>(".js-word"));
    const loop = buildSloganLoop(words);
    return () => {
      loop.kill();
      gsap.set(words.map((w) => w.querySelector(".word-bg")), { scaleX: 0 });
      gsap.set(words.map((w) => w.querySelector(".word-text")), { "--hl": 0 });
    };
  }, [done]);

  useEffect(() => {
    if (!api || !root.current || !overlay.current || !typed.current || !counter.current || !caption.current || !capLogo.current || !capWord.current) return;

    const dom = {
      root: root.current,
      overlay: overlay.current,
      typed: typed.current,
      counter: counter.current,
      caption: caption.current,
    };
    const lock = layoutCaption(caption.current, capLogo.current, capWord.current);
    // Шрифт подписи мог ещё не загрузиться (первый заход с телефона): когда придёт — разметить место знака заново,
    // 3D-знак подхватит его из DOM сам. То же при повороте экрана и смене размера окна.
    const capEl = caption.current;
    const logoEl = capLogo.current;
    const relayout = () => sizeCapLogo(capEl, logoEl);
    const cs = getComputedStyle(capEl);
    document.fonts?.load(`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, "I-agency").then(relayout, () => {});
    document.fonts?.addEventListener("loadingdone", relayout);
    window.addEventListener("resize", relayout);

    const ctx = gsap.context(() => {
      const tl = buildIntroTimeline(
        api,
        dom,
        () => {
          setDone(true);
          try {
            sessionStorage.setItem(SEEN_KEY, "1");
          } catch {}
        },
        lock,
      );
      tlRef.current = tl;

      let seen = false;
      try {
        seen = sessionStorage.getItem(SEEN_KEY) === "1";
      } catch {}

      // ?t=3.2 — заморозить интро на этой секунде (для разбора раскадровки).
      const freezeAt = new URLSearchParams(window.location.search).get("t");
      if (freezeAt !== null && !Number.isNaN(Number(freezeAt))) {
        tl.pause(Number(freezeAt), false);
      } else if (flat || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        tl.progress(1);
      } else if (seen && arrivedInApp()) {
        // Вернулись на главную с другой страницы сайта: знак сразу на месте в hero —
        // общий холст собирает его из точек сферы или из пыли («превращение на месте»).
        tl.progress(1);
        return;
      } else if (seen) {
        // Главную открыли заново в той же сессии: интро не повторяем,
        // знак уже прорисован, сразу плавный переход в hero.
        tl.seek("hero", false);
      }
      // Во всех остальных случаях знак показывает само интро: превращения из точек нет.
      stageNav.logoIntro = true;
    }, root);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") tlRef.current?.progress(1);
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      document.fonts?.removeEventListener("loadingdone", relayout);
      window.removeEventListener("resize", relayout);
      ctx.revert();
      tlRef.current = null;
    };
  }, [api, flat]);

  const skip = () => tlRef.current?.progress(1);

  return (
    <div ref={root} data-stage-anchor="logo" className={done ? "relative" : "relative h-svh overflow-hidden"}>
      {/* Фон сцены. Сам знак — в общем холсте поверх фона; без WebGL здесь стоит плоский знак. */}
      <div className="stage fixed inset-0" aria-hidden>
        {flat && <LogoMark className="flat-logo" title="" />}
      </div>

      {/* Интро: знак встаёт в строку, справа печатается название. */}
      <div ref={overlay} className="pointer-events-none fixed inset-0 z-20" aria-hidden>
        <div ref={caption} className="intro-cap font-display">
          <span ref={capLogo} className="cap-logo" />
          <span ref={capWord} className="cap-word">
            <span className="cap-sizer">I-agency</span>
            <span className="cap-live">
              <span ref={typed} />
              <span className="caret" />
            </span>
          </span>
        </div>
        {/* На телефоне подписи по углам сходятся с кнопкой «Пропустить» посередине — там их нет. */}
        <div className="font-mono absolute bottom-6 left-6 text-[12px] uppercase max-sm:hidden tracking-[0.12em] text-[var(--label)] md:left-10">
          I-agency / digital studio
        </div>
        <div className="font-mono absolute bottom-6 right-6 max-sm:hidden text-[12px] tracking-[0.12em] text-[var(--label)] md:right-10">
          <span ref={counter}>000</span>
        </div>
      </div>

      {!done && (
        <button
          type="button"
          onClick={skip}
          className="font-mono fixed bottom-5 left-1/2 z-30 -translate-x-1/2 px-3 py-2 text-[12px] uppercase tracking-[0.12em] text-[var(--label)] transition-colors hover:text-white"
        >
          Пропустить
        </button>
      )}

      <Header intro />
      <StageDiag />

      <main className="relative z-10">
        <section className="hero-copy flex min-h-svh flex-col justify-end px-6 pb-24 md:justify-center md:px-10 md:pb-0">
          <p data-hero-top className="js-fade font-mono mb-6 text-[12px] uppercase tracking-[0.14em] text-[var(--label)] md:mb-8">
            {/* На телефоне строка не помещается: «Digital-студия» стоит отдельной строкой, без повисшей точки. */}
            Digital-студия<span className="max-sm:hidden"> · </span>
            <br className="sm:hidden" />
            дизайн · 3D · разработка
          </p>
          <h1 className="font-display text-[clamp(32px,5.4vw,104px)] font-medium leading-[1] tracking-[-0.035em]">
            {SLOGAN.map((line, li) => (
              <span key={li} className="line-mask">
                <span className="js-line">
                  {line.map((tok, ti) =>
                    tok.hl ? (
                      <span key={ti} className="js-word word">
                        <span className="word-bg" aria-hidden />
                        <span className="word-text">{tok.text}</span>
                      </span>
                    ) : (
                      <span key={ti}>{tok.text === " " ? " " : tok.text}</span>
                    ),
                  )}
                </span>
              </span>
            ))}
          </h1>
          <p className="js-fade mt-7 max-w-[34ch] text-[15px] leading-relaxed text-[var(--muted)] md:mt-9 md:text-lg">
            Иммерсивный дизайн, 3D и чистый код. Одна команда от идеи до запуска и сайт, которым хочется
            хвастаться.
          </p>
          <div className="js-fade mt-9 flex flex-wrap items-center gap-3 md:mt-11">
            <Magnetic href="/contact" className="btn-primary">
              Обсудить проект <span aria-hidden>→</span>
            </Magnetic>
            <Link href="/services" className="btn-ghost">
              Наши услуги
            </Link>
          </div>
        </section>

        {/* Последние отзывы — только после интро; пока опубликованных отзывов нет, блока нет. */}
        {done && <HomeReviews />}
      </main>
    </div>
  );
}
