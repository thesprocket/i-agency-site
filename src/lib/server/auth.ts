/**
 * Вход в админку и в кабинет клиента.
 *
 *  - Пароли хранятся только как хеш scrypt со случайной солью (формат scrypt$N$r$p$соль$хеш).
 *  - Сессия — случайный токен в cookie (httpOnly, SameSite=Lax, Secure в продакшене); в базе лежит только его SHA-256.
 *  - Защита от перебора (за 15 минут): 5 неудачных попыток на пару «логин + адрес», 20 на адрес и общий потолок
 *    50 на логин. Так один атакующий не может «запереть» вход админу для всех остальных.
 *    Адреса в журнале попыток хранятся только хешем с секретом сервера.
 *  - Изменяющие запросы принимаются только с нашего же сайта (проверка Origin).
 *  - Админы входят в два шага: пароль, затем код из приложения (TOTP) или резервный код. Без подключённой 2FA
 *    пароль открывает только экран подключения (сессия stage = 'setup'). Сброс 2FA — `npm run admin -- 2fa-reset <логин>`.
 */
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db, now } from "./db";
import { BodyError, clientIp, ipHash, readJsonObject } from "./guard";
import { normalizeRecovery, recoveryHash, verifyCode } from "./totp.mjs";

export { clientIp };

export type Kind = "admin" | "client";

/*
 * Префикс __Host- (8 декабря 2026, docs/security-plan-2026-12-08.md, п. 2.2): браузер примет такую cookie только с Secure,
 * Path=/ и без Domain — подложить её с поддомена или по HTTP нельзя. Работает только по HTTPS, поэтому в режиме разработки
 * (http://localhost) имена прежние. Ставить и стирать — только через setSessionCookie: у стирания тоже должен быть Secure.
 */
const SECURE = process.env.NODE_ENV === "production";
const PREFIX = SECURE ? "__Host-" : "";
const COOKIE: Record<Kind, string> = { admin: `${PREFIX}ia_admin`, client: `${PREFIX}ia_client` };
const TTL: Record<Kind, number> = { admin: 7 * 24 * 3600_000, client: 30 * 24 * 3600_000 };

async function setSessionCookie(kind: Kind, token: string, maxAgeSec: number) {
  (await cookies()).set(COOKIE[kind], token, { httpOnly: true, sameSite: "lax", secure: SECURE, path: "/", maxAge: maxAgeSec });
}

// ───────── пароли ─────────
/*
 * scrypt N=2^17, r=8, p=1 — минимум OWASP Password Storage Cheat Sheet (8 декабря 2026; до этого N=2^14).
 * Одна проверка: 128 МБ памяти, ~0,5 с на сервере. Старые хеши (N=2^14) работают и тихо перехешируются при входе.
 * Одновременно считается не больше SCRYPT_SLOTS хешей: поток входов с разных адресов не съест память сервера (2 ГБ),
 * остальные ждут в очереди. Тот же формат и параметры — в scripts/admin.mjs.
 */
const N = 2 ** 17, R = 8, P = 1, KEYLEN = 64;
const MAXMEM = 256 * 1024 * 1024;
const SCRYPT_SLOTS = 2;

let busy = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (busy >= SCRYPT_SLOTS) await new Promise<void>((go) => waiting.push(go));
  busy++;
  try {
    return await fn();
  } finally {
    busy--;
    waiting.shift()?.();
  }
}

function scrypt(password: string, salt: Buffer, n = N, r = R, p = P): Promise<Buffer> {
  return slot(
    () =>
      new Promise<Buffer>((resolve, reject) =>
        scryptCb(password.normalize("NFKC"), salt, KEYLEN, { N: n, r, p, maxmem: MAXMEM }, (err, key) =>
          err ? reject(err) : resolve(key),
        ),
      ),
  );
}

/** Хеш сделан со старыми (слабее нынешних) параметрами — перехешировать при входе. */
function weakHash(stored: string): boolean {
  const [, n, r, p] = stored.split("$");
  return Number(n) < N || Number(r) !== R || Number(p) !== P;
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
  // Параметры берутся из базы: не больше нынешних, чтобы испорченная запись не заняла всю память.
  if (!(Number(n) <= N && Number(r) <= R && Number(p) <= P && Number(n) >= 2)) return false;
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
  const stored = user ? String(user.pass_hash) : "";
  const valid = user
    ? await verifyPassword(password, stored)
    : (await verifyPassword(password, await getDummy()), false);
  // Старый хеш проверяется в 8 раз быстрее: при ошибке добираем время пустышкой, чтобы скорость ответа
  // не выдавала, что такой логин есть (пока все не войдут хотя бы раз и хеши не обновятся).
  if (user && !valid && weakHash(stored)) await verifyPassword(password, await getDummy());

  if (!valid || !password) {
    const ins = d.prepare("INSERT INTO login_attempts (key, at) VALUES (?, ?)");
    for (const k of keys) ins.run(k.key, now());
    const after = lockedFor(keys);
    if (after > 0) return { ok: false, error: "locked", retryAfter: after };
    return { ok: false, error: "bad_credentials" };
  }
  d.prepare("DELETE FROM login_attempts WHERE key = ?").run(keys[0].key);
  // Пароль верный, а хеш старый — тихо перехешируем с нынешними параметрами (таблица — admins или clients).
  if (weakHash(stored)) d.prepare(`UPDATE ${table} SET pass_hash = ? WHERE id = ?`).run(await hashPassword(password), Number(user!.id));
  return { ok: true, userId: Number(user!.id) };
}

// ───────── сессии ─────────
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Удалить истёкшие сессии и талоны входа (при входе и не чаще раза в 10 минут при проверке сессии). */
let lastSessionSweep = 0;
function sweepSessions(force = false) {
  const t = now();
  if (!force && t - lastSessionSweep < 10 * 60_000) return;
  lastSessionSweep = t;
  db().prepare("DELETE FROM sessions WHERE expires_at < ?").run(t);
  db().prepare("DELETE FROM login_tickets WHERE expires_at < ?").run(t);
}

/**
 * stage: 'full' — обычная сессия; 'setup' — админ ввёл верный пароль, но 2FA ещё не подключена:
 * такая сессия открывает только подключение 2FA (/api/admin/2fa), живёт 30 минут.
 */
export async function startSession(kind: Kind, userId: number, stage: "full" | "setup" = "full") {
  sweepSessions(true);
  const token = randomBytes(32).toString("base64url");
  const t = now();
  const ttl = stage === "setup" ? SETUP_TTL : TTL[kind];
  db().prepare("INSERT INTO sessions (token_hash, kind, user_id, created_at, expires_at, stage) VALUES (?, ?, ?, ?, ?, ?)").run(
    sha(token), kind, userId, t, t + ttl, stage,
  );
  await setSessionCookie(kind, token, ttl / 1000);
}
const SETUP_TTL = 30 * 60_000;

export async function endSession(kind: Kind) {
  const jar = await cookies();
  const token = jar.get(COOKIE[kind])?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
  // Не jar.delete(): он стирает без Secure, а cookie __Host- браузер без Secure не заменит.
  if (token) await setSessionCookie(kind, "", 0);
}

/** Сессия текущего запроса: id пользователя и стадия, или null. Проверяется на сервере при каждом запросе. */
async function sessionRow(kind: Kind): Promise<{ userId: number; stage: string; tokenHash: string } | null> {
  const token = (await cookies()).get(COOKIE[kind])?.value;
  if (!token) return null;
  sweepSessions();
  const tokenHash = sha(token);
  const row = db().prepare("SELECT user_id, expires_at, stage FROM sessions WHERE token_hash = ? AND kind = ?").get(tokenHash, kind);
  if (!row) return null;
  if (Number(row.expires_at) < now()) {
    db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  return { userId: Number(row.user_id), stage: String(row.stage), tokenHash };
}

/** id пользователя полноценной сессии или null. Сессия «подключение 2FA» сюда не проходит. */
export async function sessionUser(kind: Kind): Promise<number | null> {
  const s = await sessionRow(kind);
  return s && s.stage === "full" ? s.userId : null;
}

/** Админ с любой стадией сессии — только для подключения 2FA и /api/admin/me. */
export async function adminSession(): Promise<{ id: number; login: string; stage: string; tokenHash: string } | null> {
  const s = await sessionRow("admin");
  if (!s) return null;
  const row = db().prepare("SELECT id, login FROM admins WHERE id = ?").get(s.userId);
  return row ? { id: Number(row.id), login: String(row.login), stage: s.stage, tokenHash: s.tokenHash } : null;
}

/** 2FA подключена: сессия становится полноценной с обычным сроком. */
export async function promoteAdminSession(tokenHash: string) {
  const t = now();
  db().prepare("UPDATE sessions SET stage = 'full', expires_at = ? WHERE token_hash = ?").run(t + TTL.admin, tokenHash);
  const token = (await cookies()).get(COOKIE.admin)?.value;
  if (token) await setSessionCookie("admin", token, TTL.admin / 1000);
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
  if (kind === "admin" && typeof body.ticket === "string") return adminCodeStep(request, body);
  const res = await checkLogin(kind, request, body.login, body.password);
  if (!res.ok) {
    if (res.error === "locked")
      return json({ ok: false, error: "locked", retryAfter: res.retryAfter }, 429, { "Retry-After": String(res.retryAfter) });
    return json({ ok: false, error: "bad_credentials" }, 401);
  }
  if (kind === "admin") {
    // Двухфакторный вход обязателен для админов (8 декабря 2026). Пароль верный:
    // 2FA подключена — выдаём талон на 5 минут и ждём код; не подключена — сессия только для подключения.
    const row = db().prepare("SELECT login, totp_secret FROM admins WHERE id = ?").get(res.userId);
    const login = String(row?.login ?? "");
    if (row?.totp_secret) {
      const ticket = randomBytes(32).toString("base64url");
      db().prepare("INSERT INTO login_tickets (token_hash, admin_id, expires_at) VALUES (?, ?, ?)").run(sha(ticket), res.userId, now() + TICKET_TTL);
      return json({ ok: true, step: "code", ticket });
    }
    await startSession("admin", res.userId, "setup");
    logAdmin(login, "loginSetup");
    return json({ ok: true, setup: true });
  }
  await startSession(kind, res.userId);
  return json({ ok: true });
}

// ───────── второй шаг входа админа: код из приложения или резервный код ─────────
const TICKET_TTL = 5 * 60_000;
const TICKET_TRIES = 5;

async function adminCodeStep(request: Request, body: Record<string, unknown>): Promise<Response> {
  const ticket = String(body.ticket).slice(0, 100);
  const code = typeof body.code === "string" ? body.code.slice(0, 40) : "";
  const ipKey = [{ key: `code:${ipHash(clientIp(request))}`, limit: IP_LIMIT }];
  const wait = lockedFor(ipKey);
  if (wait > 0) return json({ ok: false, error: "locked", retryAfter: wait }, 429, { "Retry-After": String(wait) });

  const d = db();
  const tk = d.prepare("SELECT admin_id, expires_at, tries FROM login_tickets WHERE token_hash = ?").get(sha(ticket));
  if (!tk || Number(tk.expires_at) < now()) return json({ ok: false, error: "ticket_expired" }, 410);
  const admin = d.prepare("SELECT id, login, totp_secret, totp_step FROM admins WHERE id = ?").get(tk.admin_id);
  if (!admin?.totp_secret) return json({ ok: false, error: "ticket_expired" }, 410);

  let how = "";
  const step = verifyCode(String(admin.totp_secret), code, Number(admin.totp_step));
  if (step) {
    d.prepare("UPDATE admins SET totp_step = ? WHERE id = ?").run(step, admin.id);
    how = "login";
  } else if (normalizeRecovery(code).length === 10) {
    const r = d.prepare("SELECT rowid FROM admin_recovery WHERE admin_id = ? AND code_hash = ? AND used_at IS NULL").get(admin.id, recoveryHash(code));
    if (r) {
      d.prepare("UPDATE admin_recovery SET used_at = ? WHERE rowid = ?").run(now(), r.rowid);
      how = "loginRecovery";
    }
  }

  if (!how) {
    d.prepare("INSERT INTO login_attempts (key, at) VALUES (?, ?)").run(ipKey[0].key, now());
    const tries = Number(tk.tries) + 1;
    if (tries >= TICKET_TRIES) {
      d.prepare("DELETE FROM login_tickets WHERE token_hash = ?").run(sha(ticket));
      return json({ ok: false, error: "ticket_expired" }, 410);
    }
    d.prepare("UPDATE login_tickets SET tries = ? WHERE token_hash = ?").run(tries, sha(ticket));
    return json({ ok: false, error: "bad_code", triesLeft: TICKET_TRIES - tries }, 401);
  }

  d.prepare("DELETE FROM login_tickets WHERE token_hash = ?").run(sha(ticket));
  await startSession("admin", Number(admin.id));
  logAdmin(String(admin.login), how);
  return json({ ok: true });
}
