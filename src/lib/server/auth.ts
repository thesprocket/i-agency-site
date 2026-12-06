/**
 * Вход в админку и в кабинет клиента.
 *
 *  - Пароли хранятся только как хеш scrypt со случайной солью (формат scrypt$N$r$p$соль$хеш).
 *  - Сессия — случайный токен в cookie (httpOnly, SameSite=Lax, Secure в продакшене); в базе лежит только его SHA-256.
 *  - Защита от перебора (за 15 минут): 5 неудачных попыток на пару «логин + адрес», 20 на адрес и общий потолок
 *    50 на логин. Так один атакующий не может «запереть» вход админу для всех остальных.
 *    Адреса в журнале попыток хранятся только хешем с секретом сервера.
 *  - Изменяющие запросы принимаются только с нашего же сайта (проверка Origin).
 */
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db, now } from "./db";
import { BodyError, clientIp, ipHash, readJsonObject } from "./guard";

export { clientIp };

export type Kind = "admin" | "client";

const COOKIE: Record<Kind, string> = { admin: "ia_admin", client: "ia_client" };
const TTL: Record<Kind, number> = { admin: 7 * 24 * 3600_000, client: 30 * 24 * 3600_000 };

// ───────── пароли ─────────
const N = 16384, R = 8, P = 1, KEYLEN = 64;

function scrypt(password: string, salt: Buffer, n = N, r = R, p = P): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize("NFKC"), salt, KEYLEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, hash] = parts;
  const expected = Buffer.from(hash, "base64");
  const key = await scrypt(password, Buffer.from(salt, "base64"), Number(n), Number(r), Number(p));
  return key.length === expected.length && timingSafeEqual(key, expected);
}

// Хеш-пустышка: проверяем пароль даже для несуществующего логина, чтобы время ответа не выдавало логины.
let dummyHash: Promise<string> | null = null;
const getDummy = () => (dummyHash ??= hashPassword(randomBytes(12).toString("hex")));

/** Пароль без похожих символов (без 0/O, 1/l/I): удобно продиктовать и переписать. */
export function generatePassword(len = 14): string {
  const abc = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < len; i++) out += abc[randomInt(abc.length)];
  return out;
}

// ───────── защита от перебора ─────────
const WINDOW = 15 * 60_000;
const PAIR_LIMIT = 5;
const IP_LIMIT = 20;
const LOGIN_CAP = 50;

/** Сколько секунд ждать до следующей попытки (0 — можно пробовать). */
function lockedFor(keys: { key: string; limit: number }[]): number {
  const d = db();
  const since = now() - WINDOW;
  let wait = 0;
  for (const { key, limit } of keys) {
    const rows = d.prepare("SELECT at FROM login_attempts WHERE key = ? AND at > ? ORDER BY at DESC LIMIT ?").all(key, since, limit);
    if (rows.length >= limit) {
      const oldest = Number(rows[rows.length - 1].at);
      wait = Math.max(wait, Math.ceil((oldest + WINDOW - now()) / 1000));
    }
  }
  return wait;
}

export type LoginResult =
  | { ok: true; userId: number }
  | { ok: false; error: "bad_credentials" }
  | { ok: false; error: "locked"; retryAfter: number };

/** Проверка логина и пароля с учётом лимитов. Таблица users: admins или clients. */
export async function checkLogin(kind: Kind, request: Request, rawLogin: unknown, rawPassword: unknown): Promise<LoginResult> {
  const login = typeof rawLogin === "string" ? rawLogin.trim().toLowerCase().slice(0, 64) : "";
  const password = typeof rawPassword === "string" ? rawPassword.slice(0, 200) : "";
  const ip = ipHash(clientIp(request));
  const keys = [
    { key: `pair:${kind}:${login}:${ip}`, limit: PAIR_LIMIT },
    { key: `ip:${ip}`, limit: IP_LIMIT },
    { key: `login:${kind}:${login}`, limit: LOGIN_CAP },
  ];
  const d = db();
  d.prepare("DELETE FROM login_attempts WHERE at < ?").run(now() - WINDOW);
  const wait = lockedFor(keys);
  if (wait > 0) return { ok: false, error: "locked", retryAfter: wait };

  const table = kind === "admin" ? "admins" : "clients";
  const user = login ? d.prepare(`SELECT id, pass_hash FROM ${table} WHERE login = ?`).get(login) : undefined;
  const valid = user
    ? await verifyPassword(password, String(user.pass_hash))
    : (await verifyPassword(password, await getDummy()), false);

  if (!valid || !password) {
    const ins = d.prepare("INSERT INTO login_attempts (key, at) VALUES (?, ?)");
    for (const k of keys) ins.run(k.key, now());
    const after = lockedFor(keys);
    if (after > 0) return { ok: false, error: "locked", retryAfter: after };
    return { ok: false, error: "bad_credentials" };
  }
  d.prepare("DELETE FROM login_attempts WHERE key = ?").run(keys[0].key);
  return { ok: true, userId: Number(user!.id) };
}

// ───────── сессии ─────────
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Удалить истёкшие сессии (при входе и не чаще раза в 10 минут при проверке сессии). */
let lastSessionSweep = 0;
function sweepSessions(force = false) {
  const t = now();
  if (!force && t - lastSessionSweep < 10 * 60_000) return;
  lastSessionSweep = t;
  db().prepare("DELETE FROM sessions WHERE expires_at < ?").run(t);
}

export async function startSession(kind: Kind, userId: number) {
  sweepSessions(true);
  const token = randomBytes(32).toString("base64url");
  const t = now();
  db().prepare("INSERT INTO sessions (token_hash, kind, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)").run(
    sha(token), kind, userId, t, t + TTL[kind],
  );
  (await cookies()).set(COOKIE[kind], token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL[kind] / 1000,
  });
}

export async function endSession(kind: Kind) {
  const jar = await cookies();
  const token = jar.get(COOKIE[kind])?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
  jar.delete(COOKIE[kind]);
}

/** id пользователя текущей сессии или null. Проверяется на сервере при каждом запросе. */
export async function sessionUser(kind: Kind): Promise<number | null> {
  const token = (await cookies()).get(COOKIE[kind])?.value;
  if (!token) return null;
  sweepSessions();
  const row = db().prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ? AND kind = ?").get(sha(token), kind);
  if (!row) return null;
  if (Number(row.expires_at) < now()) {
    db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
    return null;
  }
  return Number(row.user_id);
}

/** Завершить все сессии пользователя (например, после смены пароля клиента). */
export function dropSessions(kind: Kind, userId: number) {
  db().prepare("DELETE FROM sessions WHERE kind = ? AND user_id = ?").run(kind, userId);
}

export async function currentAdmin(): Promise<{ id: number; login: string } | null> {
  const id = await sessionUser("admin");
  if (id == null) return null;
  const row = db().prepare("SELECT id, login FROM admins WHERE id = ?").get(id);
  return row ? { id: Number(row.id), login: String(row.login) } : null;
}

export async function currentClient(): Promise<{ id: number; login: string; projectId: number } | null> {
  const id = await sessionUser("client");
  if (id == null) return null;
  const row = db().prepare("SELECT id, login, project_id FROM clients WHERE id = ?").get(id);
  return row ? { id: Number(row.id), login: String(row.login), projectId: Number(row.project_id) } : null;
}

// ───────── общие помощники для API ─────────
/** Запрос пришёл с нашего сайта (защита от подделки запросов с чужих страниц). */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  try {
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const json = (data: unknown, status = 200, headers?: HeadersInit) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** JSON-объект из тела (не больше max байт) или null. */
export async function readJson(request: Request, max = 64 * 1024): Promise<Record<string, unknown> | null> {
  try {
    return await readJsonObject(request, max);
  } catch {
    return null;
  }
}

/** Запись в журнал действий админов: кто, что и когда сделал. */
export function logAdmin(admin: string, action: string, projectId: number | null = null, detail = "") {
  db().prepare("INSERT INTO admin_log (admin, action, project_id, detail, at) VALUES (?, ?, ?, ?, ?)").run(
    admin, action, projectId, detail.slice(0, 300), now(),
  );
}

/** Общий обработчик входа для /api/admin/login и /api/cabinet/login. */
export async function handleLogin(kind: Kind, request: Request): Promise<Response> {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  let body: Record<string, unknown>;
  try {
    body = await readJsonObject(request, 4 * 1024);
  } catch (e) {
    const status = e instanceof BodyError ? e.status : 400;
    return json({ ok: false, error: "bad_body" }, status);
  }
  const res = await checkLogin(kind, request, body.login, body.password);
  if (!res.ok) {
    if (res.error === "locked")
      return json({ ok: false, error: "locked", retryAfter: res.retryAfter }, 429, { "Retry-After": String(res.retryAfter) });
    return json({ ok: false, error: "bad_credentials" }, 401);
  }
  await startSession(kind, res.userId);
  if (kind === "admin") {
    const row = db().prepare("SELECT login FROM admins WHERE id = ?").get(res.userId);
    if (row) logAdmin(String(row.login), "login");
  }
  return json({ ok: true });
}
