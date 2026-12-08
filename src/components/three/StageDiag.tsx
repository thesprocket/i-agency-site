"use client";

import { useEffect, useRef } from "react";

/**
 * Диагностика 3D на телефоне: https://i-agency-web.ru/?t=4&diag=1 — кадр подписи интро стоит на месте,
 * место знака из DOM обведено красным, внизу — реальные размеры окна и холста. Скриншот с телефона
 * сразу показывает, где расходятся DOM и 3D (так разбирали сдвиг знака в Safari, 8 декабря 2026).
 * Без ?diag=1 ничего не рисует.
 */
export default function StageDiag() {
  const out = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("diag")) return;
    const pre = out.current;
    if (!pre) return;
    pre.hidden = false;
    const style = document.createElement("style");
    style.textContent = ".cap-logo{outline:1px solid red;outline-offset:0}";
    document.head.appendChild(style);
    const f = (r?: DOMRect) => (r ? `${r.left.toFixed(0)},${r.top.toFixed(0)} ${r.width.toFixed(0)}×${r.height.toFixed(0)}` : "—");
    const tick = () => {
      const cv = document.querySelector<HTMLCanvasElement>(".stage-canvas canvas");
      const vv = window.visualViewport;
      pre.textContent = [
        `окно ${innerWidth}×${innerHeight}  vv ${vv ? `${vv.width.toFixed(0)}×${vv.height.toFixed(0)} +${vv.offsetTop.toFixed(0)}` : "—"}  html ${document.documentElement.clientHeight}  dpr ${devicePixelRatio}`,
        `рамка ${f(document.querySelector(".stage-canvas")?.getBoundingClientRect())}`,
        `холст ${f(cv?.getBoundingClientRect())}  буфер ${cv ? `${cv.width}×${cv.height}` : "—"}`,
        `знак  ${f(document.querySelector(".cap-logo")?.getBoundingClientRect())}`,
      ].join("\n");
    };
    tick();
    const id = window.setInterval(tick, 300);
    return () => {
      window.clearInterval(id);
      style.remove();
    };
  }, []);
  return (
    <pre
      ref={out}
      hidden
      className="pointer-events-none fixed left-2 right-2 top-24 z-50 whitespace-pre-wrap rounded bg-black/80 p-2 font-sans text-[11px] leading-snug text-white"
    />
  );
}
