/**
 * Отзывы клиентов (10 декабря 2026, docs/portal.md).
 *
 * Правила руководителя: отзыв оставляет только вошедший клиент и только после «Сайт сдан»; один отзыв на проект;
 * подпись на сайте — название проекта, имён и контактов нет. Новый и изменённый отзыв уходит на модерацию,
 * на сайте видны только опубликованные. О новом отзыве команде пишет бот в Telegram; клиент видит смену статуса
 * в кабинете (своих каналов связи с клиентом у сайта нет).
 */
import { db, now, tx } from "./db";
import { ImageError, removeFiles, saveReviewPhoto } from "./images";
import { sendTelegram } from "./notify.mjs";
import {
  REVIEWS_PAGE,
  REVIEW_AUTHOR_MAX,
  REVIEW_PHOTOS_MAX,
  REVIEW_REASON_MAX,
  REVIEW_REPLY_MAX,
  REVIEW_TEXT_MAX,
  cleanText,
  reviewProblem,
  type AdminReview,
  type MyReview,
  type PublicReview,
  type PublicReviewsPage,
  type ReviewPhoto,
  type ReviewSort,
  type ReviewStatus,
} from "@/lib/reviews";

export class ReviewError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
export { ImageError };

type Row = Record<string, unknown>;
type Client = { id: number; projectId: number };

/** Фото, загруженные, но не прикреплённые к отзыву дольше суток, удаляются. */
const ORPHAN_MS = 24 * 3600_000;

const photoUrl = (name: string) => `/api/reviews/photo/${name}`;

function photosOf(reviewIds: number[]): Map<number, ReviewPhoto[]> {
  const out = new Map<number, ReviewPhoto[]>();
  if (!reviewIds.length) return out;
  const rows = db()
    .prepare(`SELECT id, review_id, file, thumb, width, height FROM review_photos WHERE review_id IN (${reviewIds.map(() => "?").join(",")}) ORDER BY pos, id`)
    .all(...reviewIds);
  for (const r of rows) {
    const list = out.get(Number(r.review_id)) ?? [];
    list.push(toPhoto(r));
    out.set(Number(r.review_id), list);
  }
  return out;
}
const toPhoto = (r: Row): ReviewPhoto => ({
  id: Number(r.id),
  src: photoUrl(String(r.file)),
  thumb: photoUrl(String(r.thumb)),
  width: Number(r.width),
  height: Number(r.height),
});

function toMy(r: Row, photos: ReviewPhoto[]): MyReview {
  return {
    id: Number(r.id),
    rating: Number(r.rating),
    text: String(r.text),
    author: String(r.author),
    status: String(r.status) as ReviewStatus,
    rejectReason: r.reject_reason == null ? null : String(r.reject_reason),
    reply: r.company_reply == null ? null : String(r.company_reply),
    photos,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
    publishedAt: r.published_at == null ? null : Number(r.published_at),
    statusChanged: Number(r.status_seen) === 0,
  };
}

/** Удалить из базы и с диска фото, не прикреплённые к отзыву дольше суток. */
export function purgeOrphanPhotos(nowMs = now()) {
  const d = db();
  const rows = d.prepare("SELECT id, file, thumb FROM review_photos WHERE review_id IS NULL AND created_at < ?").all(nowMs - ORPHAN_MS);
  if (!rows.length) return 0;
  d.prepare("DELETE FROM review_photos WHERE review_id IS NULL AND created_at < ?").run(nowMs - ORPHAN_MS);
  removeFiles(rows.flatMap((r) => [String(r.file), String(r.thumb)]));
  return rows.length;
}

// ───────── кабинет клиента ─────────

/** Можно ли клиенту оставить отзыв: только после сдачи сайта. */
export function canReview(projectId: number): boolean {
  const p = db().prepare("SELECT status FROM projects WHERE id = ?").get(projectId);
  return p?.status === "delivered";
}

/** Отзыв клиента (или null). markSeen — клиент открыл «Мои отзывы»: отметка «статус изменился» показывается один раз. */
export function myReview(client: Client, markSeen = false): MyReview | null {
  const d = db();
  const r = d.prepare("SELECT * FROM reviews WHERE client_id = ? AND project_id = ?").get(client.id, client.projectId);
  if (!r) return null;
  const out = toMy(r, photosOf([Number(r.id)]).get(Number(r.id)) ?? []);
  if (markSeen && out.statusChanged) d.prepare("UPDATE reviews SET status_seen = 1 WHERE id = ?").run(out.id);
  return out;
}

/** Фото, загруженные клиентом для отзыва, который он ещё не отправил. */
export function pendingPhotos(clientId: number): ReviewPhoto[] {
  return db()
    .prepare("SELECT id, file, thumb, width, height FROM review_photos WHERE client_id = ? AND review_id IS NULL ORDER BY id")
    .all(clientId)
    .map(toPhoto);
}

/** Загрузить одно фото (ещё не прикреплённое к отзыву). */
export async function uploadPhoto(client: Client, buf: Buffer): Promise<ReviewPhoto> {
  if (!canReview(client.projectId)) throw new ReviewError("Отзыв можно оставить после сдачи сайта", 403);
  purgeOrphanPhotos();
  const d = db();
  const loose = Number(d.prepare("SELECT COUNT(*) AS n FROM review_photos WHERE client_id = ? AND review_id IS NULL").get(client.id)!.n);
  if (loose >= REVIEW_PHOTOS_MAX) throw new ReviewError(`Не больше ${REVIEW_PHOTOS_MAX} фото`, 409);
  const saved = await saveReviewPhoto(buf);
  const id = Number(
    d.prepare("INSERT INTO review_photos (client_id, file, thumb, width, height, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(client.id, saved.file, saved.thumb, saved.width, saved.height, now()).lastInsertRowid,
  );
  return { id, src: photoUrl(saved.file), thumb: photoUrl(saved.thumb), width: saved.width, height: saved.height };
}

/** Удалить своё фото до отправки отзыва (или убрать из отзыва при правке — см. saveReview). */
export function deletePhoto(client: Client, photoId: number) {
  const d = db();
  const r = d.prepare("SELECT file, thumb FROM review_photos WHERE id = ? AND client_id = ? AND review_id IS NULL").get(photoId, client.id);
  if (!r) throw new ReviewError("Фото не найдено", 404);
  d.prepare("DELETE FROM review_photos WHERE id = ?").run(photoId);
  removeFiles([String(r.file), String(r.thumb)]);
}

function parsePhotoIds(v: unknown): number[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new ReviewError("Неверный список фото");
  const ids = v.map(Number);
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) throw new ReviewError("Неверный список фото");
  if (new Set(ids).size !== ids.length) throw new ReviewError("Фото повторяется");
  if (ids.length > REVIEW_PHOTOS_MAX) throw new ReviewError(`Не больше ${REVIEW_PHOTOS_MAX} фото`);
  return ids;
}

/**
 * Создать или изменить свой отзыв. После любого изменения отзыв снова уходит на модерацию и скрывается с сайта.
 * photos — id фото в нужном порядке: загруженные клиентом и ещё не прикреплённые или уже прикреплённые к этому отзыву.
 * Фото отзыва, которых нет в списке, удаляются.
 */
export async function saveReview(client: Client, body: Record<string, unknown>, mode: "create" | "update"): Promise<MyReview> {
  if (!canReview(client.projectId)) throw new ReviewError("Отзыв можно оставить после сдачи сайта", 403);
  const text = cleanText(body.text, REVIEW_TEXT_MAX);
  const problem = reviewProblem(body.rating, text);
  if (problem) throw new ReviewError(problem);
  const rating = Number(body.rating);
  const ids = parsePhotoIds(body.photos);
  const t = now();
  const d = db();

  const removed: string[] = [];
  tx(() => {
    const existing = d.prepare("SELECT id FROM reviews WHERE project_id = ?").get(client.projectId);
    let reviewId: number;
    if (mode === "create") {
      if (existing) throw new ReviewError("Отзыв по этому проекту уже есть — его можно изменить", 409);
      const title = String(d.prepare("SELECT title FROM projects WHERE id = ?").get(client.projectId)?.title ?? "");
      reviewId = Number(
        d.prepare(
          "INSERT INTO reviews (client_id, project_id, rating, text, author, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)",
        ).run(client.id, client.projectId, rating, text, (title || "Клиент студии").slice(0, REVIEW_AUTHOR_MAX), t, t).lastInsertRowid,
      );
    } else {
      const own = d.prepare("SELECT id FROM reviews WHERE project_id = ? AND client_id = ?").get(client.projectId, client.id);
      if (!own) throw new ReviewError("Отзыв не найден", 404);
      reviewId = Number(own.id);
      d.prepare(
        "UPDATE reviews SET rating = ?, text = ?, status = 'pending', reject_reason = NULL, published_at = NULL, status_seen = 1, updated_at = ? WHERE id = ?",
      ).run(rating, text, t, reviewId);
    }

    // Каждое фото — своё: либо ещё не прикреплённое, либо уже из этого отзыва.
    const check = d.prepare("SELECT id FROM review_photos WHERE id = ? AND client_id = ? AND (review_id IS NULL OR review_id = ?)");
    for (const id of ids) if (!check.get(id, client.id, reviewId)) throw new ReviewError("Фото не найдено — загрузите его заново", 404);
    const dropped = d
      .prepare(`SELECT id, file, thumb FROM review_photos WHERE review_id = ?${ids.length ? ` AND id NOT IN (${ids.map(() => "?").join(",")})` : ""}`)
      .all(reviewId, ...ids);
    for (const r of dropped) removed.push(String(r.file), String(r.thumb));
    d.prepare(`DELETE FROM review_photos WHERE review_id = ?${ids.length ? ` AND id NOT IN (${ids.map(() => "?").join(",")})` : ""}`).run(reviewId, ...ids);
    const attach = d.prepare("UPDATE review_photos SET review_id = ?, pos = ? WHERE id = ?");
    ids.forEach((id, i) => attach.run(reviewId, i, id));
  });
  removeFiles(removed);

  const saved = myReview(client)!;
  await sendTelegram(
    [
      mode === "create" ? "⭐ Новый отзыв на модерации" : "✏️ Клиент изменил отзыв — снова на модерации",
      `Проект: ${saved.author}`,
      `Оценка: ${"★".repeat(saved.rating)}${"☆".repeat(5 - saved.rating)}`,
      `Фото: ${saved.photos.length}`,
      "",
      saved.text.slice(0, 600),
      "",
      "Модерация: панель администратора → «Отзывы»",
    ].join("\n"),
  ).catch(() => false);
  return saved;
}

/** Удалить свой отзыв вместе с фото. */
export function deleteMyReview(client: Client) {
  const d = db();
  const r = d.prepare("SELECT id FROM reviews WHERE project_id = ? AND client_id = ?").get(client.projectId, client.id);
  if (!r) throw new ReviewError("Отзыв не найден", 404);
  dropReview(Number(r.id));
}

function dropReview(id: number) {
  const d = db();
  const files = tx(() => {
    const rows = d.prepare("SELECT file, thumb FROM review_photos WHERE review_id = ?").all(id);
    d.prepare("DELETE FROM review_photos WHERE review_id = ?").run(id);
    d.prepare("DELETE FROM reviews WHERE id = ?").run(id);
    return rows.flatMap((r) => [String(r.file), String(r.thumb)]);
  });
  removeFiles(files);
}

// ───────── публичная страница ─────────

const SORT_SQL: Record<ReviewSort, string> = {
  new: "published_at DESC, id DESC",
  high: "rating DESC, published_at DESC, id DESC",
  low: "rating ASC, published_at DESC, id DESC",
};

/** Опубликованные отзывы: сводка, страница списка и признак «есть ещё». */
export function publicReviews(opts: { sort?: ReviewSort; withPhotos?: boolean; page?: number; limit?: number } = {}): PublicReviewsPage {
  const d = db();
  const sort = opts.sort ?? "new";
  const limit = Math.min(Math.max(1, Math.floor(opts.limit ?? REVIEWS_PAGE)), 50);
  const page = Math.min(Math.max(1, Math.floor(opts.page ?? 1)), 1000);

  const dist = [0, 0, 0, 0, 0];
  for (const r of d.prepare("SELECT rating, COUNT(*) AS n FROM reviews WHERE status = 'published' GROUP BY rating").all()) {
    dist[Number(r.rating) - 1] = Number(r.n);
  }
  const count = dist.reduce((a, b) => a + b, 0);
  const average = count ? dist.reduce((a, n, i) => a + n * (i + 1), 0) / count : 0;

  const where = `status = 'published'${opts.withPhotos ? " AND EXISTS (SELECT 1 FROM review_photos p WHERE p.review_id = reviews.id)" : ""}`;
  const rows = d
    .prepare(`SELECT id, author, rating, text, published_at, company_reply FROM reviews WHERE ${where} ORDER BY ${SORT_SQL[sort]} LIMIT ? OFFSET ?`)
    .all(limit + 1, (page - 1) * limit);
  const hasMore = rows.length > limit;
  const list = rows.slice(0, limit);
  const photos = photosOf(list.map((r) => Number(r.id)));
  const items: PublicReview[] = list.map((r) => ({
    id: Number(r.id),
    author: String(r.author),
    rating: Number(r.rating),
    text: String(r.text),
    date: Number(r.published_at),
    photos: photos.get(Number(r.id)) ?? [],
    reply: r.company_reply == null ? null : String(r.company_reply),
  }));
  return { summary: { count, average, dist }, items, hasMore };
}

/**
 * Кто может видеть файл фото: published — все; иначе только автор отзыва (или загрузивший) и админ.
 * null — файла нет в базе.
 */
export function photoAccess(name: string): { published: boolean; clientId: number } | null {
  const r = db()
    .prepare("SELECT p.client_id, r.status FROM review_photos p LEFT JOIN reviews r ON r.id = p.review_id WHERE p.file = ? OR p.thumb = ?")
    .get(name, name);
  if (!r) return null;
  return { published: r.status === "published", clientId: Number(r.client_id) };
}

// ───────── модерация ─────────

export function adminReviews(status?: ReviewStatus | null): { items: AdminReview[]; counts: Record<ReviewStatus, number> } {
  const d = db();
  const rows = d
    .prepare(
      `SELECT r.*, p.title AS project_title, c.login AS client_login
       FROM reviews r JOIN projects p ON p.id = r.project_id JOIN clients c ON c.id = r.client_id
       ${status ? "WHERE r.status = ?" : ""}
       ORDER BY r.status = 'pending' DESC, r.updated_at DESC`,
    )
    .all(...(status ? [status] : []));
  const photos = photosOf(rows.map((r) => Number(r.id)));
  const counts: Record<ReviewStatus, number> = { pending: 0, published: 0, rejected: 0 };
  for (const r of d.prepare("SELECT status, COUNT(*) AS n FROM reviews GROUP BY status").all()) counts[String(r.status) as ReviewStatus] = Number(r.n);
  return {
    items: rows.map((r) => ({
      ...toMy(r, photos.get(Number(r.id)) ?? []),
      projectId: Number(r.project_id),
      projectTitle: String(r.project_title),
      clientLogin: String(r.client_login),
    })),
    counts,
  };
}

/**
 * Действие модератора: approve, reject (reason), reply (reply; пустой — убрать ответ), author (подпись), delete.
 * Возвращает проект и короткое описание для журнала действий.
 */
export function moderate(body: Record<string, unknown>): { projectId: number; action: string; detail: string } {
  const d = db();
  const id = Number(body.id);
  const r = Number.isInteger(id) ? d.prepare("SELECT id, project_id, status FROM reviews WHERE id = ?").get(id) : undefined;
  if (!r) throw new ReviewError("Отзыв не найден", 404);
  const projectId = Number(r.project_id);
  const t = now();
  switch (body.action) {
    case "approve":
      d.prepare("UPDATE reviews SET status = 'published', reject_reason = NULL, published_at = COALESCE(published_at, ?), status_seen = 0 WHERE id = ?").run(t, id);
      return { projectId, action: "reviewApprove", detail: `Отзыв #${id}` };
    case "reject": {
      const reason = cleanText(body.reason, REVIEW_REASON_MAX);
      if (reason.length < 3) throw new ReviewError("Напишите причину отказа — её увидит клиент");
      d.prepare("UPDATE reviews SET status = 'rejected', reject_reason = ?, published_at = NULL, status_seen = 0 WHERE id = ?").run(reason.slice(0, REVIEW_REASON_MAX), id);
      return { projectId, action: "reviewReject", detail: `Отзыв #${id}: ${reason}` };
    }
    case "reply": {
      const reply = cleanText(body.reply, REVIEW_REPLY_MAX);
      d.prepare("UPDATE reviews SET company_reply = ? WHERE id = ?").run(reply ? reply.slice(0, REVIEW_REPLY_MAX) : null, id);
      return { projectId, action: "reviewReply", detail: `Отзыв #${id}` };
    }
    case "author": {
      const author = cleanText(body.author, REVIEW_AUTHOR_MAX).replace(/\s+/g, " ");
      if (author.length < 2) throw new ReviewError("Подпись — хотя бы 2 символа");
      d.prepare("UPDATE reviews SET author = ? WHERE id = ?").run(author.slice(0, REVIEW_AUTHOR_MAX), id);
      return { projectId, action: "reviewAuthor", detail: `Отзыв #${id}: ${author}` };
    }
    case "delete":
      dropReview(id);
      return { projectId, action: "reviewDelete", detail: `Отзыв #${id}` };
    default:
      throw new ReviewError("Неизвестное действие");
  }
}
