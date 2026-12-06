/**
 * Хостинг клиентов в панели администратора.
 *   GET  — все сайты, уведомления «Я оплатил», заявки на подключение, список проектов и ссылки из настроек
 *   POST { action: "create" | "update" | "delete" | "confirmLogin" | "rejectLogin" | "handle", … } — см. adminHostingAction
 * Только для вошедшего админа; действия пишутся в журнал.
 */
import { currentAdmin, json, logAdmin, readJson, sameOrigin } from "@/lib/server/auth";
import { HostingError, adminHosting, adminHostingAction } from "@/lib/server/hosting";

export async function GET() {
  if (!(await currentAdmin())) return json({ ok: false, error: "unauthorized" }, 401);
  return json({ ok: true, ...adminHosting() });
}

const LOG_NAMES: Record<string, string> = {
  create: "hostingCreate",
  update: "hostingUpdate",
  delete: "hostingDelete",
  confirmLogin: "hostingConfirm",
  rejectLogin: "hostingReject",
  handle: "hostingHandle",
};

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const admin = await currentAdmin();
  if (!admin) return json({ ok: false, error: "unauthorized" }, 401);
  const body = await readJson(request, 16 * 1024);
  if (!body) return json({ ok: false, error: "bad_json" }, 400);
  try {
    const res = adminHostingAction(admin.login, body);
    logAdmin(admin.login, LOG_NAMES[String(body.action)] ?? "hosting", res.projectId, res.detail);
    return json({ ok: true, ...adminHosting() });
  } catch (e) {
    if (e instanceof HostingError) return json({ ok: false, error: "rejected", message: e.message }, e.status);
    console.error("[admin/hosting]", e);
    return json({ ok: false, error: "server", message: "Ошибка сервера" }, 500);
  }
}
