/**
 * Загрузка фото к отзыву — по одному файлу за запрос, тело запроса = байты файла (так у клиента виден прогресс).
 *   POST (тело — файл, до 10 МБ) → { photo }
 * Удалить загруженное фото — POST /api/cabinet/reviews { action: "deletePhoto", id }.
 * Тип проверяется по содержимому, EXIF и геоданные стираются, имя случайное (src/lib/server/images.ts).
 */
import { currentClient, json, sameOrigin } from "@/lib/server/auth";
import { BodyError, rateHit, readBytes } from "@/lib/server/guard";
import { ImageError, ReviewError, uploadPhoto } from "@/lib/server/reviews";
import { REVIEW_PHOTO_MAX_BYTES } from "@/lib/reviews";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const client = await currentClient();
  if (!client) return json({ ok: false, error: "unauthorized" }, 401);
  const wait = rateHit([
    { key: `review:photo:${client.id}`, limit: 40, windowMs: 3600_000 },
    { key: "review:photo:all", limit: 300, windowMs: 3600_000 },
  ]);
  if (wait > 0) return json({ ok: false, error: "too_many", message: "Слишком много загрузок. Попробуйте позже", retryAfter: wait }, 429, { "Retry-After": String(wait) });
  let buf: Buffer;
  try {
    buf = await readBytes(request, REVIEW_PHOTO_MAX_BYTES);
  } catch (e) {
    if (e instanceof BodyError && e.status === 413) return json({ ok: false, error: "too_large", message: "Файл больше 10 МБ" }, 413);
    return json({ ok: false, error: "bad_body", message: "Файл не дошёл. Попробуйте ещё раз" }, 400);
  }
  if (!buf.length) return json({ ok: false, error: "bad_body", message: "Пустой файл" }, 400);
  try {
    return json({ ok: true, photo: await uploadPhoto(client, buf) });
  } catch (e) {
    if (e instanceof ImageError || e instanceof ReviewError) return json({ ok: false, error: "rejected", message: e.message }, e.status);
    console.error("[cabinet/reviews/photo]", e);
    return json({ ok: false, error: "server", message: "Ошибка сервера" }, 500);
  }
}

