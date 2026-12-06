/**
 * Хостинг сайтов клиентов: правила без серверного кода — статус по дате оплаты, дни напоминаний, проверка полей.
 * Обычный JavaScript-модуль (как schema.mjs): его используют и сайт, и консольный скрипт scripts/hosting-remind.mjs.
 *
 * Даты оплаты — строки 'ГГГГ-ММ-ДД' по московскому времени (Europe/Moscow, UTC+3 круглый год).
 */

/** За сколько дней до конца оплаты статус становится «Скоро закончится». */
export const SOON_DAYS = 14;
/** Дни напоминаний по умолчанию (HOSTING_REMIND_DAYS). День окончания (0) добавляется всегда. */
export const DEFAULT_REMIND_DAYS = [14, 7, 1];

const MSK_OFFSET_MS = 3 * 3600_000;
const DAY_MS = 86_400_000;

/** Сегодняшняя дата по Москве: 'ГГГГ-ММ-ДД'. */
export function mskToday(nowMs = Date.now()) {
  return new Date(nowMs + MSK_OFFSET_MS).toISOString().slice(0, 10);
}

/** Строка — настоящая дата 'ГГГГ-ММ-ДД' (31 февраля не пройдёт). */
export function isIsoDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Сколько полных дней осталось до даты оплаты: 0 — заканчивается сегодня, меньше 0 — дата прошла. */
export function daysLeft(paidUntil, nowMs = Date.now()) {
  return Math.round((Date.parse(`${paidUntil}T00:00:00Z`) - Date.parse(`${mskToday(nowMs)}T00:00:00Z`)) / DAY_MS);
}

/**
 * Статус хостинга сайта:
 *   none    — не подключён;              pending — клиент прислал логин, менеджер ещё не подтвердил;
 *   active  — до конца больше 14 дней;   soon    — 14 дней и меньше (включая день окончания);
 *   overdue — дата прошла;               nodate  — подключён, но дата оплаты не указана.
 */
export function hostingStatus(site, nowMs = Date.now()) {
  if (!site.timewebLogin) return site.pendingLogin ? "pending" : "none";
  if (!site.paidUntil || !isIsoDate(site.paidUntil)) return "nodate";
  const left = daysLeft(site.paidUntil, nowMs);
  if (left < 0) return "overdue";
  return left <= SOON_DAYS ? "soon" : "active";
}

export const STATUS_LABELS = {
  active: "Активен",
  soon: "Скоро закончится",
  overdue: "Требуется оплата",
  pending: "На проверке",
  none: "Не подключён",
  nodate: "Дата не указана",
};

/** Порядок в списке панели администратора: сначала то, что требует внимания. */
export const STATUS_ORDER = ["overdue", "soon", "pending", "nodate", "none", "active"];

/** 'ГГГГ-ММ-ДД' → 'ДД.ММ.ГГГГ'. */
export function fmtDMY(iso) {
  return isIsoDate(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "";
}

/** HOSTING_REMIND_DAYS="14,7,1" → [14, 7, 1, 0] (по убыванию, без повторов, день окончания всегда есть). */
export function parseRemindDays(raw) {
  const list = String(raw ?? "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0 && n <= 365);
  return [...new Set([...(list.length ? list : DEFAULT_REMIND_DAYS), 0])].sort((a, b) => b - a);
}

/**
 * Какое напоминание положено сегодня: ближайший порог, до которого уже дошли (осталось 6 дней при порогах 14, 7, 1 → 7).
 * Так напоминание не пропадёт, если задача один день не запускалась. null — рано или дата уже прошла.
 */
export function dueReminder(left, days) {
  if (left < 0) return null;
  const reached = days.filter((d) => left <= d);
  return reached.length ? Math.min(...reached) : null;
}

/** Логин аккаунта Timeweb: латиница, цифры, точка, дефис, подчёркивание, @ — от 3 до 64 символов. */
export function normalizeTimewebLogin(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  return /^[A-Za-z0-9][A-Za-z0-9._@-]{2,63}$/.test(s) ? s : null;
}

/** Домен без протокола, пути и www: «https://www.Example.ru/page» → «example.ru». null — если это не домен. */
export function normalizeDomain(raw) {
  if (typeof raw !== "string") return null;
  let s = raw.trim().toLowerCase();
  if (!s) return "";
  s = s.replace(/^[a-z]+:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, "").replace(/^www\./, "").replace(/\.$/, "");
  if (s.length > 253 || !/^(?:[a-z0-9а-яё](?:[a-z0-9а-яё-]{0,61}[a-z0-9а-яё])?\.)+[a-z0-9а-яё-]{2,63}$/.test(s)) return null;
  return s;
}

/** Адрес из настроек: только https, иначе запасной. */
export function safeHttpsUrl(raw, fallback = "") {
  try {
    const u = new URL(String(raw ?? "").trim());
    return u.protocol === "https:" ? u.toString() : fallback;
  } catch {
    return fallback;
  }
}

/**
 * План напоминаний на сегодня. db — DatabaseSync. Ничего не записывает.
 *   remind   — сайты, по которым сегодня положено напоминание клиенту и оно ещё не отправлялось;
 *   expiring — все сайты, у которых до конца оплаты 14 дней и меньше;  overdue — оплата просрочена.
 */
export function planReminders(db, nowMs = Date.now(), days = parseRemindDays()) {
  const rows = db
    .prepare(
      `SELECT h.id, h.project_id, h.domain, h.timeweb_login, h.paid_until, p.title AS project_title, c.login AS client_login
       FROM hosting_sites h JOIN projects p ON p.id = h.project_id LEFT JOIN clients c ON c.project_id = h.project_id
       WHERE h.timeweb_login <> '' AND h.paid_until IS NOT NULL ORDER BY h.paid_until, h.id`,
    )
    .all();
  const sent = db.prepare("SELECT 1 AS x FROM hosting_reminders WHERE site_id = ? AND paid_until = ? AND days = ?");
  const plan = { remind: [], expiring: [], overdue: [] };
  for (const r of rows) {
    const paidUntil = String(r.paid_until);
    if (!isIsoDate(paidUntil)) continue;
    const left = daysLeft(paidUntil, nowMs);
    const item = {
      siteId: Number(r.id),
      projectId: Number(r.project_id),
      projectTitle: String(r.project_title),
      clientLogin: r.client_login == null ? "" : String(r.client_login),
      domain: String(r.domain),
      timewebLogin: String(r.timeweb_login),
      paidUntil,
      left,
    };
    if (left < 0) plan.overdue.push(item);
    else if (left <= SOON_DAYS) plan.expiring.push(item);
    const due = dueReminder(left, days);
    if (due != null && !sent.get(item.siteId, paidUntil, due)) plan.remind.push({ ...item, days: due });
  }
  return plan;
}

/** Отметить напоминания из плана отправленными, чтобы не слать их второй раз. */
export function markReminders(db, plan, nowMs = Date.now()) {
  const ins = db.prepare("INSERT OR IGNORE INTO hosting_reminders (site_id, paid_until, days, sent_at) VALUES (?, ?, ?, ?)");
  for (const r of plan.remind) ins.run(r.siteId, r.paidUntil, r.days, nowMs);
}
