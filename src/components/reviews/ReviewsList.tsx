"use client";

import { useRef, useState } from "react";
import ReviewCard from "./ReviewCard";
import ReviewsSummary from "./ReviewsSummary";
import { REVIEW_SORTS, type PublicReviewsPage, type ReviewSort } from "@/lib/reviews";

/** Публичный список: сортировка, «только с фото», подгрузка по 10. Первая страница приходит с сервера. */
export default function ReviewsList({ initial }: { initial: PublicReviewsPage }) {
  const [sort, setSort] = useState<ReviewSort>("new");
  const [withPhotos, setWithPhotos] = useState(false);
  const [items, setItems] = useState(initial.items);
  const [hasMore, setHasMore] = useState(initial.hasMore);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState<"list" | "more" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = async (next: { sort: ReviewSort; withPhotos: boolean; page: number }) => {
    const my = ++seq.current;
    setLoading(next.page === 1 ? "list" : "more");
    setError(null);
    try {
      const q = new URLSearchParams({ sort: next.sort, page: String(next.page), ...(next.withPhotos ? { photos: "1" } : {}) });
      const res = await fetch(`/api/reviews?${q}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as PublicReviewsPage;
      if (my !== seq.current) return;
      setItems((prev) => (next.page === 1 ? data.items : [...prev, ...data.items]));
      setHasMore(data.hasMore);
      setPage(next.page);
    } catch {
      if (my === seq.current) setError("Не удалось загрузить отзывы. Проверьте соединение и попробуйте ещё раз.");
    } finally {
      if (my === seq.current) setLoading(null);
    }
  };

  if (initial.summary.count === 0)
    return (
      <div className="card text-center">
        <p className="portal-h2">Отзывов пока нет</p>
        <p className="muted mx-auto mt-3 max-w-[46ch] text-[15px] leading-relaxed">
          Клиенты оставляют отзывы в личном кабинете после сдачи сайта. Скоро здесь появятся первые.
        </p>
      </div>
    );

  return (
    <div className="reviews-layout">
      <aside className="reviews-aside">
        <ReviewsSummary summary={initial.summary} />
      </aside>
      <div>
        <div className="reviews-tools" role="group" aria-label="Порядок и фильтр отзывов">
          {REVIEW_SORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`btn-sm ${sort === s.id ? "is-on" : ""}`}
              aria-pressed={sort === s.id}
              onClick={() => (setSort(s.id), load({ sort: s.id, withPhotos, page: 1 }))}
            >
              {s.label}
            </button>
          ))}
          <label className="reviews-check">
            <input type="checkbox" checked={withPhotos} onChange={(e) => (setWithPhotos(e.target.checked), load({ sort, withPhotos: e.target.checked, page: 1 }))} />
            Только с фото
          </label>
        </div>
        <div className={`reviews-items ${loading === "list" ? "is-loading" : ""}`} aria-busy={loading !== null} aria-live="polite">
          {items.map((r) => (
            <ReviewCard key={r.id} author={r.author} rating={r.rating} text={r.text} date={r.date} photos={r.photos} reply={r.reply} clamp />
          ))}
          {items.length === 0 && loading === null && !error && <p className="card muted text-[15px]">Отзывов с фото пока нет.</p>}
        </div>
        {error && <p className="form-error mt-4">{error}</p>}
        {hasMore && (
          <div className="mt-8 flex justify-center">
            <button type="button" className="btn-ghost" disabled={loading !== null} onClick={() => load({ sort, withPhotos, page: page + 1 })}>
              {loading === "more" ? "Загрузка…" : "Показать ещё"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
