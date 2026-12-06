/**
 * Приём событий аналитики с сайтов заказчиков (трекер public/t.js).
 * Запросы приходят с чужих доменов, поэтому CORS открыт; проект определяется по ключу (NEXT_PUBLIC_ANALYTICS_KEY),
 * а события принимаются только со страниц домена этого проекта (см. src/lib/server/analytics.ts).
 * Тело — JSON до 4 КБ, отправленный как text/plain (sendBeacon), чтобы браузер не делал предварительный запрос.
 */
import { collect } from "@/lib/server/analytics";
import { BodyError, clientIp, ipHash, readBody } from "@/lib/server/guard";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

const reply = (status: number) => new Response(null, { status, headers: CORS });

export async function OPTIONS() {
  return reply(204);
}

export async function POST(request: Request) {
  let text: string;
  try {
    text = await readBody(request, 4000);
  } catch (e) {
    return reply(e instanceof BodyError ? e.status : 400);
  }
  if (!text) return reply(400);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return reply(400);
  const res = collect(body as Record<string, unknown>, request.headers, ipHash(clientIp(request)));
  const status =
    res === "ok" || res === "bot" ? 204 : res === "unknown_key" || res === "forbidden" ? 403 : res === "limited" ? 429 : 400;
  return reply(status);
}
