"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReviewPhoto } from "@/lib/reviews";

/**
 * Фото отзыва на весь экран: нативный <dialog> (Esc закрывает, фокус остаётся внутри),
 * стрелки ← → на клавиатуре, свайп на телефоне, счётчик «2 / 5».
 */
export default function Gallery({ photos, start, label, onClose }: { photos: ReviewPhoto[]; start: number; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(start);
  const touch = useRef<number | null>(null);
  const many = photos.length > 1;
  const go = useCallback((d: number) => setI((v) => (v + d + photos.length) % photos.length), [photos.length]);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    dlg.showModal();
    return () => dlg.close();
  }, []);

  const p = photos[i];
  return (
    <dialog
      ref={ref}
      className="gallery"
      aria-label={`${label}: фото ${i + 1} из ${photos.length}`}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      onKeyDown={(e) => {
        if (!many) return;
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current == null || !many) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- фото из нашего API, уже сжато до 1600 px */}
      <img key={p.id} src={p.src} alt={`Фото ${i + 1} из ${photos.length}`} width={p.width} height={p.height} className="gallery-img" />
      <button type="button" className="gallery-btn gallery-close" aria-label="Закрыть" onClick={() => ref.current?.close()} autoFocus>
        ✕
      </button>
      {many && (
        <>
          <button type="button" className="gallery-btn gallery-prev" aria-label="Предыдущее фото" onClick={() => go(-1)}>
            ←
          </button>
          <button type="button" className="gallery-btn gallery-next" aria-label="Следующее фото" onClick={() => go(1)}>
            →
          </button>
          <span className="gallery-count font-mono" aria-hidden>
            {i + 1} / {photos.length}
          </span>
        </>
      )}
    </dialog>
  );
}
