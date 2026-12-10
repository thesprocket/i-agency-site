/**
 * «Мои отзывы» в кабинете клиента. Только свой отзыв (один на проект) и только после сдачи сайта.
 *   GET → { canReview, review, uploads }  (review = null, если отзыва нет; uploads — загруженные, но не отправленные фото)
 *       ?seen=1 — клиент открыл «Мои отзывы»: отметка «статус изменился» снимается
 *   POST { action: "create" | "update", rating, text, photos: [id…] } — оставить или изменить отзыв (после правки — снова модерация)
 *   POST { action: "delete" } — удалить свой отзыв вместе с фото
 *   POST { action: "deletePhoto", id } — удалить загруженное, но ещё не отправленное фото
 * Только POST: Caddy на сервере пропускает лишь GET, HEAD, POST и OPTIONS (tools/server/Caddyfile).
 */
import { currentClient, json, sameOrigin } from "@/lib/server/auth";
import { BodyError, rateHit, readJsonObject } from "@/lib/server/guard";
import { ReviewError, canReview, deleteMyReview, deletePhoto, myReview, pendingPhotos, saveReview } from "@/lib/server/reviews";

export async function GET(request: Request) {
  const client = await currentClient();
  if (!client) return json({ ok: false, error: "unauthorized" }, 401);
  const seen = new URL(request.url).searchParams.get("seen") === "1";
  return json({ ok: true, canReview: canReview(client.projectId), review: myReview(client, seen), uploads: pendingPhotos(client.id) });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const client = await currentClient();
  if (!client) return json({ ok: false, error: "unauthorized" }, 401);
  let body: Record<string, unknown>;
  try {
    body = await readJsonObject(request, 16 * 1024, true);
  } catch (e) {
    const status = e instanceof BodyError ? e.status : 400;
    return json({ ok: false, error: status === 413 ? "too_large" : status === 415 ? "bad_content_type" : "bad_json" }, status);
  }
  try {
    switch (body.action) {
      case "create":
      case "update": {
        const wait = rateHit([{ key: `review:save:${client.id}`, limit: 10, windowMs: 3600_000 }]);
        if (wait > 0) return json({ ok: false, error: "too_many", message: "Слишком часто. Попробуйте чуть позже", retryAfter: wait }, 429, { "Retry-After": String(wait) });
        return json({ ok: true, review: await saveReview(client, body, body.action) });
      }
      case "delete":
        deleteMyReview(client);
        return json({ ok: true });
      case "deletePhoto":
        deletePhoto(client, Number(body.id));
        return json({ ok: true });
      default:
        return json({ ok: false, error: "bad_action" }, 400);
    }
  } catch (e) {
    if (e instanceof ReviewError) return json({ ok: false, error: "rejected", message: e.message }, e.status);
    console.error("[cabinet/reviews]", e);
    return json({ ok: false, error: "server", message: "Ошибка сервера" }, 500);
  }
}
