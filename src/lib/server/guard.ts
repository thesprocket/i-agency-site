/**
 * Защита API (аудит безопасности 6 декабря 2026, docs/security-audit-2026-12-06.md):
 * адрес клиента с учётом доверенного прокси, лимиты запросов в базе и чтение тела с ограничением размера.
 */
import { createHash } from "node:crypto";
import { db, now, serverSecret } from "./db";

/**
 * Адрес клиента.
 *
 * TRUST_PROXY=N — сайт стоит за N доверенными прокси (nginx, Cloudflare, Vercel), каждый дописывает адрес в конец
 * X-Forwarded-For. Тогда настоящий адрес — N-й с конца: всё, что левее, мог подставить сам клиент.
 * Без TRUST_PROXY заголовкам от клиента не верим. Next.js сам кладёт в X-Forwarded-For адрес сокета, если заголовка нет,
 * поэтому одно значение принимаем, а цепочку из нескольких (её прислал клиент) — нет: такие запросы попадают в общий
 * «неизвестный» адрес. Подделка одного значения без прокси всё ещё возможна — от неё страхуют общие лимиты
 * (на логин, на все брифы, на проект в аналитике). В продакшене сайт должен стоять за прокси с TRUST_PROXY=1.
 */
export function clientIp(request: Request): string {
  const hops = Math.max(0, Math.floor(Number(process.env.TRUST_PROXY) || 0));
  const chain = (request.headers.get("x-forwarded-for") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (hops > 0) return chain[chain.length - hops] || chain[0] || request.headers.get("x-real-ip")?.trim() || "unknown";
  return chain.length === 1 ? chain[0] : "unknown";
}

/** Адрес не храним в открытом виде: только хеш с секретом сервера. */
export const ipHash = (ip: string) => createHash("sha256").update(serverSecret() + ip).digest("hex").slice(0, 32);

let lastSweep = 0;
/** Удалить старые отметки лимитов (раз в 10 минут). */
function sweep() {
  const t = now();
  if (t - lastSweep < 10 * 60_000) return;
  lastSweep = t;
  db().prepare("DELETE FROM rate_hits WHERE at < ?").run(t - 24 * 3600_000);
}

export type Limit = { key: string; limit: number; windowMs: number };

/**
 * Лимит в базе (переживает перезапуск). Если какой-то из лимитов исчерпан — возвращает, сколько секунд ждать,
 * и ничего не записывает. Иначе засчитывает запрос во все ключи и возвращает 0.
 */
export function rateHit(limits: Limit[]): number {
  sweep();
  const d = db();
  const t = now();
  let wait = 0;
  for (const { key, limit, windowMs } of limits) {
    const rows = d.prepare("SELECT at FROM rate_hits WHERE key = ? AND at > ? ORDER BY at DESC LIMIT ?").all(key, t - windowMs, limit);
    if (rows.length >= limit) wait = Math.max(wait, Math.ceil((Number(rows[rows.length - 1].at) + windowMs - t) / 1000));
  }
  if (wait > 0) return wait;
  const ins = d.prepare("INSERT INTO rate_hits (key, at) VALUES (?, ?)");
  for (const { key } of limits) ins.run(key, t);
  return 0;
}

export class BodyError extends Error {
  constructor(public status: 400 | 413 | 415) {
    super(status === 413 ? "too_large" : status === 415 ? "bad_content_type" : "bad_body");
  }
}

/** Тело запроса текстом, не больше max байт: длинное тело не читается в память целиком. */
export async function readBody(request: Request, max: number): Promise<string> {
  return (await readBytes(request, max)).toString("utf8");
}

/** Тело запроса байтами (загрузка файла), не больше max байт. */
export async function readBytes(request: Request, max: number): Promise<Buffer> {
  const declared = Number(request.headers.get("content-length"));
  if (declared > max) throw new BodyError(413);
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw new BodyError(413);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** JSON-объект из тела с лимитом размера. requireJsonType — требовать Content-Type: application/json. */
export async function readJsonObject(request: Request, max: number, requireJsonType = false): Promise<Record<string, unknown>> {
  if (requireJsonType && !/^application\/json\b/i.test(request.headers.get("content-type") || "")) throw new BodyError(415);
  const text = await readBody(request, max);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new BodyError(400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new BodyError(400);
  return body as Record<string, unknown>;
}
