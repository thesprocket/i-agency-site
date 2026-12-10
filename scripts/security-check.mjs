#!/usr/bin/env node
/**
 * Автотест защиты (docs/security-plan-2026-12-08.md, п. 2.11). Запускать перед каждой выкладкой и после неё:
 *
 *   npm run security                              # локальная продакшен-сборка: npm run build && npm start (порт 3000)
 *   npm run security -- http://127.0.0.1:3101     # другой адрес
 *   npm run security -- https://i-agency-web.ru   # живой сайт: плюс проверки Caddy (HTTPS, www, сканеры, методы, размер)
 *
 * Только читает: ни одного успешного входа, брифа или события аналитики. Неверных входов — два (лимит 20 с адреса за 15 мин).
 * Код выхода 1, если хоть одна проверка не прошла.
 */
const base = (process.argv[2] || "http://127.0.0.1:3000").replace(/\/$/, "");
const live = base.startsWith("https://");
const origin = new URL(base).origin;
const EVIL = "https://evil.example";

let fails = 0;
let total = 0;
const check = (name, ok, extra = "") => {
  total++;
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${!ok && extra ? ` — ${extra}` : ""}`);
};
const req = (path, { method = "GET", body, headers = {}, redirect = "manual" } = {}) =>
  fetch(base + path, { method, body, headers, redirect });
const post = (path, body, { from = origin, type = "application/json", headers = {} } = {}) =>
  req(path, {
    method: "POST",
    body: typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body),
    headers: { "Content-Type": type, ...(from ? { Origin: from } : {}), ...headers },
  });
const noStore = (r) => /no-store/i.test(r.headers.get("cache-control") || "");

console.log(`Проверка защиты: ${base}\n`);

// ───────── 1. Заголовки страниц ─────────
for (const page of ["/", "/contact", "/admin", "/cabinet"]) {
  const r = await req(page);
  const h = (k) => r.headers.get(k) || "";
  const csp = h("content-security-policy");
  check(`${page}: отвечает 200`, r.status === 200, String(r.status));
  check(
    `${page}: CSP — frame-ancestors 'none', object-src 'none', base-uri 'self', без unsafe-eval`,
    /frame-ancestors 'none'/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'self'/.test(csp) && !/unsafe-eval/.test(csp),
    csp || "нет CSP",
  );
  check(`${page}: X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy`,
    h("x-frame-options") === "DENY" && h("x-content-type-options") === "nosniff" && !!h("referrer-policy") && /camera=\(\)/.test(h("permissions-policy")));
  check(`${page}: HSTS не меньше года`, /max-age=(\d+)/.test(h("strict-transport-security")) && Number(/max-age=(\d+)/.exec(h("strict-transport-security"))[1]) >= 31536000, h("strict-transport-security") || "нет");
  check(`${page}: сервер не представляется (X-Powered-By${live ? ", Server, Via" : ""})`,
    !h("x-powered-by") && (!live || (!h("server") && !h("via"))), [h("x-powered-by"), h("server"), h("via")].filter(Boolean).join(" | "));
}

// ───────── 2. Без входа API закрыты ─────────
const GETS = ["/api/admin/me", "/api/admin/briefs", "/api/admin/log", "/api/admin/analytics", "/api/admin/hosting",
  "/api/admin/project?id=1", "/api/admin/2fa", "/api/cabinet/me", "/api/cabinet/analytics",
  "/api/admin/reviews", "/api/cabinet/reviews"];
for (const p of GETS) {
  const r = await req(p);
  check(`GET ${p} без входа → 401, no-store`, r.status === 401 && noStore(r), `${r.status} ${r.headers.get("cache-control")}`);
}
for (const p of ["/api/admin/hosting", "/api/admin/project", "/api/admin/2fa", "/api/admin/reviews", "/api/cabinet/reviews", "/api/cabinet/reviews/photo"]) {
  const r = await post(p, { action: "start" });
  check(`POST ${p} без входа → 401`, r.status === 401, String(r.status));
}

// ───────── 3. Подделка запросов с чужого сайта (CSRF) ─────────
const POSTS = ["/api/admin/login", "/api/cabinet/login", "/api/admin/logout", "/api/cabinet/logout", "/api/admin/2fa",
  "/api/admin/hosting", "/api/admin/project", "/api/lead", "/api/admin/reviews", "/api/cabinet/reviews", "/api/cabinet/reviews/photo"];
for (const p of POSTS) {
  const r = await post(p, {}, { from: EVIL });
  check(`POST ${p} с чужого Origin → 403`, r.status === 403, String(r.status));
}
{
  const r = await post("/api/admin/login", {}, { from: null, headers: { "Sec-Fetch-Site": "cross-site" } });
  check("POST вход без Origin, но Sec-Fetch-Site: cross-site → 403", r.status === 403, String(r.status));
}
if (live) {
  // Caddy не должен пропускать к сайту подложенный X-Forwarded-Host: иначе проверку Origin можно обмануть.
  const r = await post("/api/lead", {}, { from: EVIL, headers: { "X-Forwarded-Host": "evil.example" } });
  check("подложенный X-Forwarded-Host не обходит проверку Origin → 403", r.status === 403, String(r.status));
}

// ───────── 4. Тело запроса ─────────
{
  let r = await post("/api/lead", "answers=1", { type: "text/plain" });
  check("бриф text/plain → 415", r.status === 415, String(r.status));
  r = await post("/api/lead", JSON.stringify({ answers: "x".repeat(40 * 1024) }));
  check("бриф больше 32 КБ → 413", r.status === 413, String(r.status));
  r = await post("/api/lead", "{не json");
  check("бриф с битым JSON → 400", r.status === 400, String(r.status));
  r = await post("/api/lead", { answers: { hack: "<script>" } });
  check("бриф с неверными ответами → 400 (ничего не сохраняется)", r.status === 400, String(r.status));
  r = await post("/api/collect", "x".repeat(5000), { type: "text/plain", from: null });
  check("аналитика: тело больше 4 КБ → 413", r.status === 413, String(r.status));
  r = await post("/api/collect", { k: "nope", t: "pv", u: "https://evil.example/" }, { type: "text/plain", from: EVIL });
  check("аналитика: чужой ключ → 403", r.status === 403, String(r.status));
  r = await post("/api/admin/login", { login: "x", password: "y".repeat(5000) });
  check("вход: тело больше 4 КБ → 413", r.status === 413, String(r.status));
}

// ───────── 5. Отзывы: публичный список без лишних данных, фото не отдаются по чужим путям ─────────
{
  let r = await req("/api/reviews?limit=50");
  const body = await r.json().catch(() => ({}));
  check("GET /api/reviews → 200, только опубликованные поля (без логинов и статусов)",
    r.status === 200 && Array.isArray(body.items) && !/"(clientLogin|status|rejectReason|login)"/.test(JSON.stringify(body)), String(r.status));
  for (const p of ["/api/reviews/photo/..%2F..%2Fiagency.db", "/api/reviews/photo/test.webp", "/api/reviews/photo/" + "a".repeat(32) + ".webp"]) {
    r = await req(p);
    check(`фото: ${p.slice(19, 40)}… без доступа → 404`, r.status === 404, String(r.status));
  }
}

// ───────── 5. Вход ─────────
{
  const login = "sec-check-" + Math.random().toString(36).slice(2, 8);
  let r = await post("/api/admin/login", { login, password: "wrong-password-123" });
  let d = await r.json().catch(() => ({}));
  check("админ: неверный вход → 401 bad_credentials, без cookie", r.status === 401 && d.error === "bad_credentials" && !r.headers.get("set-cookie"), `${r.status} ${JSON.stringify(d)}`);
  r = await post("/api/cabinet/login", { login, password: "wrong-password-123" });
  d = await r.json().catch(() => ({}));
  check("кабинет: неверный вход → 401 bad_credentials, без cookie", r.status === 401 && d.error === "bad_credentials" && !r.headers.get("set-cookie"), `${r.status} ${JSON.stringify(d)}`);
  r = await post("/api/admin/login", { ticket: "x".repeat(43), code: "123456" });
  check("2FA: поддельный талон → 410", r.status === 410, String(r.status));
}

// ───────── 6. Сервер перед сайтом (только живой сайт) ─────────
if (live) {
  const host = new URL(base).host;
  let r = await fetch(`http://${host}/contact`, { redirect: "manual" });
  check("http:// → https:// (308/301)", [301, 308].includes(r.status) && (r.headers.get("location") || "").startsWith(`https://${host}/contact`), `${r.status} ${r.headers.get("location")}`);
  r = await fetch(`https://www.${host}/contact`, { redirect: "manual" });
  check("www → без www (301)", r.status === 301 && r.headers.get("location") === `https://${host}/contact`, `${r.status} ${r.headers.get("location")}`);
  for (const p of ["/.env", "/.git/config", "/wp-login.php", "/index.php", "/phpmyadmin/"]) {
    r = await req(p);
    check(`путь сканера ${p} → 404`, r.status === 404, String(r.status));
  }
  for (const m of ["PUT", "DELETE", "PATCH", "PROPFIND"]) { // TRACE fetch отправить не даёт
    r = await req("/", { method: m });
    check(`метод ${m} → 405`, r.status === 405, String(r.status));
  }
  r = await post("/api/lead", "a".repeat(2 * 1024 * 1024));
  check("тело 2 МБ → 413 (Caddy)", r.status === 413, String(r.status));
  r = await post("/api/cabinet/reviews/photo", Buffer.alloc(12 * 1024 * 1024), { type: "image/jpeg" });
  check("фото 12 МБ → 413 (Caddy)", r.status === 413, String(r.status));
  r = await post("/api/cabinet/reviews/photo", Buffer.alloc(2 * 1024 * 1024), { type: "image/jpeg" });
  check("фото 2 МБ доходит до сайта (без входа → 401)", r.status === 401, String(r.status));
  r = await req("/t.js");
  check("трекер t.js открыт для чужих сайтов (CORS *)", r.status === 200 && r.headers.get("access-control-allow-origin") === "*", String(r.status));
}

console.log(`\n${fails ? `ОШИБОК: ${fails} из ${total}` : `Все проверки пройдены: ${total}`}`);
process.exit(fails ? 1 : 0);
