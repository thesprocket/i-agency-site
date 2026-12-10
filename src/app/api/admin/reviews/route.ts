/**
 * Модерация отзывов в панели администратора.
 *   GET ?status=pending|published|rejected → { items, counts }
 *   POST { action: "approve" | "reject" | "reply" | "author" | "delete", id, reason?, reply?, author? }
 * Только для вошедшего админа (с 2FA); действия пишутся в журнал.
 */
import { currentAdmin, json, logAdmin, readJson, sameOrigin } from "@/lib/server/auth";
import { ReviewError, adminReviews, moderate } from "@/lib/server/reviews";
import type { ReviewStatus } from "@/lib/reviews";

const STATUSES = new Set(["pending", "published", "rejected"]);
const listFor = (s: string | null) => adminReviews(s && STATUSES.has(s) ? (s as ReviewStatus) : null);

export async function GET(request: Request) {
  if (!(await currentAdmin())) return json({ ok: false, error: "unauthorized" }, 401);
  return json({ ok: true, ...listFor(new URL(request.url).searchParams.get("status")) });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const admin = await currentAdmin();
  if (!admin) return json({ ok: false, error: "unauthorized" }, 401);
  const body = await readJson(request, 16 * 1024);
  if (!body) return json({ ok: false, error: "bad_json" }, 400);
  try {
    const res = moderate(body);
    logAdmin(admin.login, res.action, res.projectId, res.detail);
    return json({ ok: true, ...listFor(typeof body.status === "string" ? body.status : null) });
  } catch (e) {
    if (e instanceof ReviewError) return json({ ok: false, error: "rejected", message: e.message }, e.status);
    console.error("[admin/reviews]", e);
    return json({ ok: false, error: "server", message: "Ошибка сервера" }, 500);
  }
}
