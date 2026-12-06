/**
 * Хостинг сайтов клиентов. У каждого клиента свой аккаунт Timeweb, платит он сам и напрямую в Timeweb:
 * мы денег не принимаем, с API Timeweb не работаем и паролей от хостинга не храним — только логин, домен, тариф и дату оплаты.
 *
 * Права: функции client* получают projectId из сессии клиента и работают только с сайтами этого проекта;
 * функции admin* вызываются только после проверки сессии админа (см. /api/admin/hosting).
 */
import {
  STATUS_LABELS,
  daysLeft,
  fmtDMY,
  hostingStatus,
  isIsoDate,
  normalizeDomain,
  normalizeTimewebLogin,
  safeHttpsUrl,
  type HostingStatus,
} from "../hosting-core.mjs";
import { db, now, tx } from "./db";
import { rateHit } from "./guard";
import { sendTelegram } from "./notify.mjs";

export class HostingError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 429 = 400,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

const DEFAULT_PAYMENT_URL = "https://timeweb.com/ru/";

/** Ссылки из настроек (.env.local). Реферальной по умолчанию нет: её WMID задаёт руководитель. */
export function hostingLinks() {
  const paymentUrl = safeHttpsUrl(process.env.TIMEWEB_PAYMENT_URL, DEFAULT_PAYMENT_URL);
  const refUrl = safeHttpsUrl(process.env.TIMEWEB_REF_URL, "");
  return { paymentUrl, refUrl, connectUrl: refUrl || paymentUrl };
}

export type HostingSite = {
  id: number;
  projectId: number;
  domain: string;
  timewebLogin: string;
  pendingLogin: string;
  tariff: string;
  paidUntil: string | null;
  status: HostingStatus;
  /** Дней до конца оплаты; null — дата не указана или хостинг не подключён. */
  daysLeft: number | null;
};
export type HostingSiteAdmin = HostingSite & { notes: string; projectTitle: string; briefCode: string; clientLogin: string; updatedAt: number };
export type HostingRequest = {
  id: number;
  siteId: number;
  projectId: number;
  projectTitle: string;
  clientLogin: string;
  domain: string;
  kind: "paid" | "connect";
  login: string;
  createdAt: number;
  handledAt: number | null;
  handledBy: string | null;
};

function toSite(r: Record<string, unknown>): HostingSite {
  const base = {
    timewebLogin: String(r.timeweb_login),
    pendingLogin: String(r.pending_login),
    paidUntil: r.paid_until == null ? null : String(r.paid_until),
  };
  const status = hostingStatus(base);
  return {
    id: Number(r.id),
    projectId: Number(r.project_id),
    domain: String(r.domain),
    tariff: String(r.tariff),
    ...base,
    status,
    daysLeft: base.timewebLogin && isIsoDate(base.paidUntil) ? daysLeft(base.paidUntil) : null,
  };
}

const ownSite = (siteId: unknown, projectId: number) =>
  Number.isInteger(siteId) ? db().prepare("SELECT * FROM hosting_sites WHERE id = ? AND project_id = ?").get(siteId as number, projectId) : undefined;

// ───────── кабинет клиента ─────────

/** Сайты проекта для кабинета: без внутреннего комментария менеджера. */
export function clientHosting(projectId: number) {
  const sites = db().prepare("SELECT * FROM hosting_sites WHERE project_id = ? ORDER BY id").all(projectId).map(toSite);
  const { paymentUrl, connectUrl } = hostingLinks();
  return { paymentUrl, connectUrl, sites };
}

const PAID_WINDOW_MS = 3600_000;

/** «Я оплатил»: запись для менеджера и сообщение в Telegram. Не чаще раза в час на сайт. */
export async function clientPaid(projectId: number, siteId: unknown) {
  const row = ownSite(siteId, projectId);
  if (!row) throw new HostingError("Сайт не найден", 404);
  const site = toSite(row);
  if (!site.timewebLogin) throw new HostingError("Хостинг для этого сайта ещё не подключён");
  const wait = rateHit([{ key: `hosting-paid:${site.id}`, limit: 1, windowMs: PAID_WINDOW_MS }]);
  if (wait > 0) throw new HostingError("Уведомление уже отправлено. Менеджер проверит оплату и обновит дату.", 429, wait);
  db().prepare("INSERT INTO hosting_requests (site_id, project_id, kind, login, created_at) VALUES (?, ?, 'paid', ?, ?)").run(
    site.id, projectId, site.timewebLogin, now(),
  );
  await sendTelegram(
    [
      "Хостинг: клиент сообщил об оплате",
      `Проект: ${projectTitle(projectId)}`,
      `Сайт: ${site.domain || "домен не указан"}`,
      `Логин Timeweb: ${site.timewebLogin}`,
      `Оплачено до (по нашим данным): ${fmtDMY(site.paidUntil) || "не указано"}`,
      "",
      "Проверьте оплату в Timeweb и обновите дату: Панель администратора → Хостинг клиентов.",
    ].join("\n"),
  );
}

/**
 * Клиент прислал логин своего аккаунта Timeweb. Логин сохраняется как заявка: в кабинете — «На проверке»,
 * подключённым хостинг становится только после подтверждения менеджером.
 * siteId = null — у проекта ещё нет записи о сайте, она создаётся (только если записей нет совсем).
 */
export async function clientConnect(projectId: number, siteId: unknown, rawLogin: unknown) {
  const login = normalizeTimewebLogin(rawLogin);
  if (!login) throw new HostingError("Логин: от 3 до 64 символов — латиница, цифры, точка, дефис, подчёркивание");
  const wait = rateHit([{ key: `hosting-connect:${projectId}`, limit: 5, windowMs: 3600_000 }]);
  if (wait > 0) throw new HostingError("Слишком много заявок подряд. Попробуйте позже.", 429, wait);

  const site = tx(() => {
    const d = db();
    let row: Record<string, unknown> | undefined;
    if (siteId == null) {
      if (d.prepare("SELECT 1 AS x FROM hosting_sites WHERE project_id = ?").get(projectId)) throw new HostingError("Выберите сайт из списка");
      const t = now();
      const res = d
        .prepare("INSERT INTO hosting_sites (project_id, domain, pending_login, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
        .run(projectId, projectDomain(projectId), login, t, t);
      row = d.prepare("SELECT * FROM hosting_sites WHERE id = ?").get(Number(res.lastInsertRowid));
    } else {
      row = ownSite(siteId, projectId);
      if (!row) throw new HostingError("Сайт не найден", 404);
      if (String(row.timeweb_login)) throw new HostingError("Хостинг для этого сайта уже подключён");
      d.prepare("UPDATE hosting_sites SET pending_login = ?, updated_at = ? WHERE id = ?").run(login, now(), Number(row.id));
    }
    const id = Number(row!.id);
    // Одна открытая заявка на сайт: новый логин заменяет прежний, а не плодит строки.
    const open = d.prepare("SELECT id FROM hosting_requests WHERE site_id = ? AND kind = 'connect' AND handled_at IS NULL").get(id);
    if (open) d.prepare("UPDATE hosting_requests SET login = ?, created_at = ? WHERE id = ?").run(login, now(), Number(open.id));
    else d.prepare("INSERT INTO hosting_requests (site_id, project_id, kind, login, created_at) VALUES (?, ?, 'connect', ?, ?)").run(id, projectId, login, now());
    return toSite(d.prepare("SELECT * FROM hosting_sites WHERE id = ?").get(id)!);
  });
  await sendTelegram(
    [
      "Хостинг: заявка на подключение",
      `Проект: ${projectTitle(projectId)}`,
      `Сайт: ${site.domain || "домен не указан"}`,
      `Логин Timeweb от клиента: ${login}`,
      "",
      "Подтвердите логин: Панель администратора → Хостинг клиентов.",
    ].join("\n"),
  );
}

const projectTitle = (projectId: number) => String(db().prepare("SELECT title FROM projects WHERE id = ?").get(projectId)?.title ?? `#${projectId}`);
function projectDomain(projectId: number): string {
  const url = db().prepare("SELECT site_url FROM projects WHERE id = ?").get(projectId)?.site_url;
  return (typeof url === "string" && normalizeDomain(url)) || "";
}

// ───────── панель администратора ─────────

const ADMIN_SELECT = `SELECT h.*, p.title AS project_title, b.code AS brief_code, c.login AS client_login
  FROM hosting_sites h JOIN projects p ON p.id = h.project_id JOIN briefs b ON b.id = p.brief_id LEFT JOIN clients c ON c.project_id = h.project_id`;

const toAdminSite = (r: Record<string, unknown>): HostingSiteAdmin => ({
  ...toSite(r),
  notes: String(r.notes),
  projectTitle: String(r.project_title),
  briefCode: String(r.brief_code),
  clientLogin: r.client_login == null ? "" : String(r.client_login),
  updatedAt: Number(r.updated_at),
});

export function adminHosting() {
  const d = db();
  const sites = d.prepare(`${ADMIN_SELECT} ORDER BY h.id`).all().map(toAdminSite);
  const requests = d
    .prepare(
      `SELECT r.*, p.title AS project_title, c.login AS client_login, h.domain FROM hosting_requests r
       JOIN hosting_sites h ON h.id = r.site_id JOIN projects p ON p.id = r.project_id LEFT JOIN clients c ON c.project_id = r.project_id
       WHERE r.handled_at IS NULL OR r.handled_at > ? ORDER BY r.handled_at IS NOT NULL, r.id DESC LIMIT 100`,
    )
    .all(now() - 30 * 86_400_000)
    .map(
      (r): HostingRequest => ({
        id: Number(r.id),
        siteId: Number(r.site_id),
        projectId: Number(r.project_id),
        projectTitle: String(r.project_title),
        clientLogin: r.client_login == null ? "" : String(r.client_login),
        domain: String(r.domain),
        kind: r.kind === "paid" ? "paid" : "connect",
        login: String(r.login),
        createdAt: Number(r.created_at),
        handledAt: r.handled_at == null ? null : Number(r.handled_at),
        handledBy: r.handled_by == null ? null : String(r.handled_by),
      }),
    );
  const projects = d
    .prepare(
      `SELECT p.id, p.title, b.code AS brief_code, c.login AS client_login FROM projects p
       JOIN briefs b ON b.id = p.brief_id LEFT JOIN clients c ON c.project_id = p.id ORDER BY p.id DESC`,
    )
    .all()
    .map((p) => ({ id: Number(p.id), title: String(p.title), briefCode: String(p.brief_code), clientLogin: p.client_login == null ? "" : String(p.client_login) }));
  return { ...hostingLinks(), sites, requests, projects };
}

type Fields = { domain: string; timewebLogin: string; tariff: string; paidUntil: string | null; notes: string };

function readFields(body: Record<string, unknown>): Fields {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const domain = normalizeDomain(body.domain ?? "");
  if (domain == null) throw new HostingError("Домен указан неверно. Пример: example.ru");
  const rawLogin = str(body.timewebLogin, 80);
  const timewebLogin = rawLogin ? normalizeTimewebLogin(rawLogin) : "";
  if (timewebLogin == null) throw new HostingError("Логин Timeweb: от 3 до 64 символов — латиница, цифры, точка, дефис, подчёркивание");
  const rawDate = str(body.paidUntil, 10);
  if (rawDate && !isIsoDate(rawDate)) throw new HostingError("Дата оплаты указана неверно");
  return { domain, timewebLogin, tariff: str(body.tariff, 80), paidUntil: rawDate || null, notes: str(body.notes, 2000) };
}

const closeConnect = (siteId: number, admin: string) =>
  db().prepare("UPDATE hosting_requests SET handled_at = ?, handled_by = ? WHERE site_id = ? AND kind = 'connect' AND handled_at IS NULL").run(now(), admin, siteId);

/**
 * Действия менеджера. Возвращает строку для журнала действий и id проекта.
 *   create { projectId, …поля }   update { siteId, …поля }   delete { siteId }
 *   confirmLogin { siteId } — логин из заявки клиента становится логином сайта;   rejectLogin { siteId }
 *   handle { requestId } — отметить уведомление или заявку обработанной
 */
export function adminHostingAction(admin: string, body: Record<string, unknown>): { projectId: number | null; detail: string } {
  const d = db();
  const site = (id: unknown) => {
    const row = Number.isInteger(id) ? d.prepare("SELECT * FROM hosting_sites WHERE id = ?").get(id as number) : undefined;
    if (!row) throw new HostingError("Сайт не найден", 404);
    return toSite(row);
  };
  switch (body.action) {
    case "create": {
      const projectId = Number(body.projectId);
      if (!Number.isInteger(projectId) || !d.prepare("SELECT 1 AS x FROM projects WHERE id = ?").get(projectId)) throw new HostingError("Проект не найден", 404);
      const f = readFields(body);
      const t = now();
      d.prepare(
        "INSERT INTO hosting_sites (project_id, domain, timeweb_login, tariff, paid_until, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).run(projectId, f.domain, f.timewebLogin, f.tariff, f.paidUntil, f.notes, t, t);
      return { projectId, detail: f.domain || f.timewebLogin };
    }
    case "update": {
      const s = site(body.siteId);
      const f = readFields(body);
      tx(() => {
        // Логин, заданный менеджером, закрывает заявку клиента на этот сайт.
        d.prepare(
          "UPDATE hosting_sites SET domain = ?, timeweb_login = ?, pending_login = CASE WHEN ? <> '' THEN '' ELSE pending_login END, tariff = ?, paid_until = ?, notes = ?, updated_at = ? WHERE id = ?",
        ).run(f.domain, f.timewebLogin, f.timewebLogin, f.tariff, f.paidUntil, f.notes, now(), s.id);
        if (f.timewebLogin) closeConnect(s.id, admin);
      });
      const changed = f.paidUntil !== s.paidUntil ? ` · оплачено до ${fmtDMY(f.paidUntil) || "—"}` : "";
      return { projectId: s.projectId, detail: `${f.domain || s.domain}${changed}` };
    }
    case "delete": {
      const s = site(body.siteId);
      tx(() => {
        d.prepare("DELETE FROM hosting_reminders WHERE site_id = ?").run(s.id);
        d.prepare("DELETE FROM hosting_requests WHERE site_id = ?").run(s.id);
        d.prepare("DELETE FROM hosting_sites WHERE id = ?").run(s.id);
      });
      return { projectId: s.projectId, detail: s.domain || s.timewebLogin };
    }
    case "confirmLogin": {
      const s = site(body.siteId);
      if (!s.pendingLogin) throw new HostingError("У этого сайта нет заявки на подключение");
      tx(() => {
        d.prepare("UPDATE hosting_sites SET timeweb_login = pending_login, pending_login = '', updated_at = ? WHERE id = ?").run(now(), s.id);
        closeConnect(s.id, admin);
      });
      return { projectId: s.projectId, detail: `${s.domain} · ${s.pendingLogin}`.replace(/^ · /, "") };
    }
    case "rejectLogin": {
      const s = site(body.siteId);
      tx(() => {
        d.prepare("UPDATE hosting_sites SET pending_login = '', updated_at = ? WHERE id = ?").run(now(), s.id);
        closeConnect(s.id, admin);
      });
      return { projectId: s.projectId, detail: `${s.domain} · ${s.pendingLogin}`.replace(/^ · /, "") };
    }
    case "handle": {
      const r = Number.isInteger(body.requestId) ? d.prepare("SELECT * FROM hosting_requests WHERE id = ?").get(body.requestId as number) : undefined;
      if (!r) throw new HostingError("Запись не найдена", 404);
      if (r.handled_at == null) d.prepare("UPDATE hosting_requests SET handled_at = ?, handled_by = ? WHERE id = ?").run(now(), admin, Number(r.id));
      return { projectId: Number(r.project_id), detail: r.kind === "paid" ? "«Я оплатил»" : "заявка на подключение" };
    }
    default:
      throw new HostingError("Неизвестное действие");
  }
}

export { STATUS_LABELS };
