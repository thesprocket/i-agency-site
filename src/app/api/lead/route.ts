/**
 * Приём брифа из квиза. Бриф обезличен: только ответы на вопросы, без имени и контактов.
 * Бриф сохраняется в нашу базу и получает номер BR-0001, BR-0002…; номер и краткое содержание
 * сразу уходят в Telegram-бот студии (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID в .env.local).
 * Номер выдаётся, как только бриф сохранён в базе, даже если Telegram временно недоступен:
 * бриф всё равно виден в админке (/admin).
 *
 * Защита (аудит 6 декабря 2026): только с нашего сайта (Origin), только JSON до 32 КБ,
 * лимиты в базе — 5 брифов с адреса за 10 минут и 40 брифов всего за час.
 */
import { briefText, validateAnswers } from "@/lib/quiz";
import { json, sameOrigin } from "@/lib/server/auth";
import { BodyError, clientIp, ipHash, rateHit, readJsonObject } from "@/lib/server/guard";
import { notifyTelegram, saveBrief } from "@/lib/server/briefs";

const MAX_BODY = 32 * 1024;

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await readJsonObject(request, MAX_BODY, true);
  } catch (e) {
    return json({ ok: false, error: "bad_body" }, e instanceof BodyError ? e.status : 400);
  }

  // Скрытое поле: живой человек его не видит и не заполняет.
  if (typeof body.company === "string" && body.company.trim()) return json({ ok: true, code: "BR-0000" });

  const answers = validateAnswers(body.answers);
  if (!answers) return json({ ok: false, error: "bad_answers" }, 400);

  const wait = rateHit([
    { key: `lead:ip:${ipHash(clientIp(request))}`, limit: 5, windowMs: 10 * 60_000 },
    { key: "lead:all", limit: 40, windowMs: 3600_000 },
  ]);
  if (wait > 0) return json({ ok: false, error: "too_many", retryAfter: wait }, 429, { "Retry-After": String(wait) });

  let saved: { id: number; code: string };
  try {
    saved = saveBrief(answers);
  } catch (e) {
    console.error("[brief] не удалось сохранить бриф в базу:", e, "\n", briefText(answers));
    return json({ ok: false, error: "db" }, 500);
  }
  const telegram = await notifyTelegram(saved.id, saved.code, answers);
  return json({ ok: true, code: saved.code, telegram });
}
