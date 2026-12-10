"use client";

import { useCallback, useEffect, useState } from "react";
import PhotoPicker, { type PickedPhoto } from "./PhotoPicker";
import ReviewCard from "@/components/reviews/ReviewCard";
import { StarsInput } from "@/components/reviews/Stars";
import {
  REVIEW_STATUS_NAMES,
  REVIEW_TEXT_MAX,
  REVIEW_TEXT_MIN,
  cleanText,
  fmtReviewDate,
  reviewProblem,
  textLength,
  type MyReview,
  type ReviewPhoto,
} from "@/lib/reviews";

type State = { canReview: boolean; review: MyReview | null; uploads: ReviewPhoto[] };
const BADGE = { pending: "is-warn", published: "is-ok", rejected: "is-bad" } as const;

async function send<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) {
    const err = new Error(data.message || `Ошибка ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data;
}

const asPicked = (p: ReviewPhoto, attached: boolean): PickedPhoto => ({ key: `p${p.id}`, attached, status: "done", progress: 1, preview: "", photo: p });

/** «Мои отзывы» в кабинете: форма (оценка, текст, фото), статус модерации, правка и удаление. */
export default function MyReviews({ onAuthLost }: { onAuthLost: () => void }) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    send<State>("GET", "/api/cabinet/reviews?seen=1")
      .then(setState)
      .catch((e: Error & { status?: number }) => (e.status === 401 ? onAuthLost() : setError(e.message)));
  }, [onAuthLost]);
  useEffect(() => {
    const t = window.setTimeout(load, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  if (error) return <p className="form-error">{error}</p>;
  if (!state) return <p className="muted">Загрузка…</p>;
  if (!state.canReview) return <p className="muted text-[15px]">Оставить отзыв можно после сдачи сайта.</p>;

  const r = state.review;
  if (!r || editing)
    return (
      <ReviewForm
        review={r}
        uploads={state.uploads}
        onCancel={r ? () => setEditing(false) : undefined}
        onSaved={(review) => {
          setState({ ...state, review, uploads: [] });
          setEditing(false);
        }}
        onAuthLost={onAuthLost}
      />
    );

  const remove = async () => {
    if (!confirm("Удалить отзыв вместе с фото? Отменить это нельзя.")) return;
    try {
      await send("POST", "/api/cabinet/reviews", { action: "delete" });
      setState({ ...state, review: null, uploads: [] });
    } catch (e) {
      alert((e as Error).message);
    }
  };

  return (
    <div className="max-w-[760px]">
      {r.statusChanged && (
        <p className="card mb-4 text-[15px]" role="status">
          {r.status === "published" ? "Ваш отзыв опубликован — спасибо!" : r.status === "rejected" ? "Отзыв не прошёл модерацию — причина ниже." : "Статус отзыва изменился."}
        </p>
      )}
      <ReviewCard author={r.author} rating={r.rating} text={r.text} date={r.publishedAt} photos={r.photos} reply={r.reply}>
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-5">
          <span className={`badge ${BADGE[r.status]}`}>{REVIEW_STATUS_NAMES[r.status]}</span>
          <span className="muted text-[13px]">Изменён {fmtReviewDate(r.updatedAt)}</span>
        </div>
        {r.status === "rejected" && r.rejectReason && (
          <p className="mt-3 text-[15px] leading-relaxed">
            <span className="muted">Причина: </span>
            {r.rejectReason}
          </p>
        )}
        {r.status === "pending" && <p className="muted mt-3 text-[14px]">Команда проверит отзыв и опубликует его на странице «Отзывы».</p>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="btn-sm" onClick={() => setEditing(true)}>
            Изменить
          </button>
          <button type="button" className="btn-sm" onClick={remove}>
            Удалить
          </button>
        </div>
        {r.status === "published" && <p className="muted mt-3 text-[13px]">После изменения отзыв снова уйдёт на модерацию и до проверки будет скрыт с сайта.</p>}
      </ReviewCard>
    </div>
  );
}

function ReviewForm({
  review,
  uploads,
  onCancel,
  onSaved,
  onAuthLost,
}: {
  review: MyReview | null;
  uploads: ReviewPhoto[];
  onCancel?: () => void;
  onSaved: (r: MyReview) => void;
  onAuthLost: () => void;
}) {
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [text, setText] = useState(review?.text ?? "");
  const [photos, setPhotos] = useState<PickedPhoto[]>(() => [...(review?.photos.map((p) => asPicked(p, true)) ?? []), ...uploads.map((p) => asPicked(p, false))]);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const len = textLength(cleanText(text, REVIEW_TEXT_MAX + 10));
  const problem = reviewProblem(rating, cleanText(text, REVIEW_TEXT_MAX + 10));
  const uploading = photos.some((p) => p.status === "queued" || p.status === "uploading");
  const failed = photos.some((p) => p.status === "error");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (problem || uploading) return;
    if (failed) return setError("Уберите фото с ошибкой или загрузите его заново");
    setSaving(true);
    try {
      const body = { action: review ? "update" : "create", rating, text, photos: photos.filter((p) => p.photo).map((p) => p.photo!.id) };
      const res = await send<{ review: MyReview }>("POST", "/api/cabinet/reviews", body);
      onSaved(res.review);
    } catch (err) {
      if ((err as Error & { status?: number }).status === 401) return onAuthLost();
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="card max-w-[760px]" onSubmit={submit} noValidate>
      <h2 className="portal-h2">{review ? "Изменить отзыв" : "Оставить отзыв"}</h2>
      <p className="muted mt-2 text-[14px] leading-relaxed">
        Отзыв появится на странице «Отзывы» после проверки. Под ним будет название проекта — без вашего имени и контактов.
      </p>

      <div className="mt-6">
        <p className="mb-2 text-[14px] font-semibold">
          Оценка <span aria-hidden>*</span>
        </p>
        <StarsInput value={rating} onChange={setRating} invalid={tried && !rating} />
        {tried && !rating && <p className="form-error mt-2">Поставьте оценку</p>}
      </div>

      <label className="mt-6 block">
        <span className="mb-2 block text-[14px] font-semibold">
          Текст отзыва <span aria-hidden>*</span>
        </span>
        <textarea
          className="input min-h-[160px] leading-relaxed"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={REVIEW_TEXT_MAX + 200}
          placeholder="Что понравилось, что можно сделать лучше, каким получился сайт"
          aria-invalid={tried && rating > 0 && !!problem}
          aria-describedby="review-count"
        />
      </label>
      <p id="review-count" className={`mt-2 text-[13px] tabular-nums ${len > REVIEW_TEXT_MAX || (tried && len < REVIEW_TEXT_MIN) ? "form-error" : "muted"}`}>
        {len} / {REVIEW_TEXT_MAX} · не меньше {REVIEW_TEXT_MIN} символов
      </p>
      {tried && rating > 0 && problem && <p className="form-error mt-1">{problem}</p>}

      <div className="mt-6">
        <p className="mb-2 text-[14px] font-semibold">Фото</p>
        <PhotoPicker items={photos} setItems={setPhotos} />
      </div>

      {error && (
        <p className="form-error mt-5" role="alert">
          {error}
        </p>
      )}
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary !px-6 !py-3" disabled={saving || uploading}>
          {saving ? "Отправляем…" : uploading ? "Загружаем фото…" : review ? "Сохранить и отправить на проверку" : "Отправить отзыв"}
        </button>
        {onCancel && (
          <button type="button" className="btn-sm" onClick={onCancel}>
            Отмена
          </button>
        )}
      </div>
    </form>
  );
}
