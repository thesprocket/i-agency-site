"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import LoginForm from "./LoginForm";
import ProjectBoard from "./ProjectBoard";
import Analytics from "./Analytics";
import MyReviews from "./MyReviews";
import { TELEGRAM } from "@/lib/content";
import { setAuthHint } from "@/lib/authHint";
import { api, fmtDate, type ProjectView } from "@/lib/portal";

/**
 * Кабинет клиента. Всё только для чтения, данные отдаёт сервер после проверки сессии.
 * Пока сайт в работе — этапы, прогресс и требования; после сдачи — аналитика сайта.
 * После сдачи две вкладки: «Статистика» и «Мои отзывы» (отзыв о проекте, модерация — docs/portal.md).
 * Блока «Хостинг» в кабинете нет (убран по решению руководителя 7 декабря 2026): учёт хостинга — только в панели администратора.
 */
export default function CabinetApp() {
  const [state, setState] = useState<{ login: string; project: ProjectView } | null | undefined>(undefined);

  const load = useCallback(() => {
    api<{ login: string; project: ProjectView }>("/api/cabinet/me")
      .then((r) => {
        setAuthHint("client", true);
        setState({ login: r.login, project: r.project });
      })
      .catch((e: Error & { status?: number }) => {
        // Сессии нет или она истекла — шапка снова показывает «Войти». Сбой сети подпись не меняет.
        if (e.status === 401) setAuthHint("client", false);
        setState(null);
      });
  }, []);
  useEffect(() => {
    const t = window.setTimeout(load, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  if (state === undefined) return <p className="muted">Загрузка…</p>;
  if (state === null)
    return (
      <LoginForm
        endpoint="/api/cabinet/login"
        eyebrow="I-agency / Кабинет клиента"
        title="Ваш проект"
        hint={
          <>
            Введите данные от аккаунта либо пройдите{" "}
            <Link className="text-white underline decoration-1 underline-offset-4" href="/contact#quiz">
              бриф
            </Link>
            .
          </>
        }
        onDone={load}
      />
    );

  const { project } = state;
  const delivered = project.status === "delivered";
  const logout = async () => {
    await api("/api/cabinet/logout", {}).catch(() => {});
    setAuthHint("client", false);
    setState(null);
  };

  return (
    <>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow">
          Кабинет / {state.login}
        </p>
        <button type="button" className="btn-sm" onClick={logout}>
          Выйти
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge">{project.briefCode}</span>
        <span className={`badge ${delivered ? "is-strong" : ""}`}>{delivered ? "Сайт сдан" : "В работе"}</span>
      </div>
      <h1 className="portal-h1 mt-5">{project.title}</h1>

      {delivered ? (
        <>
          <p className="muted mt-4 max-w-[60ch] text-[15px] leading-relaxed">
            Сайт сдан {project.deliveredAt ? fmtDate(project.deliveredAt).replace(/\s*г\.$/, "") : ""}
            {project.siteUrl ? ` · ${project.siteUrl}` : ""}. Здесь — статистика посещений вашего сайта и ваш отзыв о работе.
          </p>
          <DeliveredTabs onAuthLost={() => (setAuthHint("client", false), setState(null))} />
        </>
      ) : (
        <>
          <p className="muted mt-4 max-w-[60ch] text-[15px] leading-relaxed">
            Здесь видно, на каком этапе ваш сайт и какие пожелания из брифа уже выполнены. Вопросы — в{" "}
            <a className="link-u text-white" href={`https://t.me/${TELEGRAM}`} target="_blank" rel="noreferrer">
              Telegram
            </a>
            .
          </p>
          <div className="mt-10">
            <ProjectBoard project={project} />
          </div>
        </>
      )}
    </>
  );
}

/** Вкладки кабинета после сдачи. Точка у «Мои отзывы» — модерация сменила статус отзыва, а клиент ещё не видел. */
function DeliveredTabs({ onAuthLost }: { onAuthLost: () => void }) {
  const [tab, setTab] = useState<"stats" | "reviews">(() => (typeof window !== "undefined" && window.location.hash === "#reviews" ? "reviews" : "stats"));
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    let alive = true;
    api<{ review: { statusChanged: boolean } | null }>("/api/cabinet/reviews")
      .then((r) => alive && setChanged(Boolean(r.review?.statusChanged)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const pick = (t: "stats" | "reviews") => {
    setTab(t);
    if (t === "reviews") setChanged(false);
    history.replaceState(null, "", t === "reviews" ? "#reviews" : location.pathname);
  };
  return (
    <>
      <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Разделы кабинета">
        <button type="button" role="tab" aria-selected={tab === "stats"} className={`btn-sm ${tab === "stats" ? "is-on" : ""}`} onClick={() => pick("stats")}>
          Статистика
        </button>
        <button type="button" role="tab" aria-selected={tab === "reviews"} className={`btn-sm ${tab === "reviews" ? "is-on" : ""}`} onClick={() => pick("reviews")}>
          Мои отзывы
          {changed && tab !== "reviews" && <span className="tab-dot" aria-label="статус изменился" />}
        </button>
      </div>
      <div className="mt-10" role="tabpanel">
        {tab === "stats" ? <Analytics endpoint="/api/cabinet/analytics" /> : <MyReviews onAuthLost={onAuthLost} />}
      </div>
    </>
  );
}
