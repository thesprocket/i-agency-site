"use client";

import { useEffect, useRef } from "react";

/**
 * Фирменный курсор: текстовый курсор I-beam (та самая «I»).
 * Над кнопками и ссылками превращается в кольцо.
 * Работает только с мышью; на тач-экранах не показывается.
 */
export default function Cursor() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(pointer: fine)").matches) return;

    const html = document.documentElement;
    html.classList.add("has-cursor");

    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;
    let cx = x;
    let cy = y;
    let raf = 0;
    let idleTimer = 0;

    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      const hot = (e.target as Element | null)?.closest("a, button, [data-cursor]");
      el.dataset.state = hot ? "hot" : "";
      el.dataset.visible = "1";
      el.dataset.idle = "";
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => (el.dataset.idle = "1"), 900);
    };
    const onLeave = () => (el.dataset.visible = "");
    const onDown = () => (el.dataset.down = "1");
    const onUp = () => (el.dataset.down = "");

    const loop = () => {
      cx += (x - cx) * 0.28;
      cy += (y - cy) * 0.28;
      el.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    loop();

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(idleTimer);
      html.classList.remove("has-cursor");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div ref={ref} className="cursor" aria-hidden>
      <span className="cursor-beam" />
    </div>
  );
}
