/**
 * Отзывы клиентов: общие правила и типы для сервера и интерфейса (10 декабря 2026, docs/portal.md).
 * Здесь нет обращений к базе — модуль можно подключать и в клиентские компоненты.
 */

export const REVIEW_TEXT_MIN = 20;
export const REVIEW_TEXT_MAX = 2000;
export const REVIEW_PHOTOS_MAX = 10;
/** Лимит одного файла фото до обработки. */
export const REVIEW_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const REVIEW_REASON_MAX = 500;
export const REVIEW_REPLY_MAX = 2000;
export const REVIEW_AUTHOR_MAX = 80;
/** Отзывов на одной странице публичного списка. */
export const REVIEWS_PAGE = 10;
/** Какие файлы выбирать в форме (HEIC браузер Safari перекодирует сам, см. PhotoPicker). */
export const REVIEW_PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

export type ReviewStatus = "pending" | "published" | "rejected";
export const REVIEW_STATUS_NAMES: Record<ReviewStatus, string> = {
  pending: "На модерации",
  published: "Опубликован",
  rejected: "Отклонён",
};

export type ReviewSort = "new" | "high" | "low";
export const REVIEW_SORTS: { id: ReviewSort; label: string }[] = [
  { id: "new", label: "Новые" },
  { id: "high", label: "С высокой оценкой" },
  { id: "low", label: "С низкой оценкой" },
];
export const parseSort = (v: unknown): ReviewSort => (v === "high" || v === "low" ? v : "new");

export type ReviewPhoto = { id: number; src: string; thumb: string; width: number; height: number };

/** Отзыв на публичной странице: только подпись (название проекта), без логина и контактов. */
export type PublicReview = {
  id: number;
  author: string;
  rating: number;
  text: string;
  date: number;
  photos: ReviewPhoto[];
  reply: string | null;
};

export type ReviewSummary = { count: number; average: number; /** число отзывов с 1…5 звёздами, индекс 0 — одна звезда */ dist: number[] };

export type PublicReviewsPage = { summary: ReviewSummary; items: PublicReview[]; hasMore: boolean };

/** Отзыв в кабинете клиента. */
export type MyReview = {
  id: number;
  rating: number;
  text: string;
  author: string;
  status: ReviewStatus;
  rejectReason: string | null;
  reply: string | null;
  photos: ReviewPhoto[];
  createdAt: number;
  updatedAt: number;
  publishedAt: number | null;
  /** Статус сменился после последнего просмотра в кабинете. */
  statusChanged: boolean;
};

/** Отзыв в панели администратора. */
export type AdminReview = MyReview & { projectId: number; projectTitle: string; clientLogin: string };

/** Нормализация текста: переводы строк, без управляющих символов и лишних пустых строк. */
export function cleanText(v: unknown, max: number): string {
  return String(v ?? "")
    .replace(/\r\n?/g, "\n")
    // вырезаем управляющие символы (кроме перевода строки и табуляции), невидимые и «переворачивающие» текст
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max + 1);
}

/** Длина в символах (эмодзи — один символ, как видит человек в счётчике). */
export const textLength = (s: string) => Array.from(s).length;

/** Проверка оценки и текста. Возвращает сообщение об ошибке или null. */
export function reviewProblem(rating: unknown, text: string): string | null {
  const r = Number(rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) return "Поставьте оценку от 1 до 5 звёзд";
  const n = textLength(text);
  if (n < REVIEW_TEXT_MIN) return `Текст отзыва — не короче ${REVIEW_TEXT_MIN} символов`;
  if (n > REVIEW_TEXT_MAX) return `Текст отзыва — не длиннее ${REVIEW_TEXT_MAX} символов`;
  return null;
}

/** «4,7» — средняя оценка с одним знаком. */
export const fmtRating = (x: number) => x.toFixed(1).replace(".", ",");

/** «3 отзыва», «5 отзывов». */
export function reviewsWord(n: number): string {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "отзыв";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "отзыва";
  return "отзывов";
}

/** Дата отзыва по московскому времени (одинаково на сервере и в браузере — без расхождений при гидратации). */
export const fmtReviewDate = (ms: number) =>
  new Date(ms).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow" }).replace(/\s*г\.$/, "");
