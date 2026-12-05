/**
 * Приём заявок с формы «Контакты». Заявка уходит в Telegram-чат через бота.
 * Нужны переменные окружения (файл .env.local, пример в .env.example):
 *   TELEGRAM_BOT_TOKEN — токен бота от @BotFather
 *   TELEGRAM_CHAT_ID   — id чата или пользователя, куда слать заявки
 * Без них форма отвечает ошибкой, и посетитель видит номер телефона.
 */

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  // Бот заполнил скрытое поле — делаем вид, что всё хорошо.
  if (clip(body.company, 100)) return Response.json({ ok: true });

  const name = clip(body.name, 100);
  const contact = clip(body.contact, 150);
  const type = clip(body.type, 60);
  const message = clip(body.message, 3000);
  if (!name || !contact) return Response.json({ ok: false, error: "required" }, { status: 400 });

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.warn("[lead] TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID не заданы, заявка не отправлена:", { name, contact, type });
    return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
  }

  const text = [`Новая заявка с сайта I-agency`, ``, `Имя: ${name}`, `Связь: ${contact}`, `Тип: ${type || "—"}`, ``, message || "(без описания)"].join("\n");

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
  if (!res.ok) {
    console.error("[lead] Telegram ответил", res.status, await res.text());
    return Response.json({ ok: false, error: "telegram" }, { status: 502 });
  }
  return Response.json({ ok: true });
}
