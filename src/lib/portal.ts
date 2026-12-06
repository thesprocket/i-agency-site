/**
 * Общие типы и помощники для админки (/admin) и кабинета клиента (/cabinet).
 * Файл без серверного кода: его импортируют и API, и страницы.
 */

export type ProjectStatus = "active" | "delivered";

export type ProjectView = {
  id: number;
  title: string;
  briefCode: string;
  status: ProjectStatus;
  currentStage: number;
  createdAt: number;
  deliveredAt: number | null;
  progress: number;
  /** Только для админа. */
  clientLogin: string | null;
  /** Только для админа. */
  analyticsKey: string | null;
  siteUrl: string | null;
  stages: {
    id: number;
    idx: number;
    title: string;
    text: string;
    /** Ориентировочный срок этапа из «Процесса». */
    time: string;
    done: boolean;
    doneAt: number | null;
    tasks: { id: number; title: string; done: boolean }[];
  }[];
  requirements: { id: number; text: string; done: boolean; fromBrief: boolean }[];
  comments: { id: number; stageId: number | null; text: string; internal: boolean; author: string; createdAt: number }[];
};

export type ProjectListItem = {
  id: number;
  title: string;
  briefCode: string;
  status: ProjectStatus;
  currentStage: number;
  progress: number;
  createdAt: number;
  deliveredAt: number | null;
};

export type BriefItem = {
  id: number;
  code: string;
  createdAt: number;
  telegramOk: boolean;
  summary: string;
  answers: { question: string; answer: string }[];
  projectId: number | null;
  projectStatus: string | null;
};

export type Breakdown = { label: string; value: number }[];

export type AnalyticsStats = {
  from: number;
  to: number;
  bucket: "hour" | "day";
  totals: {
    pageviews: number;
    visitors: number;
    sessions: number;
    bounceRate: number;
    avgSessionSec: number;
    pagesPerSession: number;
    goals: number;
    /** Доля визитов, в которых была хотя бы одна цель. */
    conversion: number;
  };
  series: { t: number; pageviews: number; visitors: number; sessions: number }[];
  sources: Breakdown;
  referrers: Breakdown;
  utm: { source: string; medium: string; campaign: string; sessions: number }[];
  devices: Breakdown;
  browsers: Breakdown;
  os: Breakdown;
  countries: Breakdown;
  regions: Breakdown;
  pages: { path: string; views: number; visitors: number; avgSec: number }[];
  goals: Breakdown;
  goalSeries: { t: number; goals: number }[];
};

export const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
export const fmtDateTime = (ms: number) =>
  new Date(ms).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const fmtNum = (n: number) => n.toLocaleString("ru-RU");
export const fmtPct = (x: number) => `${Math.round(x * 100)}%`;
export function fmtDuration(sec: number) {
  const s = Math.round(sec);
  if (s < 60) return `${s} с`;
  const m = Math.floor(s / 60);
  return `${m} мин ${String(s % 60).padStart(2, "0")} с`;
}

/** Понятные названия целей, которые трекер собирает сам. */
export const GOAL_NAMES: Record<string, string> = {
  form_submit: "Отправка формы",
  click_phone: "Клик по телефону",
  click_email: "Клик по почте",
  click_telegram: "Клик по Telegram",
  click_whatsapp: "Клик по WhatsApp",
  click_vk: "Клик по VK",
};

/** Запрос к нашему API с JSON. Ошибка сервера превращается в понятное сообщение. */
export async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string; retryAfter?: number };
  if (!res.ok) {
    const err = new Error(data.message || data.error || `Ошибка ${res.status}`) as Error & { status?: number; data?: unknown };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
