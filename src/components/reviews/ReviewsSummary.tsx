import { Stars } from "./Stars";
import { fmtRating, reviewsWord, type ReviewSummary } from "@/lib/reviews";

/** Сводка: средняя оценка, число отзывов и распределение по звёздам. */
export default function ReviewsSummary({ summary }: { summary: ReviewSummary }) {
  const max = Math.max(1, ...summary.dist);
  return (
    <div className="reviews-summary card">
      <div>
        <p className="font-display text-[clamp(48px,6vw,80px)] font-medium leading-none tracking-[-0.04em]">{fmtRating(summary.average)}</p>
        <Stars value={summary.average} size={18} className="mt-3" />
        <p className="muted mt-2 text-[14px]">
          {summary.count} {reviewsWord(summary.count)}
        </p>
      </div>
      <ul className="bars !mt-0" aria-label="Распределение оценок">
        {[5, 4, 3, 2, 1].map((s) => (
          <li key={s} className="bar-row">
            <span className="bar-label">{s} ★</span>
            <span className="muted tabular-nums">{summary.dist[s - 1]}</span>
            <span className="bar" aria-hidden>
              <span style={{ width: `${(summary.dist[s - 1] / max) * 100}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
