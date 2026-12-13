"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ReviewCard from "./ReviewCard";
import { Stars } from "./Stars";
import { fmtRating, reviewsWord, type PublicReviewsPage } from "@/lib/reviews";

/**
 * Последние отзывы на главной, под hero. Пока опубликованных отзывов нет — блока нет совсем.
 * Грузится после интро (главная — статическая оболочка, 3D не ждёт базу).
 */
export default function HomeReviews() {
  const [data, setData] = useState<PublicReviewsPage | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/reviews?limit=3", { cache: "no-store", signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PublicReviewsPage | null) => d && setData(d))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);
  if (!data || data.items.length === 0) return null;
  return (
    <section className="home-reviews section" aria-labelledby="home-reviews-title">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6 md:mb-14">
        <div>
          <p className="font-mono mb-5 text-[12px] uppercase tracking-[0.14em] text-[var(--label)]">Отзывы</p>
          <h2 id="home-reviews-title" className="font-display text-[clamp(28px,3.6vw,56px)] font-medium leading-[1.04] tracking-[-0.035em]">
            Что говорят клиенты
          </h2>
        </div>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2 text-[15px]">
            <Stars value={data.summary.average} />
            <span className="font-display text-[22px] font-medium">{fmtRating(data.summary.average)}</span>
            <span className="muted">
              · {data.summary.count} {reviewsWord(data.summary.count)}
            </span>
          </span>
        </div>
      </div>
      <div className="home-reviews-grid">
        {data.items.map((r) => (
          <ReviewCard key={r.id} author={r.author} rating={r.rating} text={r.text} date={r.date} photos={r.photos} reply={null} clamp />
        ))}
      </div>
      <div className="mt-10 flex justify-center">
        <Link href="/work" className="btn-ghost">
          Кейсы и отзывы <span aria-hidden className="ml-2">→</span>
        </Link>
      </div>
    </section>
  );
}
