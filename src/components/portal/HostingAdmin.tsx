"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { STATUS_LABELS, STATUS_ORDER, fmtDMY, type HostingStatus } from "@/lib/hosting-core.mjs";
import { api, fmtDateTime } from "@/lib/portal";
import type { HostingRequest, HostingSiteAdmin } from "@/lib/server/hosting";
import { CopyButton, StatusBadge } from "./HostingBits";

type Data = {
  hostingUrl: string;
  refUrl: string;
  sites: HostingSiteAdmin[];
  requests: HostingRequest[];
  projects: { id: number; title: string; briefCode: string; clientLogin: string }[];
};
type SortKey = "status" | "client" | "domain" | "paidUntil";
type Draft = { siteId: number | null; projectId: number; domain: string; timewebLogin: string; tariff: string; paidUntil: string; notes: string };

const FILTERS: (HostingStatus | "all")[] = ["all", "soon", "overdue", "pending", "active", "nodate", "none"];

/** Хостинг клиентов: список сайтов и заявки на подключение. Клиент платит сам в Timeweb, на нашем сайте оплаты нет. */
export default function HostingAdmin({ onAuthLost }: { onAuthLost: () => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [filter, setFilter] = useState<HostingStatus | "all">("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "status", dir: 1 });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Data>("/api/admin/hosting")
      .then(setData)
      .catch((e: Error & { status?: number }) => e.status === 401 && onAuthLost());
  }, [onAuthLost]);
  useEffect(() => {
    const t = window.setTimeout(load, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      setData(await api<Data>("/api/admin/hosting", body));
      return true;
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 401) onAuthLost();
      else setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const rows = useMemo(() => {
    const list = (data?.sites ?? []).filter((s) => filter === "all" || s.status === filter);
    const by: Record<SortKey, (a: HostingSiteAdmin, b: HostingSiteAdmin) => number> = {
      status: (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (a.paidUntil ?? "9").localeCompare(b.paidUntil ?? "9"),
      client: (a, b) => a.projectTitle.localeCompare(b.projectTitle, "ru"),
      domain: (a, b) => a.domain.localeCompare(b.domain, "ru"),
      paidUntil: (a, b) => (a.paidUntil ?? "9").localeCompare(b.paidUntil ?? "9"),
    };
    return [...list].sort((a, b) => by[sort.key](a, b) * sort.dir || a.id - b.id);
  }, [data, filter, sort]);

  if (!data) return <p className="muted">Загрузка…</p>;

  const counts = Object.fromEntries(FILTERS.map((f) => [f, f === "all" ? data.sites.length : data.sites.filter((s) => s.status === f).length]));
  const open = data.requests.filter((r) => r.handledAt == null);
  const done = data.requests.filter((r) => r.handledAt != null);
  const th = (key: SortKey, label: string) => (
    <th aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" className="link-u" onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === 1 ? -1 : 1 }))}>
        {label}
        {sort.key === key ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
  const edit = (s: HostingSiteAdmin) =>
    setDraft({ siteId: s.id, projectId: s.projectId, domain: s.domain, timewebLogin: s.timewebLogin, tariff: s.tariff, paidUntil: s.paidUntil ?? "", notes: s.notes });

  return (
    <>
      <h1 className="portal-h1">Хостинг клиентов</h1>
      <p className="muted mt-4 max-w-[70ch] text-[15px] leading-relaxed">
        У каждого клиента свой аккаунт Timeweb, платит он сам и напрямую в Timeweb. Здесь — только учёт: логин, домен, тариф и дата,
        до которой оплачено. Пароли от хостинга не храним.
      </p>

      <section className="card mt-8">
        <p className="eyebrow">Реферальная ссылка</p>
        {data.refUrl ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <code className="code-block !inline-block !py-2">{data.refUrl}</code>
              <CopyButton text={data.refUrl} label="Скопировать" />
            </div>
            <p className="muted mt-3 text-[14px]">Новых клиентов регистрируйте в Timeweb только по этой ссылке.</p>
          </>
        ) : (
          <p className="form-error mt-3">
            Реферальная ссылка не задана. Добавьте строку TIMEWEB_REF_URL в файл .env.local и перезапустите сайт — до этого кнопка
            «Подключить хостинг» в кабинете ведёт на Timeweb без вашего партнёрского номера.
          </p>
        )}
      </section>

      <section className="card">
        <div className="flex items-center justify-between">
          <p className="eyebrow">Ждут обработки</p>
          <span className="badge">{open.length}</span>
        </div>
        <div className="mt-3">
          {open.map((r) => (
            <RequestRow key={r.id} r={r} busy={busy} act={act} />
          ))}
          {open.length === 0 && <p className="muted py-3 text-[14px]">Новых заявок на подключение нет.</p>}
        </div>
        {done.length > 0 && (
          <details className="mt-4">
            <summary className="muted cursor-pointer text-[14px]">Обработанные за 30 дней: {done.length}</summary>
            <div className="mt-2">
              {done.map((r) => (
                <RequestRow key={r.id} r={r} busy={busy} act={act} />
              ))}
            </div>
          </details>
        )}
      </section>

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="eyebrow">Сайты клиентов</p>
          <button
            type="button"
            className="btn-sm"
            disabled={data.projects.length === 0}
            onClick={() => setDraft({ siteId: null, projectId: data.projects[0]?.id ?? 0, domain: "", timewebLogin: "", tariff: "", paidUntil: "", notes: "" })}
          >
            + Добавить сайт
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Фильтр по статусу">
          {FILTERS.map((f) => (
            <button key={f} type="button" className={`btn-sm ${filter === f ? "is-on" : ""}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === "all" ? "Все" : STATUS_LABELS[f]} · {counts[f]}
            </button>
          ))}
        </div>
        {error && !draft && <p className="form-error mt-4" role="alert">{error}</p>}
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                {th("client", "Клиент")}
                {th("domain", "Домен")}
                <th>Логин Timeweb</th>
                {th("paidUntil", "Оплачено до")}
                {th("status", "Статус")}
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td>
                    <a className="link-u" href={`#p=${s.projectId}`}>
                      {s.projectTitle}
                    </a>
                    <div className="muted text-[12px]">
                      {s.briefCode}
                      {s.clientLogin ? ` · ${s.clientLogin}` : ""}
                    </div>
                  </td>
                  <td className="break-all">{s.domain || "—"}</td>
                  <td>
                    {s.timewebLogin || (s.pendingLogin ? <span className="muted">{s.pendingLogin} (не подтверждён)</span> : "—")}
                    {s.tariff && <div className="muted text-[12px]">{s.tariff}</div>}
                  </td>
                  <td className="whitespace-nowrap">
                    {fmtDMY(s.paidUntil) || "—"}
                    {s.daysLeft != null && <div className="muted text-[12px]">{s.daysLeft < 0 ? `просрочено на ${-s.daysLeft} дн.` : `осталось ${s.daysLeft} дн.`}</div>}
                  </td>
                  <td>
                    <StatusBadge status={s.status} />
                    {s.notes && <div className="muted mt-1 max-w-[28ch] text-[12px]">{s.notes}</div>}
                  </td>
                  <td className="num">
                    <button type="button" className="btn-sm" onClick={() => edit(s)}>
                      Изменить
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">
                    {data.sites.length === 0 ? "Сайтов пока нет. Добавьте первый кнопкой «+ Добавить сайт»." : "С таким статусом сайтов нет."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {draft && (
        <SiteForm
          draft={draft}
          projects={data.projects}
          busy={busy}
          error={error}
          onChange={setDraft}
          onClose={() => (setDraft(null), setError(null))}
          onSave={async () => {
            const { siteId, ...fields } = draft;
            if (await act(siteId == null ? { action: "create", ...fields } : { action: "update", siteId, ...fields })) setDraft(null);
          }}
          onDelete={async () => {
            if (draft.siteId == null || !window.confirm("Удалить запись о хостинге этого сайта? Уведомления и заявки по нему тоже удалятся.")) return;
            if (await act({ action: "delete", siteId: draft.siteId })) setDraft(null);
          }}
        />
      )}
    </>
  );
}

function RequestRow({ r, busy, act }: { r: HostingRequest; busy: boolean; act: (b: Record<string, unknown>) => Promise<boolean> }) {
  const handled = r.handledAt != null;
  return (
    <div className="list-row !grid-cols-1 sm:!grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <p className="text-[14px]">
          <span className="badge mr-2">{r.kind === "paid" ? "Я оплатил" : "Подключение"}</span>
          <a className="link-u" href={`#p=${r.projectId}`}>
            {r.projectTitle}
          </a>
          {r.domain ? ` · ${r.domain}` : ""}
        </p>
        <p className="muted mt-1 text-[13px]">
          Логин Timeweb: <span className="text-white">{r.login || "—"}</span> · {fmtDateTime(r.createdAt)}
          {handled && ` · обработал ${r.handledBy ?? "—"} ${fmtDateTime(r.handledAt!)}`}
        </p>
      </div>
      {!handled && (
        <div className="flex flex-wrap gap-2">
          {r.kind === "connect" ? (
            <>
              <button type="button" className="btn-sm is-on" disabled={busy} onClick={() => act({ action: "confirmLogin", siteId: r.siteId })}>
                Подтвердить логин
              </button>
              <button type="button" className="btn-sm" disabled={busy} onClick={() => act({ action: "rejectLogin", siteId: r.siteId })}>
                Отклонить
              </button>
            </>
          ) : (
            <button type="button" className="btn-sm is-on" disabled={busy} onClick={() => act({ action: "handle", requestId: r.id })}>
              Обработано
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SiteForm({
  draft,
  projects,
  busy,
  error,
  onChange,
  onClose,
  onSave,
  onDelete,
}: {
  draft: Draft;
  projects: Data["projects"];
  busy: boolean;
  error: string | null;
  onChange: (d: Draft) => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Хостинг сайта" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="modal flex max-h-[90svh] flex-col gap-4 overflow-y-auto"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <h2 className="portal-h2">{draft.siteId == null ? "Новый сайт" : "Хостинг сайта"}</h2>
        <label className="flex flex-col gap-2">
          <span className="eyebrow">Клиент</span>
          <select className="input" value={draft.projectId} disabled={draft.siteId != null} onChange={(e) => set({ projectId: Number(e.target.value) })}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.briefCode} · {p.title}
                {p.clientLogin ? ` · ${p.clientLogin}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2">
          <span className="eyebrow">Домен</span>
          <input className="input" placeholder="example.ru" autoCapitalize="none" spellCheck={false} value={draft.domain} onChange={(e) => set({ domain: e.target.value })} />
        </label>
        <label className="flex flex-col gap-2">
          <span className="eyebrow">Логин Timeweb</span>
          <input className="input" placeholder="cy123456" autoCapitalize="none" autoComplete="off" spellCheck={false} value={draft.timewebLogin} onChange={(e) => set({ timewebLogin: e.target.value })} />
          <span className="muted text-[12px]">Только логин. Пароль от хостинга сюда не вносим и нигде не храним.</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-2">
            <span className="eyebrow">Тариф</span>
            <input className="input" placeholder="необязательно" value={draft.tariff} onChange={(e) => set({ tariff: e.target.value })} />
          </label>
          <label className="flex flex-col gap-2">
            <span className="eyebrow">Оплачено до</span>
            <input className="input" type="date" value={draft.paidUntil} onChange={(e) => set({ paidUntil: e.target.value })} />
          </label>
        </div>
        <label className="flex flex-col gap-2">
          <span className="eyebrow">Комментарий (виден только команде)</span>
          <textarea className="input" rows={3} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button type="submit" className="btn-primary !px-6 !py-3" disabled={busy}>
              {busy ? "Сохраняем…" : "Сохранить"}
            </button>
            <button type="button" className="btn-sm" onClick={onClose}>
              Отмена
            </button>
          </div>
          {draft.siteId != null && (
            <button type="button" className="btn-sm" disabled={busy} onClick={onDelete}>
              Удалить
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
