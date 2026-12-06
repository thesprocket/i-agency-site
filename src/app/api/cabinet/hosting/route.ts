/**
 * Блок «Хостинг» в кабинете клиента.
 *   GET                                  — сайты своего проекта (домен, тариф, дата оплаты, логин Timeweb, статус) и ссылки
 *   POST { action: "paid", siteId }      — «Я оплатил»: уведомление менеджеру, не чаще раза в час
 *   POST { action: "connect", siteId, login } — логин аккаунта Timeweb на проверку менеджеру
 * Клиент видит и меняет только сайты своего проекта: projectId берётся из сессии, а не из запроса.
 */
import { currentClient, json, readJson, sameOrigin } from "@/lib/server/auth";
import { HostingError, clientConnect, clientHosting, clientPaid } from "@/lib/server/hosting";

export async function GET() {
  const client = await currentClient();
  if (!client) return json({ ok: false, error: "unauthorized" }, 401);
  return json({ ok: true, ...clientHosting(client.projectId) });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const client = await currentClient();
  if (!client) return json({ ok: false, error: "unauthorized" }, 401);
  const body = await readJson(request, 4 * 1024);
  if (!body) return json({ ok: false, error: "bad_json" }, 400);
  try {
    if (body.action === "paid") await clientPaid(client.projectId, body.siteId);
    else if (body.action === "connect") await clientConnect(client.projectId, body.siteId ?? null, body.login);
    else return json({ ok: false, error: "bad_action" }, 400);
    return json({ ok: true, ...clientHosting(client.projectId) });
  } catch (e) {
    if (e instanceof HostingError)
      return json(
        { ok: false, error: "rejected", message: e.message, retryAfter: e.retryAfter },
        e.status,
        e.retryAfter ? { "Retry-After": String(e.retryAfter) } : undefined,
      );
    console.error("[cabinet/hosting]", e);
    return json({ ok: false, error: "server", message: "Ошибка сервера" }, 500);
  }
}
