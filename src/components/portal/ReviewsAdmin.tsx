"use client";

import { useCallback, useEffect, useState } from "react";
import ReviewCard from "@/components/reviews/ReviewCard";
import { api, fmtDateTime } from "@/lib/portal";
import { REVIEW_AUTHOR_MAX, REVIEW_REASON_MAX, REVIEW_REPLY_MAX, REVIEW_STATUS_NAMES, type AdminReview, type ReviewStatus } from "@/lib/reviews";

type Data = { items: AdminReview[]; counts: Record<ReviewStatus, number> };
const BADGE = { pending: "is-warn", published: "is-ok", rejected: "is-bad" } as const;
const FILTERS: { id: ReviewStatus | ""; label: string }[] = [
  { id: "pending", label: "На модерации" },
  { id: "published", label: "Опубликованы" },
  { id: "rejected", label: "Отклонены" },
  { id: "", label: "Все" },
];

/** Модерация отзывов: фильтр по статусу, одобрить, отклонить с причиной, ответ компании, подпись, удалить. */
export default function ReviewsAdmin({ onAuthLost }: { onAuthLost: () => void }) {
  const [status, setStatus] = useState<ReviewStatus | "">("pending");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (s: ReviewStatus | "") => {
      api<Data>(`/api/admin/reviews${s ? `?status=${s}` : ""}`)
        .then((d) => (setData(d), setError(null)))
        .catch((e: Error & { status?: number }) => (e.status === 401 ? onAuthLost() : setError(e.message)));
    },
    [onAuthLost],
  );
  useEffect(() => {
    const t = window.setTimeout(() => load(status), 0);
    return () => window.clearTimeout(t);
  }, [load, status]);

  const act = async (body: Record<string, unknown>) => {
    try {
      setData(await api<Data>("/api/admin/reviews", { ...body, status }));
      return true;
    } catch (e) {
      if ((e as Error & { status?: number }).status === 401) onAuthLost();
      else alert((e as Error).message);
      return false;
    }
  };

  const total = data ? data.counts.pending + data.counts.published + data.counts.rejected : 0;
  return (
    <>
      <h1 className="portal-h1">Отзывы</h1>
      <p className="muted mt-4 max-w-[64ch] text-[15px] leading-relaxed">
        Клиенты оставляют отзыв в кабинете после сдачи сайта. На сайте видны только опубликованные. Подпись — название проекта: проверьте, что в ней нет имени
        и контактов. Текст отзыва не редактируем — если в нём контакты или чужие данные, отклоните с причиной.
      </p>
      <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Фильтр по статусу">
        {FILTERS.map((f) => (
          <button key={f.id || "all"} type="button" className={`btn-sm ${status === f.id ? "is-on" : ""}`} aria-pressed={status === f.id} onClick={() => setStatus(f.id)}>
            {f.label} <span className="tabular-nums opacity-70">{data ? (f.id ? data.counts[f.id] : total) : ""}</span>
          </button>
        ))}
      </div>
      {error && <p className="form-error mt-6">{error}</p>}
      {!data && !error && <p className="muted mt-8">Загрузка…</p>}
      {data && data.items.length === 0 && <p className="muted mt-8 text-[15px]">{status ? "Здесь пусто." : "Отзывов пока нет."}</p>}
      <div className="mt-8 grid gap-4">
        {data?.items.map((r) => <AdminCard key={`${r.id}-${r.updatedAt}-${r.status}`} r={r} act={act} />)}
      </div>
    </>
  );
}

function AdminCard({ r, act }: { r: AdminReview; act: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [mode, setMode] = useState<"" | "reject" | "reply" | "author">("");
  const [value, setValue] = useState("");
  const open = (m: typeof mode, v: string) => (setMode(m), setValue(v));
  const save = async () => {
    const field = mode === "reject" ? "reason" : mode;
    if (await act({ action: mode, id: r.id, [field]: value })) setMode("");
  };

  return (
    <ReviewCard author={r.author} rating={r.rating} text={r.text} date={r.publishedAt} photos={r.photos} reply={r.reply}>
      <div className="mt-6 border-t border-[var(--line)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`badge ${BADGE[r.status]}`}>{REVIEW_STATUS_NAMES[r.status]}</span>
          <a className="badge" href={`#p=${r.projectId}`}>
            {r.projectTitle}
          </a>
          <span className="muted text-[13px]">
            Клиент {r.clientLogin} · отправлен {fmtDateTime(r.createdAt)}
            {r.updatedAt !== r.createdAt ? ` · изменён ${fmtDateTime(r.updatedAt)}` : ""}
          </span>
        </div>
        {r.status === "rejected" && r.rejectReason && <p className="mt-3 text-[14px]"><span className="muted">Причина отказа: </span>{r.rejectReason}</p>}

        {mode ? (
          <div className="mt-4">
            <label className="mb-2 block text-[14px] font-semibold">
              {mode === "reject" ? "Причина отказа (её увидит клиент)" : mode === "reply" ? "Ответ компании (пустой — убрать ответ)" : "Подпись под отзывом"}
            </label>
            {mode === "author" ? (
              <input className="input" value={value} maxLength={REVIEW_AUTHOR_MAX} onChange={(e) => setValue(e.target.value)} />
            ) : (
              <textarea
                className="input min-h-[110px] leading-relaxed"
                value={value}
                maxLength={mode === "reject" ? REVIEW_REASON_MAX : REVIEW_REPLY_MAX}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-sm is-on" onClick={save}>
                {mode === "reject" ? "Отклонить" : "Сохранить"}
              </button>
              <button type="button" className="btn-sm" onClick={() => setMode("")}>
                Отмена
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {r.status !== "published" && (
              <button type="button" className="btn-sm is-on" onClick={() => act({ action: "approve", id: r.id })}>
                Одобрить
              </button>
            )}
            {r.status !== "rejected" && (
              <button type="button" className="btn-sm" onClick={() => open("reject", "")}>
                Отклонить
              </button>
            )}
            <button type="button" className="btn-sm" onClick={() => open("reply", r.reply ?? "")}>
              {r.reply ? "Изменить ответ" : "Ответить"}
            </button>
            <button type="button" className="btn-sm" onClick={() => open("author", r.author)}>
              Подпись
            </button>
            <button
              type="button"
              className="btn-sm"
              onClick={() => confirm("Удалить отзыв вместе с фото? Отменить это нельзя.") && act({ action: "delete", id: r.id })}
            >
              Удалить
            </button>
          </div>
        )}
      </div>
    </ReviewCard>
  );
}
