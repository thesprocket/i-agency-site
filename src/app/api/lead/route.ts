/**
 * Приём брифа из квиза. Бриф обезличен: только ответы на вопросы, без имени и контактов.
 * Сервер присваивает брифу номер (например, IA-4821) и отправляет его в Telegram-чат через бота.
 * Клиент потом сам пишет нам в Telegram или на почту и называет этот номер.
 *
 * Переменные окружения (файл .env.local, пример в .env.example):
 *   TELEGRAM_BOT_TOKEN — токен бота от @BotFather
 *   TELEGRAM_CHAT_ID   — id чата, куда слать брифы (свой id можно узнать у @userinfobot;
 *                        перед этим нужно написать боту /start, иначе бот не сможет вам писать)
 * Без них (или если Telegram не ответил) номер не выдаётся: клиент всё равно отправит бриф сам —
 * полный текст брифа подставляется в его сообщение.
 */
import { randomInt } from "node:crypto";
import { briefText, validateAnswers } from "@/lib/quiz";

// Простая защита от спама: не больше 5 брифов с одного адреса за 10 минут (в памяти, адреса не сохраняются).
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 5;
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > LIMIT;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  // Скрытое поле: живой человек его не видит и не заполняет.
  if (typeof body.company === "string" && body.company.trim()) return Response.json({ ok: true, code: "IA-0000" });

  const answers = validateAnswers(body.answers);
  if (!answers) return Response.json({ ok: false, error: "bad_answers" }, { status: 400 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return Response.json({ ok: false, error: "too_many" }, { status: 429 });

  const code = `IA-${randomInt(1000, 10000)}`;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.warn("[brief] TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID не заданы — бриф не отправлен в бота:", code);
    return Response.json({ ok: false, error: "not_configured" });
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: `${briefText(answers, code)}\n\nКлиент напишет вам сам и назовёт номер ${code}.`,
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) {
    console.error("[brief] Telegram ответил", res.status, await res.text());
    return Response.json({ ok: false, error: "telegram" });
  }
  return Response.json({ ok: true, code });
}
