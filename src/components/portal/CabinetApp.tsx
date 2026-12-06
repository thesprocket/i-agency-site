"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import LoginForm from "./LoginForm";
import ProjectBoard from "./ProjectBoard";
import Analytics from "./Analytics";
import HostingBlock from "./HostingBlock";
import { TELEGRAM } from "@/lib/content";
import { setAuthHint } from "@/lib/authHint";
import { api, fmtDate, type ProjectView } from "@/lib/portal";

/**
 * Кабинет клиента. Всё только для чтения, данные отдаёт сервер после проверки сессии.
 * Пока сайт в работе — этапы, прогресс и требования; после сдачи — аналитика сайта.
 * Блок «Хостинг» (данные хостинга и кнопка «Перейти на хостинг») виден всегда.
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
            {project.siteUrl ? ` · ${project.siteUrl}` : ""}. Здесь — статистика посещений вашего сайта.
          </p>
          <HostingBlock />
          <div className="mt-12">
            <Analytics endpoint="/api/cabinet/analytics" />
          </div>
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
          <HostingBlock />
        </>
      )}
    </>
  );
}
