"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import LoginForm from "./LoginForm";
import { RecoveryModal, TwoFactorSetup } from "./TwoFactor";
import ProjectBoard from "./ProjectBoard";
import Analytics from "./Analytics";
import HostingAdmin from "./HostingAdmin";
import ReviewsAdmin from "./ReviewsAdmin";
import { setAuthHint } from "@/lib/authHint";
import { SITE_URL } from "@/lib/site";
import { api, fmtDate, fmtDateTime, fmtPct, type BriefItem, type ProjectListItem, type ProjectView } from "@/lib/portal";

// Текущий экран админки хранится в адресе после # (#p=12 — проект, #brief=BR-0001 — поиск брифа).
const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash, () => "");
const go = (hash: string) => {
  window.location.hash = hash;
  window.scrollTo({ top: 0 });
};

type Creds = { login: string; password: string; title: string };

export default function AdminApp() {
  const [me, setMe] = useState<string | null | undefined>(undefined);
  const [setup, setSetup] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [creds, setCreds] = useState<Creds | null>(null);
  const hash = useHash();

  const check = useCallback(() => {
    api<{ login: string; setup?: boolean }>("/api/admin/me")
      .then((r) => {
        setAuthHint("admin", !r.setup);
        setSetup(Boolean(r.setup));
        setMe(r.login);
      })
      .catch((e: Error & { status?: number }) => {
        if (e.status === 401) setAuthHint("admin", false);
        setMe(null);
      });
  }, []);
  useEffect(() => {
    const t = window.setTimeout(check, 0);
    return () => window.clearTimeout(t);
  }, [check]);

  if (me === undefined) return <p className="muted">Загрузка…</p>;
  if (me === null)
    return (
      <LoginForm
        endpoint="/api/admin/login"
        eyebrow="I-agency / Панель администратора"
        title="Вход для команды"
        hint="Только для аккаунтов студии. Вход в два шага: пароль и код из приложения на телефоне. После 5 неверных попыток вход блокируется на 15 минут."
        onDone={check}
      />
    );

  const logout = async () => {
    await api("/api/admin/logout", {}).catch(() => {});
    setAuthHint("admin", false);
    setMe(null);
  };

  // Пароль верный, но 2FA ещё не подключена: пока не подключит, панель не открывается (сервер тоже не пустит).
  if (setup) return <TwoFactorSetup login={me} onDone={check} onLogout={logout} />;

  // Сервер ответил 401 посреди работы: сессия истекла — и в шапке снова «Войти».
  const authLost = () => {
    setAuthHint("admin", false);
    setMe(null);
  };
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const projectId = Number(params.get("p"));
  const hosting = params.has("hosting");
  const reviews = params.has("reviews");

  return (
    <>
      <div className="mb-10 flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow">
          Панель администратора / {me}
        </p>
        <div className="flex flex-wrap gap-2">
          {(projectId > 0 || hosting || reviews) && (
            <button type="button" className="btn-sm" onClick={() => go("")}>
              ← Все брифы и проекты
            </button>
          )}
          {!hosting && (
            <button type="button" className="btn-sm" onClick={() => go("hosting")}>
              Хостинг клиентов
            </button>
          )}
          {!reviews && (
            <button type="button" className="btn-sm" onClick={() => go("reviews")}>
              Отзывы
            </button>
          )}
          <button type="button" className="btn-sm" onClick={() => setRecovery(true)}>
            Резервные коды
          </button>
          <button type="button" className="btn-sm" onClick={logout}>
            Выйти
          </button>
        </div>
      </div>
      {recovery && <RecoveryModal onClose={() => setRecovery(false)} />}

      {hosting ? (
        <HostingAdmin onAuthLost={authLost} />
      ) : reviews ? (
        <ReviewsAdmin onAuthLost={authLost} />
      ) : projectId > 0 ? (
        <ProjectScreen key={projectId} id={projectId} onCreds={setCreds} onAuthLost={authLost} />
      ) : (
        <Dashboard initialQuery={params.get("brief") ?? ""} onCreds={setCreds} onAuthLost={authLost} />
      )}

      {creds && <CredsModal creds={creds} onClose={() => setCreds(null)} />}
    </>
  );
}

// ───────── главная админки: поиск брифа и списки ─────────
function Dashboard({ initialQuery, onCreds, onAuthLost }: { initialQuery: string; onCreds: (c: Creds) => void; onAuthLost: () => void }) {
  const [q, setQ] = useState(initialQuery);
  const [found, setFound] = useState<BriefItem | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [data, setData] = useState<{ briefs: BriefItem[]; projects: ProjectListItem[] } | null>(null);

  const load = useCallback(() => {
    api<{ briefs: BriefItem[]; projects: ProjectListItem[] }>("/api/admin/briefs")
      .then(setData)
      .catch((e: Error & { status?: number }) => e.status === 401 && onAuthLost());
  }, [onAuthLost]);

  const search = useCallback(async (value: string) => {
    if (!value.trim()) return;
    setSearchError(null);
    try {
      const r = await api<{ brief: BriefItem }>(`/api/admin/briefs?q=${encodeURIComponent(value)}`);
      setFound(r.brief);
    } catch (e) {
      setFound(null);
      setSearchError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      load();
      if (initialQuery) search(initialQuery);
    }, 0);
    return () => window.clearTimeout(t);
  }, [load, search, initialQuery]);

  const take = async (code: string) => {
    try {
      const r = await api<{ projectId: number; login: string; password: string; project: ProjectView }>("/api/admin/project", { action: "take", code });
      onCreds({ login: r.login, password: r.password, title: `Проект ${r.project.title} создан` });
      go(`p=${r.projectId}`);
    } catch (e) {
      alert((e as Error).message);
    }
  };

  const fresh = data?.briefs.filter((b) => !b.projectId) ?? [];
  const active = data?.projects.filter((p) => p.status === "active") ?? [];
  const delivered = data?.projects.filter((p) => p.status === "delivered") ?? [];

  return (
    <>
      <h1 className="portal-h1">Брифы и проекты</h1>
      <form
        className="mt-8 flex max-w-[560px] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search(q);
        }}
      >
        <input className="input" placeholder="Номер брифа, например BR-0001" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Номер брифа" />
        <button type="submit" className="btn-primary !px-6 !py-3">
          Найти
        </button>
      </form>
      {searchError && <p className="form-error mt-4">{searchError}</p>}
      {found && (
        <div className="mt-6">
          <BriefCard brief={found} onTake={take} />
        </div>
      )}

      <div className="grid-2 mt-12">
        <section className="card">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Новые брифы</p>
            <span className="badge">{fresh.length}</span>
          </div>
          <div className="mt-3">
            {fresh.map((b) => (
              <button key={b.id} type="button" className="list-row" onClick={() => (setQ(b.code), setFound(b), setSearchError(null))}>
                <span className="font-mono text-[13px]">{b.code}</span>
                <span className="list-title min-w-0 truncate text-[14px]">{b.summary}</span>
                <span className="list-sub muted text-[12px]">{fmtDateTime(b.createdAt)}</span>
              </button>
            ))}
            {data && fresh.length === 0 && <p className="muted py-3 text-[14px]">Новых брифов нет.</p>}
          </div>
        </section>

        <section className="card">
          <div className="flex items-center justify-between">
            <p className="eyebrow">В работе</p>
            <span className="badge">{active.length}</span>
          </div>
          <ProjectRows items={active} empty="Проектов в работе нет." />
          {delivered.length > 0 && (
            <>
              <p className="eyebrow mt-8">Сданные</p>
              <ProjectRows items={delivered} empty="" />
            </>
          )}
        </section>
      </div>

      <AdminLog />
    </>
  );
}

type LogItem = { id: number; admin: string; action: string; projectId: number | null; projectTitle: string | null; detail: string; at: number };

const ACTION_NAMES: Record<string, string> = {
  login: "Вход в панель администратора",
  loginRecovery: "Вход по резервному коду",
  loginSetup: "Вход по паролю для подключения 2FA",
  "2faOn": "Подключил вход по коду (2FA)",
  "2faRecovery": "Получил новые резервные коды",
  "2faReset": "2FA сброшена командой на сервере",
  logout: "Выход",
  take: "Взял бриф в работу",
  resetPassword: "Выдал новый пароль клиенту",
  rename: "Переименовал проект",
  setStage: "Сделал этап текущим",
  toggleStage: "Закрыл / открыл этап",
  addTask: "Добавил задачу",
  toggleTask: "Отметил задачу",
  deleteTask: "Удалил задачу",
  addRequirement: "Добавил требование",
  toggleRequirement: "Отметил требование",
  deleteRequirement: "Удалил требование",
  addComment: "Написал комментарий",
  deleteComment: "Удалил комментарий",
  deliver: "Отметил сайт сданным",
  setSiteUrl: "Изменил адрес сайта",
  reopen: "Вернул проект в работу",
  hostingCreate: "Хостинг: добавил сайт",
  hostingUpdate: "Хостинг: изменил данные сайта",
  hostingDelete: "Хостинг: удалил сайт",
  hostingConfirm: "Хостинг: подтвердил логин клиента",
  hostingReject: "Хостинг: отклонил логин клиента",
  hostingHandle: "Хостинг: отметил обработанным",
  reviewApprove: "Отзыв: опубликовал",
  reviewReject: "Отзыв: отклонил",
  reviewReply: "Отзыв: ответ компании",
  reviewAuthor: "Отзыв: изменил подпись",
  reviewDelete: "Отзыв: удалил",
};

/** Журнал действий админов: последние 50 записей. */
function AdminLog() {
  const [log, setLog] = useState<LogItem[] | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => {
      api<{ log: LogItem[] }>("/api/admin/log")
        .then((r) => setLog(r.log))
        .catch(() => setLog([]));
    }, 0);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <section className="card mt-4">
      <p className="eyebrow">Журнал действий</p>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Когда</th>
              <th>Кто</th>
              <th>Что</th>
              <th>Проект</th>
            </tr>
          </thead>
          <tbody>
            {log?.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap">{fmtDateTime(l.at)}</td>
                <td>{l.admin}</td>
                <td>
                  {ACTION_NAMES[l.action] ?? l.action}
                  {l.detail && <span className="muted"> · {l.detail}</span>}
                </td>
                <td>
                  {l.projectId != null ? (
                    <a className="link-u" href={`#p=${l.projectId}`}>
                      {l.projectTitle ?? `#${l.projectId}`}
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
            {log && log.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  Записей пока нет
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ProjectRows({ items, empty }: { items: ProjectListItem[]; empty: string }) {
  return (
    <div className="mt-3">
      {items.map((p) => (
        <button key={p.id} type="button" className="list-row" onClick={() => go(`p=${p.id}`)}>
          <span className="font-mono text-[13px]">{p.briefCode}</span>
          <span className="list-title min-w-0 truncate text-[14px]">{p.title}</span>
          <span className="list-sub muted text-[12px]">
            {p.status === "delivered" && p.deliveredAt ? `сдан ${fmtDate(p.deliveredAt)}` : fmtPct(p.progress)}
          </span>
        </button>
      ))}
      {items.length === 0 && empty && <p className="muted py-3 text-[14px]">{empty}</p>}
    </div>
  );
}

function BriefCard({ brief, onTake }: { brief: BriefItem; onTake: (code: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <section className="card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Бриф от {fmtDateTime(brief.createdAt)}</p>
          <h2 className="portal-h2 mt-3">{brief.code}</h2>
          <p className="muted mt-2 text-[14px]">{brief.summary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!brief.telegramOk && <span className="badge" title="Уведомление в Telegram не дошло">Telegram: нет</span>}
          {brief.projectId ? (
            <button type="button" className="btn-primary !px-6 !py-3" onClick={() => go(`p=${brief.projectId}`)}>
              Открыть проект →
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary !px-6 !py-3"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onTake(brief.code);
                setBusy(false);
              }}
            >
              {busy ? "Создаём…" : "Взять в работу"}
            </button>
          )}
        </div>
      </div>
      <dl className="quiz-summary mt-6">
        {brief.answers.map((a) => (
          <div key={a.question}>
            <dt>{a.question}</dt>
            <dd className="whitespace-pre-wrap break-words">{a.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ───────── экран проекта ─────────
function ProjectScreen({ id, onCreds, onAuthLost }: { id: number; onCreds: (c: Creds) => void; onAuthLost: () => void }) {
  const [project, setProject] = useState<ProjectView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [brief, setBrief] = useState<BriefItem | null>(null);
  const [showBrief, setShowBrief] = useState(false);
  const [siteUrl, setSiteUrl] = useState("");

  useEffect(() => {
    const t = window.setTimeout(() => {
      api<{ project: ProjectView }>(`/api/admin/project?id=${id}`)
        .then((r) => setProject(r.project))
        .catch((e: Error & { status?: number }) => (e.status === 401 ? onAuthLost() : setError(e.message)));
    }, 0);
    return () => window.clearTimeout(t);
  }, [id, onAuthLost]);

  const act = useCallback(
    async (body: Record<string, unknown>) => {
      try {
        const r = await api<{ project: ProjectView }>("/api/admin/project", { ...body, id });
        setProject(r.project);
      } catch (e) {
        const err = e as Error & { status?: number };
        if (err.status === 401) onAuthLost();
        else alert(err.message);
      }
    },
    [id, onAuthLost],
  );

  const toggleBrief = async () => {
    if (!brief && project) {
      const r = await api<{ brief: BriefItem }>(`/api/admin/briefs?q=${project.briefCode}`).catch(() => null);
      if (r) setBrief(r.brief);
    }
    setShowBrief((v) => !v);
  };

  if (error) return <p className="form-error">{error}</p>;
  if (!project) return <p className="muted">Загрузка…</p>;

  const allDone = project.stages.every((s) => s.done);
  const delivered = project.status === "delivered";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge">{project.briefCode}</span>
        <span className={`badge ${delivered ? "is-strong" : ""}`}>{delivered ? "Сайт сдан" : "В работе"}</span>
        <span className="muted text-[12px]">с {fmtDate(project.createdAt)}</span>
      </div>
      <EditableTitle title={project.title} onSave={(title) => act({ action: "rename", title })} />

      <div className="grid-2 mt-8">
        <section className="card">
          <p className="eyebrow">Кабинет клиента</p>
          <p className="mt-4 text-[15px]">
            <span className="muted">Логин: </span>
            <span className="font-mono">{project.clientLogin ?? "—"}</span>
          </p>
          <p className="muted mt-2 text-[13px] leading-relaxed">
            Пароль хранится только в виде хеша и показывается один раз. Если клиент его потерял — выдайте новый.
            Вход: {SITE_URL}/cabinet
          </p>
          <button
            type="button"
            className="btn-sm mt-4"
            onClick={async () => {
              if (!confirm("Выдать новый пароль? Старый перестанет работать.")) return;
              try {
                const r = await api<{ login: string; password: string; project: ProjectView }>("/api/admin/project", { action: "resetPassword", id });
                setProject(r.project);
                onCreds({ login: r.login, password: r.password, title: "Новый пароль клиента" });
              } catch (e) {
                alert((e as Error).message);
              }
            }}
          >
            Выдать новый пароль
          </button>
        </section>

        <section className="card">
          <p className="eyebrow">Сдача сайта</p>
          {delivered ? (
            <>
              <p className="mt-4 text-[15px]">
                Сдан {project.deliveredAt ? fmtDate(project.deliveredAt) : ""}
                {project.siteUrl && (
                  <>
                    {" · "}
                    <a className="link-u" href={/^https?:/.test(project.siteUrl) ? project.siteUrl : `https://${project.siteUrl}`} target="_blank" rel="noreferrer">
                      {project.siteUrl}
                    </a>
                  </>
                )}
              </p>
              <p className="muted mt-2 text-[13px]">Клиент видит в кабинете аналитику вместо хода работ.</p>
              <form
                className="mt-4 flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act({ action: "setSiteUrl", siteUrl });
                }}
              >
                <input
                  className="input !w-auto min-w-0 flex-1 !py-2 !text-[14px]"
                  placeholder={project.siteUrl ?? "Адрес сайта клиента"}
                  value={siteUrl}
                  maxLength={200}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  aria-label="Адрес сайта клиента"
                />
                <button type="submit" className="btn-sm">
                  {project.siteUrl ? "Изменить адрес" : "Сохранить адрес"}
                </button>
              </form>
              {!project.siteUrl && (
                <p className="form-error mt-2 !text-[13px]">Адрес сайта не указан: аналитика принимает данные только с localhost.</p>
              )}
              <button type="button" className="btn-sm mt-4" onClick={() => confirm("Вернуть проект в работу? Клиент снова увидит этапы.") && act({ action: "reopen" })}>
                Вернуть в работу
              </button>
            </>
          ) : (
            <>
              <p className="muted mt-4 text-[13px] leading-relaxed">
                {allDone
                  ? "Все этапы закрыты. При сдаче создаётся ключ аналитики, а в кабинете клиента вместо хода работ появится аналитика его сайта."
                  : "Кнопка станет доступна, когда все этапы будут закрыты."}{" "}
                Аналитика принимает данные только со страниц этого адреса (пока адреса нет — только с localhost).
              </p>
              <input className="input mt-4 !py-2 !text-[14px]" placeholder="Адрес сайта клиента, например site.ru" value={siteUrl} maxLength={200} onChange={(e) => setSiteUrl(e.target.value)} disabled={!allDone} />
              <button
                type="button"
                className="btn-primary mt-4 !px-6 !py-3"
                disabled={!allDone}
                onClick={() => confirm("Отметить сайт сданным?") && act({ action: "deliver", siteUrl })}
              >
                Сайт сдан
              </button>
            </>
          )}
        </section>
      </div>

      {project.analyticsKey && <TrackerSnippet analyticsKey={project.analyticsKey} />}

      <div className="mt-4">
        <button type="button" className="btn-sm" onClick={toggleBrief} aria-expanded={showBrief}>
          {showBrief ? "Скрыть бриф" : "Показать ответы брифа"}
        </button>
        {showBrief && brief && (
          <dl className="quiz-summary card mt-4">
            {brief.answers.map((a) => (
              <div key={a.question}>
                <dt>{a.question}</dt>
                <dd className="whitespace-pre-wrap break-words">{a.answer}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {delivered ? (
        <section className="mt-12">
          <h2 className="portal-h2">Аналитика сайта</h2>
          <div className="mt-6">
            <Analytics endpoint={`/api/admin/analytics?project=${id}`} />
          </div>
          <details className="mt-12">
            <summary className="btn-sm cursor-pointer">Архив хода работ</summary>
            <div className="mt-6">
              <ProjectBoard project={project} />
            </div>
          </details>
        </section>
      ) : (
        <section className="mt-12">
          <h2 className="portal-h2 mb-6">Таск-лист</h2>
          <ProjectBoard project={project} act={act} />
        </section>
      )}
    </>
  );
}

function EditableTitle({ title, onSave }: { title: string; onSave: (t: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(title);
  if (!edit)
    return (
      <h1 className="portal-h1 mt-5">
        {title}{" "}
        <button type="button" className="btn-sm align-middle" onClick={() => (setV(title), setEdit(true))} aria-label="Переименовать проект">
          ✎
        </button>
      </h1>
    );
  return (
    <form
      className="mt-5 flex max-w-[640px] gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) onSave(v.trim());
        setEdit(false);
      }}
    >
      <input className="input" value={v} maxLength={120} onChange={(e) => setV(e.target.value)} autoFocus />
      <button type="submit" className="btn-sm">
        Сохранить
      </button>
    </form>
  );
}

function TrackerSnippet({ analyticsKey }: { analyticsKey: string }) {
  const html = `<script defer src="${SITE_URL}/t.js" data-key="${analyticsKey}"></script>`;
  const next = `# .env.local сайта клиента\nNEXT_PUBLIC_ANALYTICS_KEY=${analyticsKey}\n\n// app/layout.tsx\nimport Script from "next/script";\n<Script src="${SITE_URL}/t.js" data-key={process.env.NEXT_PUBLIC_ANALYTICS_KEY} strategy="afterInteractive" />`;
  return (
    <section className="card mt-4">
      <p className="eyebrow">Ключ аналитики</p>
      <p className="mt-3 font-mono text-[14px] break-all">{analyticsKey}</p>
      <p className="muted mt-4 text-[13px]">Подключение на любом сайте — одна строка перед &lt;/head&gt;:</p>
      <Copyable text={html} />
      <p className="muted mt-4 text-[13px]">Сайт на Next.js:</p>
      <Copyable text={next} />
    </section>
  );
}

function Copyable({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="relative mt-2">
      <code className="code-block pr-24">{text}</code>
      <button
        type="button"
        className="btn-sm absolute right-2 top-2"
        onClick={() => navigator.clipboard?.writeText(text).then(() => setDone(true))}
      >
        {done ? "Скопировано" : "Копировать"}
      </button>
    </div>
  );
}

function CredsModal({ creds, onClose }: { creds: Creds; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Кабинет I-agency: ${SITE_URL}/cabinet\nЛогин: ${creds.login}\nПароль: ${creds.password}`;
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="creds-title">
      <div className="modal">
        <p className="eyebrow">Показывается один раз</p>
        <h2 id="creds-title" className="portal-h2 mt-3">
          {creds.title}
        </h2>
        <p className="muted mt-3 text-[14px] leading-relaxed">
          Отправьте эти данные клиенту сами. Пароль у нас хранится только в виде хеша, увидеть его снова будет нельзя —
          только выдать новый.
        </p>
        <code className="code-block mt-5">{text}</code>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="btn-primary !px-6 !py-3" onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true))}>
            {copied ? "Скопировано" : "Скопировать"}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => (copied || confirm("Вы точно сохранили пароль? Больше его не показать.")) && onClose()}
          >
            Готово
          </button>
        </div>
      </div>
    </div>
  );
}
