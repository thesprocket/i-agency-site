/**
 * Сообщение в Telegram-бот студии (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID). Общий модуль для сайта и консольных скриптов.
 * Возвращает true, если сообщение доставлено. Без настроек бота ничего не шлёт и возвращает false.
 */
export async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.warn("[telegram] TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID не заданы — сообщение не отправлено");
    return false;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[telegram] ответ", res.status);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[telegram] недоступен:", e instanceof Error ? e.message : e);
    return false;
  }
}
