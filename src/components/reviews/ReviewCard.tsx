"use client";

import { useState } from "react";
import Gallery from "./Gallery";
import { Stars } from "./Stars";
import { fmtReviewDate, type ReviewPhoto } from "@/lib/reviews";

type Props = {
  author: string;
  rating: number;
  text: string;
  date: number | null;
  photos: ReviewPhoto[];
  reply: string | null;
  /** Длинный текст сворачивается (публичный список). */
  clamp?: boolean;
  children?: React.ReactNode;
};

/**
 * Карточка отзыва. Текст выводится как текст (React экранирует), переносы строк — через white-space: pre-line.
 * Подпись — название проекта: имён и контактов на сайте нет.
 */
export default function ReviewCard({ author, rating, text, date, photos, reply, clamp, children }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const [full, setFull] = useState(!clamp || text.length <= 420);
  return (
    <article className="review-card">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Stars value={rating} />
        {date != null && (
          <time className="font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--label)]" dateTime={new Date(date).toISOString()}>
            {fmtReviewDate(date)}
          </time>
        )}
      </header>
      <p className="review-author font-display mt-4">{author}</p>
      <p className={`review-text mt-3 ${full ? "" : "is-clamped"}`}>{text}</p>
      {!full && (
        <button type="button" className="link-u mt-2 text-[14px]" onClick={() => setFull(true)}>
          Читать полностью
        </button>
      )}
      {photos.length > 0 && (
        <ul className="review-photos mt-5" aria-label="Фото к отзыву">
          {photos.map((p, i) => (
            <li key={p.id}>
              <button type="button" onClick={() => setOpen(i)} aria-label={`Открыть фото ${i + 1} из ${photos.length}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- миниатюра 480 px из нашего API */}
                <img src={p.thumb} alt="" width={96} height={96} loading="lazy" decoding="async" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {reply && (
        <div className="review-reply mt-5">
          <p className="eyebrow">Ответ I-agency</p>
          <p className="review-text mt-2">{reply}</p>
        </div>
      )}
      {children}
      {open != null && <Gallery photos={photos} start={open} label={`Отзыв: ${author}`} onClose={() => setOpen(null)} />}
    </article>
  );
}
