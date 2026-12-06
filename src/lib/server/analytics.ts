/**
 * Собственная аналитика сайтов заказчиков (без Яндекс Метрики и других сторонних сервисов).
 *
 * Трекер public/t.js шлёт события на /api/collect с ключом проекта. Мы храним:
 * просмотр страницы (pv), цель (goal) и время на странице (leave → duration_ms у просмотра).
 * IP-адреса не сохраняются. Посетитель — случайный id из localStorage сайта, сессия — до 30 минут бездействия.
 * География: страна из заголовка CDN (Vercel / Cloudflare), если он есть, иначе по языку браузера;
 * регион — по часовому поясу браузера.
 *
 * Защита от накрутки (аудит 6 декабря 2026): события принимаются только со страниц домена сайта проекта
 * (Origin или Referer; пока адрес сайта не указан — только с localhost), лимиты по адресу, посетителю и проекту,
 * события старше ANALYTICS_RETENTION_DAYS (по умолчанию 395 дней ≈ 13 месяцев) удаляются раз в час.
 * Полностью исключить подделку у любой веб-аналитики нельзя: ключ публичный, заголовки задаёт отправитель.
 */
import type { AnalyticsStats, Breakdown } from "@/lib/portal";
import { db, now } from "./db";

// ───────── разбор браузера ─────────
export function parseUA(ua: string) {
  const s = ua || "";
  const bot = /bot|crawler|spider|crawling|headless|lighthouse|preview|facebookexternalhit|yandex(?:bot|images|metrika)/i.test(s);
  const device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(s)
    ? "Планшет"
    : /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(s)
      ? "Телефон"
      : "Компьютер";
  const browser = /YaBrowser|YaSearchBrowser/.test(s)
    ? "Яндекс Браузер"
    : /Edg\//.test(s)
      ? "Edge"
      : /OPR\/|Opera/.test(s)
        ? "Opera"
        : /SamsungBrowser/.test(s)
          ? "Samsung Internet"
          : /Firefox\/|FxiOS/.test(s)
            ? "Firefox"
            : /Chrome\/|CriOS/.test(s)
              ? "Chrome"
              : /Safari\//.test(s)
                ? "Safari"
                : "Другой";
  const os = /Windows/.test(s)
    ? "Windows"
    : /iPhone|iPad|iPod/.test(s)
      ? "iOS"
      : /Android/.test(s)
        ? "Android"
        : /Mac OS X|Macintosh/.test(s)
          ? "macOS"
          : /CrOS/.test(s)
            ? "ChromeOS"
            : /Linux/.test(s)
              ? "Linux"
              : "Другая";
  return { bot, device, browser, os };
}

// ───────── источник трафика ─────────
const SEARCH = /(^|\.)(yandex\.[a-z.]+|ya\.ru|google\.[a-z.]+|bing\.com|go\.mail\.ru|duckduckgo\.com|search\.yahoo\.com|rambler\.ru|ecosia\.org)$/;
const SOCIAL =
  /(^|\.)(vk\.com|vk\.ru|ok\.ru|t\.me|telegram\.org|web\.telegram\.org|instagram\.com|facebook\.com|youtube\.com|youtu\.be|tiktok\.com|x\.com|twitter\.com|dzen\.ru|pinterest\.[a-z.]+|linkedin\.com|whatsapp\.com|wa\.me|max\.ru)$/;

export const SOURCE_LABELS: Record<string, string> = {
  direct: "Прямые заходы",
  search: "Поисковые системы",
  social: "Соцсети и мессенджеры",
  referral: "Переходы с сайтов",
  utm: "Реклама и метки (UTM)",
};

function classify(referrerHost: string, utmSource: string, utmMedium: string): string {
  if (utmSource || utmMedium) return "utm";
  if (!referrerHost) return "direct";
  if (SEARCH.test(referrerHost)) return "search";
  if (SOCIAL.test(referrerHost)) return "social";
  return "referral";
}

// ───────── приём событий ─────────
const s = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const ID = /^[A-Za-z0-9_-]{6,40}$/;

// Ограничение частоты по ключу проекта и посетителю (в памяти): защита базы от засорения.
const buckets = new Map<string, { n: number; t: number }>();
function tooMany(key: string, limit = 120) {
  const t = now();
  const b = buckets.get(key);
  if (!b || t - b.t > 60_000) {
    buckets.set(key, { n: 1, t });
    if (buckets.size > 20000) buckets.clear();
    return false;
  }
  b.n++;
  return b.n > limit;
}

/** Хост без www. и в нижнем регистре: «https://www.Site.ru/» → «site.ru». */
export function siteHost(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}
const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);

type KeyInfo = { id: number; host: string } | null;
const keyCache = new Map<string, { v: KeyInfo; t: number }>();
function projectByKey(key: string): KeyInfo {
  const c = keyCache.get(key);
  if (c && now() - c.t < 60_000) return c.v;
  const row = db().prepare("SELECT id, site_url FROM projects WHERE analytics_key = ?").get(key);
  const v = row ? { id: Number(row.id), host: siteHost(row.site_url == null ? "" : String(row.site_url)) } : null;
  keyCache.set(key, { v, t: now() });
  if (keyCache.size > 5000) keyCache.clear();
  return v;
}

/** Страница, с которой пришло событие, относится к сайту проекта (или его поддомену). */
function allowedOrigin(headers: Headers, host: string): boolean {
  const from = siteHost(headers.get("origin") || headers.get("referer"));
  if (!from) return false;
  if (!host) return LOCAL.has(from);
  return from === host || from.endsWith(`.${host}`);
}

const RETENTION_DAYS = Math.max(30, Number(process.env.ANALYTICS_RETENTION_DAYS) || 395);
let lastCleanup = 0;
function cleanup() {
  const t = now();
  if (t - lastCleanup < 3600_000) return;
  lastCleanup = t;
  db().prepare("DELETE FROM events WHERE ts < ?").run(t - RETENTION_DAYS * 86400_000);
}

export function collect(
  body: Record<string, unknown>,
  headers: Headers,
  ipKey: string,
): "ok" | "bad" | "unknown_key" | "limited" | "bot" | "forbidden" {
  const key = s(body.k, 64);
  if (!key) return "bad";
  const info = projectByKey(key);
  if (!info) return "unknown_key";
  const projectId = info.id;
  if (!allowedOrigin(headers, info.host)) return "forbidden";
  if (tooMany(`ip:${ipKey}`, 600) || tooMany(`p:${projectId}`, 6000)) return "limited";
  cleanup();

  const ua = parseUA(headers.get("user-agent") || "");
  if (ua.bot) return "bot";

  const visitor = s(body.v, 40);
  const session = s(body.s, 40);
  const pv = s(body.p, 40);
  if (!ID.test(visitor) || !ID.test(session) || (pv && !ID.test(pv))) return "bad";
  if (tooMany(`${projectId}:${visitor}`)) return "limited";

  const d = db();
  const type = body.t;

  if (type === "leave") {
    const ms = Math.min(Math.max(Number(body.d) || 0, 0), 6 * 3600_000);
    if (!pv) return "bad";
    d.prepare("UPDATE events SET duration_ms = MAX(duration_ms, ?) WHERE project_id = ? AND pv_id = ? AND kind = 'pv'").run(
      Math.round(ms), projectId, pv,
    );
    return "ok";
  }
  if (type !== "pv" && type !== "goal") return "bad";

  let path = s(body.u, 300) || "/";
  if (!path.startsWith("/")) path = "/" + path;
  let refHost = "";
  try {
    refHost = body.r ? new URL(s(body.r, 500)).hostname.replace(/^www\./, "").toLowerCase() : "";
  } catch {}
  const q = (body.q && typeof body.q === "object" ? body.q : {}) as Record<string, unknown>;
  const utm = {
    source: s(q.source, 100).toLowerCase(),
    medium: s(q.medium, 100).toLowerCase(),
    campaign: s(q.campaign, 150),
    term: s(q.term, 150),
    content: s(q.content, 150),
  };
  const lang = s(body.l, 20);
  const country =
    headers.get("x-vercel-ip-country") ||
    headers.get("cf-ipcountry") ||
    (lang.match(/-([A-Za-z]{2})$/)?.[1] ?? "").toUpperCase();
  const tz = s(body.z, 60);
  let city = headers.get("x-vercel-ip-city") || "";
  try {
    city = decodeURIComponent(city);
  } catch {}
  const region = city || tz;

  d.prepare(
    `INSERT INTO events (project_id, ts, kind, pv_id, visitor_id, session_id, path, referrer, source,
      utm_source, utm_medium, utm_campaign, utm_term, utm_content, device, browser, os, country, region, goal, goal_label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    projectId, now(), type, pv || null, visitor, session, path, refHost,
    classify(refHost, utm.source, utm.medium),
    utm.source, utm.medium, utm.campaign, utm.term, utm.content,
    ua.device, ua.browser, ua.os, country.slice(0, 2).toUpperCase(), region.slice(0, 60),
    type === "goal" ? s(body.g, 60) : "", type === "goal" ? s(body.gl, 120) : "",
  );
  return "ok";
}

// ───────── отчёт ─────────
const COUNTRY_NAMES: Record<string, string> = {
  RU: "Россия", UA: "Украина", BY: "Беларусь", KZ: "Казахстан", UZ: "Узбекистан", AM: "Армения", GE: "Грузия",
  AZ: "Азербайджан", KG: "Киргизия", TR: "Турция", DE: "Германия", US: "США", GB: "Великобритания", FR: "Франция",
  IT: "Италия", ES: "Испания", PL: "Польша", NL: "Нидерланды", AE: "ОАЭ", IL: "Израиль", CN: "Китай", RS: "Сербия",
  CY: "Кипр", LV: "Латвия", LT: "Литва", EE: "Эстония", FI: "Финляндия", MD: "Молдова", TH: "Таиланд",
};
const TZ_NAMES: Record<string, string> = {
  "Europe/Moscow": "Москва и центр", "Europe/Simferopol": "Крым", "Europe/Kaliningrad": "Калининград",
  "Europe/Samara": "Самара", "Asia/Yekaterinburg": "Екатеринбург и Урал", "Asia/Omsk": "Омск",
  "Asia/Novosibirsk": "Новосибирск", "Asia/Krasnoyarsk": "Красноярск", "Asia/Irkutsk": "Иркутск",
  "Asia/Yakutsk": "Якутск", "Asia/Vladivostok": "Владивосток", "Asia/Magadan": "Магадан",
  "Asia/Kamchatka": "Камчатка", "Europe/Volgograd": "Волгоград", "Europe/Saratov": "Саратов",
  "Europe/Kirov": "Киров", "Europe/Astrakhan": "Астрахань", "Europe/Ulyanovsk": "Ульяновск",
  "Europe/Minsk": "Минск", "Europe/Kiev": "Киев", "Europe/Kyiv": "Киев", "Asia/Almaty": "Алматы",
  "Asia/Tashkent": "Ташкент", "Asia/Yerevan": "Ереван", "Asia/Tbilisi": "Тбилиси", "Europe/Istanbul": "Стамбул",
  "Asia/Dubai": "Дубай", "Europe/Berlin": "Берлин", "Europe/London": "Лондон",
};

type Range = { from: number; to: number; tzOffsetMin: number };

export function stats(projectId: number, { from, to, tzOffsetMin }: Range): AnalyticsStats {
  const d = db();
  const W = "project_id = ? AND ts >= ? AND ts < ?";
  const args = [projectId, from, to] as const;
  const one = (sql: string) => d.prepare(sql).get(...args)!;
  const rows = (sql: string, ...extra: (string | number)[]) => d.prepare(sql).all(...args, ...extra);
  const breakdown = (col: string, kind = "pv", label?: (v: string) => string, limit = 12): Breakdown =>
    rows(
      `SELECT ${col} AS k, COUNT(DISTINCT session_id) AS n FROM events WHERE ${W} AND kind = '${kind}' GROUP BY k ORDER BY n DESC LIMIT ?`,
      limit,
    ).map((r) => ({ label: label ? label(String(r.k ?? "")) : String(r.k || "Не определено"), value: Number(r.n) }));

  const tot = one(
    `SELECT COUNT(*) AS pv, COUNT(DISTINCT visitor_id) AS v, COUNT(DISTINCT session_id) AS s FROM events WHERE ${W} AND kind = 'pv'`,
  );
  // Сессия: число просмотров и длительность (от первого просмотра до конца последнего).
  const sess = one(
    `SELECT COUNT(*) AS n, SUM(CASE WHEN pv = 1 AND dur < 15000 THEN 1 ELSE 0 END) AS bounces, AVG(dur) AS avg_dur, AVG(pv) AS avg_pv
     FROM (SELECT session_id, COUNT(*) AS pv, MAX(ts + duration_ms) - MIN(ts) AS dur FROM events WHERE ${W} AND kind = 'pv' GROUP BY session_id)`,
  );
  const goalRow = one(`SELECT COUNT(*) AS n, COUNT(DISTINCT session_id) AS s FROM events WHERE ${W} AND kind = 'goal'`);
  const goalsTotal = Number(goalRow.n);

  const bucket: "hour" | "day" = to - from <= 2 * 86400_000 ? "hour" : "day";
  const size = bucket === "hour" ? 3600_000 : 86400_000;
  const off = tzOffsetMin * 60_000;
  const bucketExpr = `((ts + ${off}) / ${size}) * ${size} - ${off}`;
  const seriesRows = rows(
    `SELECT ${bucketExpr} AS b, COUNT(*) AS pv, COUNT(DISTINCT visitor_id) AS v, COUNT(DISTINCT session_id) AS s
     FROM events WHERE ${W} AND kind = 'pv' GROUP BY b`,
  );
  const goalRows = rows(`SELECT ${bucketExpr} AS b, COUNT(*) AS n FROM events WHERE ${W} AND kind = 'goal' GROUP BY b`);
  const byB = new Map(seriesRows.map((r) => [Number(r.b), r]));
  const gByB = new Map(goalRows.map((r) => [Number(r.b), Number(r.n)]));
  const series: AnalyticsStats["series"] = [];
  const goalSeries: AnalyticsStats["goalSeries"] = [];
  const start = Math.floor((from + off) / size) * size - off;
  for (let t = start; t < to; t += size) {
    const r = byB.get(t);
    series.push({ t, pageviews: Number(r?.pv ?? 0), visitors: Number(r?.v ?? 0), sessions: Number(r?.s ?? 0) });
    goalSeries.push({ t, goals: gByB.get(t) ?? 0 });
    if (series.length > 400) break;
  }

  // Источник сессии — по её первому просмотру.
  const firstPv = `SELECT * FROM events WHERE id IN (SELECT MIN(id) FROM events WHERE ${W} AND kind = 'pv' GROUP BY session_id)`;
  const sources = rows(`SELECT source AS k, COUNT(*) AS n FROM (${firstPv}) GROUP BY k ORDER BY n DESC`).map((r) => ({
    label: SOURCE_LABELS[String(r.k)] ?? String(r.k),
    value: Number(r.n),
  }));
  const referrers = rows(
    `SELECT referrer AS k, COUNT(*) AS n FROM (${firstPv}) WHERE referrer != '' GROUP BY k ORDER BY n DESC LIMIT 12`,
  ).map((r) => ({ label: String(r.k), value: Number(r.n) }));
  const utm = rows(
    `SELECT utm_source, utm_medium, utm_campaign, COUNT(*) AS n FROM (${firstPv})
     WHERE utm_source != '' OR utm_medium != '' OR utm_campaign != '' GROUP BY 1, 2, 3 ORDER BY n DESC LIMIT 20`,
  ).map((r) => ({ source: String(r.utm_source), medium: String(r.utm_medium), campaign: String(r.utm_campaign), sessions: Number(r.n) }));

  const pages = rows(
    `SELECT path, COUNT(*) AS views, COUNT(DISTINCT visitor_id) AS v, AVG(NULLIF(duration_ms, 0)) AS avg
     FROM events WHERE ${W} AND kind = 'pv' GROUP BY path ORDER BY views DESC LIMIT 20`,
  ).map((r) => ({ path: String(r.path), views: Number(r.views), visitors: Number(r.v), avgSec: Number(r.avg ?? 0) / 1000 }));

  const goals = rows(
    `SELECT goal AS k, COUNT(*) AS n FROM events WHERE ${W} AND kind = 'goal' GROUP BY k ORDER BY n DESC LIMIT 20`,
  ).map((r) => ({ label: String(r.k), value: Number(r.n) }));

  const sessions = Number(sess.n ?? 0);
  return {
    from,
    to,
    bucket,
    totals: {
      pageviews: Number(tot.pv),
      visitors: Number(tot.v),
      sessions: Number(tot.s),
      bounceRate: sessions ? Number(sess.bounces ?? 0) / sessions : 0,
      avgSessionSec: Number(sess.avg_dur ?? 0) / 1000,
      pagesPerSession: Number(sess.avg_pv ?? 0),
      goals: goalsTotal,
      conversion: sessions ? Math.min(1, Number(goalRow.s) / sessions) : 0,
    },
    series,
    goalSeries,
    sources,
    referrers,
    utm,
    devices: breakdown("device"),
    browsers: breakdown("browser"),
    os: breakdown("os"),
    countries: breakdown("country", "pv", (c) => (c ? COUNTRY_NAMES[c] ?? c : "Не определено")),
    regions: breakdown("region", "pv", (z) => (z ? TZ_NAMES[z] ?? z.split("/").pop()!.replace(/_/g, " ") : "Не определено")),
    pages,
    goals,
  };
}

/** Период из параметров запроса: from/to (мс) или days. Не больше года. */
export function parseRange(url: URL): Range {
  const t = now();
  const tzOffsetMin = Math.max(-840, Math.min(840, Number(url.searchParams.get("tz")) || 0));
  let to = Number(url.searchParams.get("to")) || t;
  let from = Number(url.searchParams.get("from")) || 0;
  const days = Number(url.searchParams.get("days"));
  if (!from) from = to - (days > 0 ? days : 30) * 86400_000;
  to = Math.min(to, t + 60_000);
  from = Math.max(from, to - 366 * 86400_000);
  if (from >= to) from = to - 86400_000;
  return { from, to, tzOffsetMin };
}
