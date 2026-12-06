/**
 * Брифы: сохранение в базу с номером BR-0001 и уведомление в Telegram.
 * Бриф обезличен — только ответы квиза, без имени и контактов (решение руководителя).
 */
import { QUIZ, answerText, briefSummary, type QuizAnswer } from "@/lib/quiz";
import { SITE_URL } from "@/lib/site";
import { db, now, tx } from "./db";
import { purgeOldBriefs } from "./schema.mjs";

export const briefCode = (id: number) => `BR-${String(id).padStart(4, "0")}`;

/** Нормализация того, что ввели в поиск: «br1», «0001», «BR-0001» → BR-0001. */
export function normalizeCode(raw: string): string | null {
  const m = raw.trim().toUpperCase().match(/^(?:BR)?[\s-]*0*(\d{1,7})$/);
  return m ? briefCode(Number(m[1])) : null;
}

let lastPurge = 0;

export function saveBrief(answers: QuizAnswer[]): { id: number; code: string } {
  if (now() - lastPurge > 3600_000) {
    lastPurge = now();
    purgeOldBriefs(db());
  }
  return tx(() => {
    const d = db();
    const res = d.prepare("INSERT INTO briefs (answers, created_at) VALUES (?, ?)").run(JSON.stringify(answers), now());
    const id = Number(res.lastInsertRowid);
    const code = briefCode(id);
    d.prepare("UPDATE briefs SET code = ? WHERE id = ?").run(code, id);
    return { id, code };
  });
}

/** Номер и краткое содержание — в Telegram-бот студии. Ошибка Telegram не теряет бриф: он уже в базе. */
export async function notifyTelegram(id: number, code: string, answers: QuizAnswer[]): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.warn("[brief] TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID не заданы — уведомление не отправлено:", code);
    return false;
  }
  const refs = answers[QUIZ.findIndex((q) => q.kind === "text")];
  const text = [
    `Новый бриф ${code}`,
    "",
    briefSummary(answers),
    typeof refs === "string" && refs.trim() ? `Референсы: ${refs.trim().slice(0, 200)}` : "",
    "",
    `Все ответы: ${SITE_URL}/admin#brief=${code}`,
    `Клиент напишет вам сам и назовёт номер ${code}.`,
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n");
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[brief] Telegram ответил", res.status, await res.text());
      return false;
    }
    db().prepare("UPDATE briefs SET telegram_ok = 1 WHERE id = ?").run(id);
    return true;
  } catch (e) {
    console.error("[brief] Telegram недоступен:", e);
    return false;
  }
}

export type BriefView = {
  id: number;
  code: string;
  createdAt: number;
  telegramOk: boolean;
  summary: string;
  answers: { question: string; answer: string }[];
  projectId: number | null;
  projectStatus: string | null;
};

function toView(row: Record<string, unknown>): BriefView {
  const answers = JSON.parse(String(row.answers)) as QuizAnswer[];
  return {
    id: Number(row.id),
    code: String(row.code),
    createdAt: Number(row.created_at),
    telegramOk: Boolean(row.telegram_ok),
    summary: briefSummary(answers),
    answers: QUIZ.map((q, i) => ({ question: q.title, answer: answerText(q, answers[i] ?? "") || "—" })),
    projectId: row.project_id == null ? null : Number(row.project_id),
    projectStatus: row.status == null ? null : String(row.status),
  };
}

const SELECT = `SELECT b.*, p.id AS project_id, p.status FROM briefs b LEFT JOIN projects p ON p.brief_id = b.id`;

export function findBrief(code: string): BriefView | null {
  const row = db().prepare(`${SELECT} WHERE b.code = ?`).get(code);
  return row ? toView(row) : null;
}

export function recentBriefs(limit = 30): BriefView[] {
  return db().prepare(`${SELECT} ORDER BY b.id DESC LIMIT ?`).all(limit).map(toView);
}
