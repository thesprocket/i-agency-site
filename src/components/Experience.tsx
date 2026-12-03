"use client";

import dynamic from "next/dynamic";
import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SceneApi } from "@/components/three/Scene";
import { buildIntroTimeline } from "@/lib/introTimeline";
import { SLOGAN, buildSloganLoop } from "@/lib/sloganLoop";
import Cursor from "@/components/Cursor";
import LogoMark from "@/components/LogoMark";
import Magnetic from "@/components/Magnetic";
import LoadBadge from "@/components/LoadBadge";

const Scene = dynamic(() => import("@/components/three/Scene"), { ssr: false });

const NAV = [
  { href: "#services", label: "Услуги" },
  { href: "#work", label: "Кейсы" },
  { href: "#process", label: "Процесс" },
  { href: "#contact", label: "Контакты" },
];

const SEEN_KEY = "ia-intro-seen";

export default function Experience() {
  const root = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const typed = useRef<HTMLSpanElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const [api, setApi] = useState<SceneApi | null>(null);
  const [done, setDone] = useState(false);

  const onReady = useCallback((a: SceneApi) => setApi(a), []);

  // Слоган: после интро слова по очереди «выделяются», бесконечно, с равными таймингами.
  useEffect(() => {
    if (!done || !root.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const words = Array.from(root.current.querySelectorAll<HTMLElement>(".js-word"));
    const loop = buildSloganLoop(words);
    return () => {
      loop.kill();
      gsap.set(words.map((w) => w.querySelector(".word-bg")), { scaleX: 0 });
      gsap.set(words.map((w) => w.querySelector(".word-text")), { clearProps: "color" });
    };
  }, [done]);

  useEffect(() => {
    if (!api || !root.current || !overlay.current || !typed.current || !counter.current) return;

    const dom = {
      root: root.current,
      overlay: overlay.current,
      typed: typed.current,
      counter: counter.current,
    };

    const ctx = gsap.context(() => {
      const tl = buildIntroTimeline(api, dom, () => {
        setDone(true);
        try {
          sessionStorage.setItem(SEEN_KEY, "1");
        } catch {}
      });
      tlRef.current = tl;

      let seen = false;
      try {
        seen = sessionStorage.getItem(SEEN_KEY) === "1";
      } catch {}

      // ?t=3.2 — заморозить интро на этой секунде (для разбора раскадровки).
      const freezeAt = new URLSearchParams(window.location.search).get("t");
      if (freezeAt !== null && !Number.isNaN(Number(freezeAt))) {
        tl.pause(Number(freezeAt), false);
      } else if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        tl.progress(1);
      } else if (seen) {
        tl.timeScale(4); // повторный визит: короткая версия
      }
    }, root);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") tlRef.current?.progress(1);
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      ctx.revert();
      tlRef.current = null;
    };
  }, [api]);

  const skip = () => tlRef.current?.progress(1);

  return (
    <div ref={root} className="relative">
      <div className="stage fixed inset-0" aria-hidden>
        <Scene onReady={onReady} />
      </div>

      <Cursor />

      {/* Интро: название печатается под логотипом. */}
      <div ref={overlay} className="pointer-events-none fixed inset-0 z-20" aria-hidden>
        <div className="font-display absolute left-1/2 top-[77%] -translate-x-1/2 whitespace-nowrap text-[clamp(26px,4.2vw,56px)] font-medium tracking-[-0.02em]">
          <span ref={typed} />
          <span className="caret" />
        </div>
        <div className="font-mono absolute bottom-6 left-6 text-[11px] uppercase tracking-[0.2em] text-[var(--muted)] md:left-10">
          I-agency / digital studio
        </div>
        <div className="font-mono absolute bottom-6 right-6 text-[11px] tracking-[0.2em] text-[var(--muted)] md:right-10">
          <span ref={counter}>000</span>
        </div>
      </div>

      {!done && (
        <button
          type="button"
          onClick={skip}
          className="font-mono fixed bottom-5 left-1/2 z-30 -translate-x-1/2 px-3 py-2 text-[11px] uppercase tracking-[0.2em] text-[var(--muted)] transition-colors hover:text-white"
        >
          Пропустить
        </button>
      )}

      <header className="js-fade fixed inset-x-0 top-0 z-10 flex items-center justify-between px-6 py-5 md:px-10 md:py-7">
        <a href="#" className="flex items-center gap-3" aria-label="I-agency, на главную">
          <LogoMark className="h-7 w-auto" />
          <span className="font-display text-[15px] font-medium tracking-[-0.01em]">I-agency</span>
        </a>
        <nav className="hidden items-center gap-9 text-sm text-[var(--muted)] md:flex">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} className="link-u transition-colors hover:text-white">
              {n.label}
            </a>
          ))}
        </nav>
        <Magnetic href="#contact" className="btn-ghost">
          Обсудить проект
        </Magnetic>
      </header>

      <main className="relative z-10">
        <section className="flex min-h-svh flex-col justify-end px-6 pb-32 md:justify-center md:px-10 md:pb-0">
          <p className="js-fade font-mono mb-6 text-[11px] uppercase tracking-[0.22em] text-[var(--muted)] md:mb-8">
            Веб-студия · дизайн · 3D · разработка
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
            Иммерсивный дизайн, 3D и чистый код. Три человека, одна команда и сайт, которым хочется
            хвастаться.
          </p>
          <div className="js-fade mt-9 flex flex-wrap items-center gap-3 md:mt-11">
            <Magnetic href="#contact" className="btn-primary">
              Обсудить проект <span aria-hidden>→</span>
            </Magnetic>
            <a href="#work" className="btn-ghost">
              Смотреть кейсы
            </a>
          </div>
        </section>

        <div className="js-fade font-mono pointer-events-none fixed inset-x-0 bottom-0 flex items-end justify-between px-6 pb-6 text-[11px] uppercase tracking-[0.2em] text-[var(--muted)] md:px-10">
          <span className="scroll-cue">Листайте</span>
          {done && <LoadBadge />}
        </div>
      </main>
    </div>
  );
}
