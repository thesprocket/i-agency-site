"use client";

import { useState } from "react";
import Gallery from "@/components/reviews/Gallery";

/** Живой отзыв под кейсом: слова клиента из переписки, его контакт и скриншот — всё с разрешения клиента. */
export type CaseReviewData = {
  /** Короткая цитата для карточки — дословно из отзыва. */
  quote: string;
  /** Полный текст отзыва, абзацами, дословно. */
  full: string[];
  name: string;
  role: string;
  /** Юзернейм в Telegram без «@» — если клиент разрешил его показать. */
  telegram?: string;
  /** Телефон в формате +7XXXXXXXXXX — если клиент разрешил его показать. */
  phone?: string;
  /** Скриншоты переписки (файлы в public/work/reviews). */
  shots: { src: string; width: number; height: number }[];
};

/** +79152486949 → +7 915 248-69-49 */
function formatPhone(p: string) {
  const m = p.match(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+7 ${m[1]} ${m[2]}-${m[3]}-${m[4]}` : p;
}

export default function CaseReview({ review, project }: { review: CaseReviewData; project: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const photos = review.shots.map((s, i) => ({ id: i, src: s.src, thumb: s.src, width: s.width, height: s.height }));
  return (
    <figure className="case-review">
      <div className="case-review-main">
        <button type="button" className="case-review-shot" onClick={() => setOpen(0)} aria-label={`Скриншот переписки с клиентом ${project} — открыть на весь экран`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- статичный файл из public */}
          <img src={review.shots[0].src} alt="" width={review.shots[0].width} height={review.shots[0].height} loading="lazy" decoding="async" />
        </button>
        <div className="min-w-0">
          <span className="font-mono block text-[12px] uppercase tracking-[0.12em] text-[var(--label)]">Отзыв клиента</span>
          <blockquote className="case-review-quote">«{review.quote}»</blockquote>
          <figcaption className="case-review-who">
            <span>
              <b>{review.name}</b> · {review.role}
            </span>
            {review.telegram && (
              <a href={`https://t.me/${review.telegram}`} target="_blank" rel="noopener noreferrer" className="case-review-tg">
                @{review.telegram}
              </a>
            )}
            {review.phone && (
              <a href={`tel:${review.phone}`} className="case-review-tg">
                {formatPhone(review.phone)}
              </a>
            )}
          </figcaption>
        </div>
      </div>
      <div className="case-review-more">
        <details>
          <summary>Читать полностью</summary>
          <div className="case-review-full">
            {review.full.map((p) => (
              <p key={p.slice(0, 24)}>{p}</p>
            ))}
          </div>
        </details>
        <button type="button" className="case-review-link" onClick={() => setOpen(0)}>
          Скриншот переписки <span aria-hidden>↗</span>
        </button>
      </div>
      {open != null && <Gallery photos={photos} start={open} label={`Переписка с клиентом ${project}`} onClose={() => setOpen(null)} />}
    </figure>
  );
}
