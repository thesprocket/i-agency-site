/**
 * Публичный список отзывов: только опубликованные (прошедшие модерацию).
 *   GET ?sort=new|high|low&photos=1&page=1&limit=10 → { summary, items, hasMore }
 * В ответе нет логинов, контактов и неопубликованных отзывов.
 */
import { json } from "@/lib/server/auth";
import { publicReviews } from "@/lib/server/reviews";
import { parseSort } from "@/lib/reviews";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const page = publicReviews({
    sort: parseSort(q.get("sort")),
    withPhotos: q.get("photos") === "1",
    page: Number(q.get("page")) || 1,
    limit: Number(q.get("limit")) || undefined,
  });
  return json({ ok: true, ...page });
}
