# План защиты i-agency-web.ru — 8 декабря 2026

Продолжение аудита `docs/security-audit-2026-12-06.md`: всё, что там найдено, уже исправлено. Ниже — что ещё
сделать, с привязкой к нашему стеку, и почему **Cloudflare в прокси-режиме нам сейчас не подходит**.

## 0. Исходные данные и допущения

**Стек (проверено по коду и снаружи 8 декабря 2026):**

| Слой | Что стоит |
|---|---|
| Приложение | Next.js 16.5 (`next start` на `127.0.0.1:3000`), React 19.3, route handlers в `src/app/api/*`, без Server Actions |
| База | SQLite через `node:sqlite`, файл `/srv/i-agency/data/iagency.db`, все запросы параметризованы |
| Вход | `/api/admin/login`, `/api/cabinet/login`; пароли — scrypt (N=2^14, r=8, p=1), сессия — случайный токен 32 байта в cookie `HttpOnly`, `Secure`, `SameSite=Lax`, в базе только SHA-256 |
| Защита API | `src/lib/server/guard.ts`: адрес клиента с учётом прокси, лимиты в таблице `rate_hits`, лимит размера тела, проверка `Origin` у всех POST с cookie |
| Веб-сервер | Caddy (HTTPS от Let's Encrypt, продление само), HTTP→HTTPS 308, TLS 1.1 отклоняется, TLS 1.2/1.3 работают, HTTP/3 включён |
| Заголовки | CSP, HSTS (1 год, includeSubDomains), X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP — все приходят с живого сайта |
| Сервер | Beget VPS, Санкт-Петербург, Ubuntu 24.04; SSH только по ключу; ufw: 22, 80, 443 (по `docs/deploy.md`) |
| DNS | Timeweb Cloud: A `@` и `www` → `62.217.182.48`; MX и TXT почты есть, не трогаем |
| Зависимости | `npm audit` — 0 уязвимостей (8 декабря 2026) |
| Загрузка файлов, регистрация, сброс пароля, поиск | **нет**: аккаунты создаёт руководитель (`scripts/admin.mjs`), клиентам пароль выдаёт админ |

**Не проверено снаружи:** открытые порты. Сканирование с рабочего ПК недостоверно: локальный VPN принимает соединение на любой
порт любого адреса. Проверять с самого сервера (`ss -tlnp`) или из другой сети (п. 4.2).

**Допущения** (поменяются, если ответы на вопросы в конце будут другими):
1. Клиенты и посетители — в основном из России.
2. Если Cloudflare — то тариф Free.
3. Почта на домене есть (MX в Timeweb), но писем с домена сайт не отправляет.
4. В `/srv/i-agency/.env.local` на сервере задан `TRUST_PROXY=1`. Если нет — не страшно: Caddy по умолчанию перезаписывает
   `X-Forwarded-For` адресом клиента, и `clientIp()` берёт единственное значение. Но лучше задать явно.

---

## Часть 1. Аудит по OWASP

### 1.1. OWASP Top 10:2021 применительно к нашему сайту

Актуальная утверждённая версия — 2021 (версия 2025 вышла как обновление; её новые пункты — цепочка поставок и обработка
исключительных ситуаций — разобраны в A06 и A09 ниже).

| № | Риск | Как у нас | Что проверить | Что сделать |
|---|---|---|---|---|
| A01 Нарушение контроля доступа | Чужой проект в кабинете, админ-API без входа | Кабинет берёт проект только из сессии; админ-API проверяют сессию; ID из запроса клиента не принимаются | `curl` без cookie на каждый `/api/admin/*` → 401; клиент A не видит проект B | Держать правило: каждый новый route handler начинается с `currentAdmin()` / `currentClient()`. Добавить автотест на 401 для всех админ-маршрутов (п. 2.11) |
| A02 Криптография | Слабый хеш паролей, утечка токенов | scrypt N=2^14 — **ниже минимума OWASP** (2^17); токены случайные, в базе хеш | Формат хеша в таблицах `admins` и `clients`: `scrypt$16384$…` | Поднять N до 2^17 с перехешированием при входе (п. 2.3) |
| A03 Инъекции | SQL, XSS, заголовки | SQL только с `?`; React экранирует; Telegram без `parse_mode` | `grep -n '\${' src/lib/server/*.ts` — подстановки только имён колонок из кода | Ничего; правило для ревью — п. 2.4 |
| A04 Небезопасный дизайн | Спам брифами, перебор паролей | Лимиты в БД, honeypot, проверка Origin | 6-й бриф с адреса за 10 мин → 429 | Капча, которая работает в России, — по желанию (п. 3.6) |
| A05 Неверная конфигурация | Заголовки, порты, режим разработки | Заголовки на месте; dev только на 127.0.0.1 | Порты (п. 4.2), `ss -tlnp` | `request_body` и закрытие служебных путей в Caddy (п. 2.1) |
| A06 Уязвимые компоненты / цепочка поставок | npm-пакеты, Node, Ubuntu | `npm audit` = 0, но проверка ручная | — | Dependabot в GitHub + `npm audit` перед выкладкой + автообновления Ubuntu (п. 2.9, 2.10) |
| A07 Ошибки аутентификации | Перебор, фиксация сессии | 5 попыток на «логин + адрес», 20 на адрес, 50 на логин за 15 мин; токен создаёт сервер | — | 2FA (TOTP) для админов (п. 2.3) |
| A08 Целостность ПО и данных | Подмена кода при выкладке | Выкладка из `git archive` по SSH-ключу, `npm ci` по lock-файлу | — | Выкладывать только закоммиченный `main` (уже так) |
| A09 Логирование и мониторинг | Не заметим взлом | `admin_log` (действия админов), `login_attempts`, journald | — | Уведомление в Telegram о входе админа с нового адреса и о всплеске 429 (п. 2.8) |
| A10 SSRF | Сервер ходит по адресу из запроса | Сервер обращается только к `api.telegram.org` по фиксированному адресу; адрес сайта клиента только сравнивается, не запрашивается | `grep -rn "fetch(" src/lib/server src/app/api` | Ничего; при появлении «проверки сайта клиента» — разрешённый список и запрет внутренних адресов |

### 1.2. OWASP ASVS 4.0, уровни 1–2 — ключевое

| Требование | Статус | Что сделать |
|---|---|---|
| V2.1 Пароли ≥ 12 символов, без запрета на длину и спецсимволы | Пароли генерирует сервер (14 случайных символов, ~81 бит) | Если появится смена пароля самим человеком — минимум 12, проверка по списку утёкших (локальный файл, без внешних сервисов) |
| V2.4 Хранение паролей стойким алгоритмом | scrypt, но N ниже рекомендуемого | п. 2.3 |
| V2.8 Второй фактор для привилегированных учёток (уровень 2) | Нет | TOTP для админов (п. 2.3) |
| V3.2 Новая сессия при входе, токен ≥ 64 бит энтропии | Да, 256 бит | — |
| V3.3 Выход удаляет сессию на сервере; смена пароля закрывает все сессии | Да | — |
| V3.4 Cookie `Secure`, `HttpOnly`, `SameSite`, префикс `__Host-` | Всё, кроме префикса | Переименовать cookie в `__Host-ia_admin` / `__Host-ia_client` (п. 2.2) |
| V3.7 Повторная проверка перед опасными действиями | Нет | Выдача нового пароля клиенту и «Сайт сдан» — по желанию с подтверждением кодом TOTP |
| V4.1 Проверка прав на сервере для каждого запроса | Да | — |
| V4.2 Защита от IDOR | Да (проект из сессии, принадлежность строки проверяется) | Автотест (п. 2.11) |
| V5.1 Валидация ввода по белому списку | Квиз — номера вариантов, строки обрезаются, ID — целые | — |
| V5.3 Экранирование вывода | React | Запрет `dangerouslySetInnerHTML` с пользовательскими данными (правило ревью) |
| V7.1 В логах нет паролей, токенов, тела брифа | Да | Правило п. 2.8 |
| V8.3 Чувствительные данные не кэшируются | `/api/admin/me` → `Cache-Control: no-store` | Проверить у всех `/api/admin/*` и `/api/cabinet/*` (п. 4.2) |
| V9.1 TLS везде, TLS ≥ 1.2 | Да | HSTS preload — по желанию (п. 2.1) |
| V14.4 Защитные заголовки | Да | — |

### 1.3. OWASP API Security Top 10:2023

| № | Риск | У нас |
|---|---|---|
| API1 BOLA (чужой объект по ID) | Кабинет ID не принимает; в админке все админы равноправны — делить нечего |
| API2 Ошибки аутентификации | Лимиты на вход, хеш токена в базе. Не хватает 2FA |
| API3 Лишние свойства в ответе | Клиенту не отдаются внутренние комментарии, ключ аналитики, логин |
| API4 Неограниченное потребление ресурсов | Лимит тела (4–64 КБ), лимиты частоты, срок хранения событий 395 дней |
| API5 Функции не по роли | Админ-API проверяют роль; кабинет не вызывает админ-API |
| API6 Злоупотребление бизнес-процессом | Спам брифами: 5 с адреса за 10 мин, 40 всего за час. Защита от ботов посильнее — п. 3.6 |
| API7 SSRF | Нет запросов по адресу из ввода |
| API8 Неверная конфигурация | CORS открыт только у `/t.js` и `/api/collect` (без cookie) — так и нужно |
| API9 Учёт API | Все 14 маршрутов перечислены ниже, лишних нет |
| API10 Небезопасное использование чужих API | Ответ Telegram только проверяется на успех, данные из него не используются |

Маршруты: `/api/lead`, `/api/collect`, `/api/admin/{login,logout,me,briefs,project,analytics,log,hosting}`,
`/api/cabinet/{login,logout,me,analytics}`.

### 1.4. OWASP Cheat Sheets — сверка

| Шпаргалка | Статус | Действие |
|---|---|---|
| Authentication | Общий ответ на неверный логин и пароль, время ответа одинаковое | 2FA |
| Session Management | Соответствует, кроме префикса `__Host-` и бессрочного продления | `__Host-`; абсолютный срок сессии админа 7 дней уже есть |
| Input Validation | Соответствует | — |
| CSRF | `Origin` + `SameSite=Lax` | — |
| XSS Prevention | React + CSP; в CSP `script-src 'unsafe-inline'` (нужно Next.js со статическими страницами) | Оставить; осознанный компромисс (см. `next.config.ts`) |
| SQL Injection Prevention | Соответствует | — |
| File Upload | Загрузки нет | Если появится — п. 2.6 |
| Password Storage | scrypt ниже минимума | п. 2.3 |

### 1.5. Угрозы и приоритеты

| Угроза | Вероятность | Влияние | Приоритет | Как устранить |
|---|---|---|---|---|
| Сайт не открывается в России из-за Cloudflare (если его включить) | Высокая | Критичное | **Не делать** | Не ставить прокси Cloudflare; защита от DDoS — российский сервис (п. 3.0) |
| Кража сессии или пароля админа (фишинг, заражённый ПК) | Средняя | Высокое | Высокий | TOTP для админов, уведомление о входе с нового адреса |
| Потеря базы (сбой диска, ошибка, взлом) | Низкая | Высокое | Высокий | Копия вне Beget каждую ночь + проверка восстановления (п. 2.12) |
| Уязвимость в Next.js или npm-пакете | Средняя | Высокое | Высокий | Dependabot, `npm audit` перед выкладкой, обновление Next в течение 7 дней после патча безопасности |
| Неустановленные обновления Ubuntu | Средняя | Высокое | Высокий | `unattended-upgrades` (п. 2.10) |
| Перебор SSH | Высокая (идёт постоянно) | Низкое (вход только по ключу) | Средний | fail2ban, проверка `sshd -T` (п. 2.10) |
| Спам брифами ботом с многих адресов | Низкая | Среднее | Средний | Общий лимит 40/час есть; при атаке — Yandex SmartCaptcha (п. 3.6) |
| DDoS | Низкая | Высокое | Средний | Подготовить переход за российский сервис защиты (п. 3.0), план в п. 4.4 |
| Слабый хеш при утечке базы | Низкая | Среднее | Средний | scrypt N=2^17 |
| Утечка `.env.local` (токен бота) | Низкая | Среднее | Средний | Права `600`, ротация токена при подозрении (п. 2.7) |
| Подделка почты от имени домена | Средняя | Среднее | Средний | SPF, DKIM, DMARC (п. 3.9) |
| Выдача сертификата на наш домен чужим УЦ | Очень низкая | Среднее | Низкий | CAA-запись (п. 3.9) |

---

## Часть 2. Приложение и сервер

### 2.1. Заголовки и Caddy

Заголовки ставит Next (`next.config.ts`) — они уже на живом сайте, дублировать в Caddy не нужно (иначе будут двойные значения).
В Caddy добавить ограничение тела, отсечение мусорных путей и убрать раскрытие сервера.

> **Статус 8 декабря 2026: сделано.** Итоговый файл — `tools/server/Caddyfile` (к образцу ниже добавлены таймауты против медленных клиентов и ещё несколько путей сканеров). Заголовки `X-Nextjs-*` не убираем: их читает клиентский роутер Next.

`/etc/caddy/Caddyfile` — **образец, сверить с текущим файлом на сервере перед заменой**:

```caddy
i-agency-web.ru {
	# Только TLS 1.2+ (у Caddy это и так по умолчанию; явно — чтобы не потерять при правках)
	tls {
		protocols tls1.2 tls1.3
	}

	# Тело запроса: наши API принимают максимум 64 КБ; 1 МБ — с запасом, большие запросы не дойдут до Node
	request_body {
		max_size 1MB
	}

	# Сканеры ищут WordPress, .env, .git — отвечаем сразу, не нагружая Next
	@junk path /wp-admin* /wp-login.php /xmlrpc.php /.env* /.git* /phpmyadmin* /vendor/* *.php
	respond @junk 404 {
		close
	}

	# Только нужные методы
	@badmethod not method GET HEAD POST OPTIONS
	respond @badmethod 405

	reverse_proxy 127.0.0.1:3000 {
		# Caddy по умолчанию не доверяет X-Forwarded-For от клиента и ставит настоящий адрес — нам это и нужно
		header_down -Via
	}

	header -Server
	encode zstd gzip
}

www.i-agency-web.ru {
	redir https://i-agency-web.ru{uri} permanent
}
```

Проверка и применение (на сервере, после согласия руководителя):

```bash
caddy validate --config /etc/caddy/Caddyfile   # синтаксис
systemctl reload caddy                          # без разрыва соединений
curl -sI https://i-agency-web.ru/.env           # ожидаем 404
curl -sI -X PUT https://i-agency-web.ru/        # ожидаем 405
```

**HSTS preload** (по желанию): в `next.config.ts` добавить `; preload` и подать домен на hstspreload.org.
Делать только если **все** поддомены, включая почтовые, работают по HTTPS: откатить preload — месяцы.

### 2.2. Cookie и сессии

> **Статус 8 декабря 2026: префикс `__Host-` сделан** (`setSessionCookie` в `auth.ts`; стирание cookie — тоже с Secure).

Было: `HttpOnly`, `Secure` (продакшен), `SameSite=Lax`, `Path=/`, срок 7 дней (админ) и 30 дней (клиент), в базе — SHA-256 токена.

Добавить префикс `__Host-`: браузер примет такую cookie только с `Secure`, `Path=/` и без `Domain`, поэтому её нельзя
подложить с поддомена. Правка в `src/lib/server/auth.ts` — имя cookie:

```ts
// __Host- работает только по HTTPS; на localhost в режиме разработки оставляем старое имя
const PREFIX = process.env.NODE_ENV === "production" ? "__Host-" : "";
export const COOKIE = { admin: `${PREFIX}ia_admin`, client: `${PREFIX}ia_client` } as const;
```

После выкладки все войдут заново (старая cookie не подойдёт) — предупредить команду.
`SameSite=Lax` оставляем: со `Strict` ссылка на админку из Telegram открывалась бы как «не вошли».

### 2.3. Пароли и 2FA

> **Статус 8 декабря 2026: сделано** (`auth.ts`, `scripts/admin.mjs`). Сверх наброска: не больше 2 хешей одновременно (очередь — память сервера), а при неверном пароле у старого хеша время добирается пустышкой, чтобы скорость ответа не выдавала логин. На сервере ~0,52 с на проверку.

**scrypt до рекомендации OWASP** (N=2^17, r=8, p=1). Формат хеша хранит параметры, поэтому старые хеши продолжат работать,
а при успешном входе пароль перехешируется с новыми:

```ts
// src/lib/server/auth.ts
const N = 2 ** 17; // OWASP Password Storage Cheat Sheet: минимум для scrypt
// память: 128 * N * r = 128 МБ на одну проверку — maxmem с запасом
scryptCb(pw, salt, KEYLEN, { N: n, r, p, maxmem: 256 * 1024 * 1024 }, cb);

// после успешной проверки:
if (Number(parts[1]) < N) savePasswordHash(kind, id, await hashPassword(password)); // тихое обновление (admins или clients)
```

На сервере 2 ГБ памяти: одновременно проверяется не больше нескольких входов (лимиты), этого хватает.
Argon2id лучше, но требует нативного пакета (`@node-rs/argon2`) — ради трёх админов не стоит.

> **Статус 8 декабря 2026: TOTP для админов сделан** (`src/lib/server/totp.mjs`, `/api/admin/2fa`, экраны `TwoFactor.tsx`, сброс `npm run admin -- 2fa-reset <логин>`; описание — CLAUDE.md, раздел «Безопасность»). Отличие от наброска ниже: ключ TOTP в базе пока не зашифрован — база и так закрыта правами 600 на сервере; шифрование ключом из `.env.local` — отдельный шаг, если понадобится.

**TOTP для админов** — без внешних сервисов и пакетов, на `node:crypto` (RFC 6238):

```ts
// src/lib/server/totp.ts — набросок
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
export const newSecret = () => randomBytes(20); // новая колонка admins.totp_secret (зашифровать ключом из .env.local)
export function totp(secret: Buffer, t = Date.now(), step = 30) {
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / step)));
  const h = createHmac("sha1", secret).update(c).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
export function checkTotp(secret: Buffer, code: string) {
  // окно ±1 шаг (часы телефона могут отставать); код из 6 цифр
  return [-1, 0, 1].some((k) => timingSafeEqual(Buffer.from(totp(secret, Date.now() + k * 30_000)), Buffer.from(code.padStart(6, "0"))));
}
```

Подключение кода — `npm run admin -- 2fa <логин>` выводит QR в консоль; вход: логин и пароль → поле «Код из приложения».
Резервные коды — 8 одноразовых, хранить хешами. Лимит попыток кода — тот же, что у пароля.

### 2.4. Инъекции, XSS, CSRF, SSRF, IDOR, Path Traversal — правила для нового кода

| Угроза | Правило в нашем коде |
|---|---|
| SQL | Только `db().prepare("… WHERE id = ?").get(id)`. Подставлять в текст запроса можно только имена колонок из констант кода и числа после `Number.isInteger` |
| XSS | Вывод через JSX. `dangerouslySetInnerHTML` — только статические строки (скрипт темы, JSON-LD). Ссылки из ввода — через проверку `^https?://` |
| CSRF | Каждый новый POST/PUT/DELETE с cookie: `if (!sameOrigin(request)) return 403` и `Content-Type: application/json` |
| SSRF | Сервер не делает `fetch` по адресу из ввода. Если понадобится — разрешённый список доменов и запрет `127.0.0.0/8`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `::1` после DNS-разрешения |
| IDOR | В кабинете — объекты только через `client.projectId` из сессии; в админке — проверка, что строка принадлежит проекту (`projects.ts`) |
| Path Traversal | Путей из ввода нет. Если появятся файлы — имена генерировать (`randomUUID()`), путь проверять `path.resolve(base, name).startsWith(base + path.sep)` |

### 2.5. Ограничение частоты (что уже есть)

| Что | Лимит | Где |
|---|---|---|
| Вход админа/клиента | 5 на «логин + адрес», 20 на адрес, 50 на логин за 15 мин | `auth.ts` |
| Бриф | 5 с адреса за 10 мин, 40 всего за час | `api/lead` + `rate_hits` |
| Аналитика | 600/мин с адреса, 6000/мин на проект, 120/мин на посетителя | `analytics.ts` |
| Размер тела | вход 4 КБ, collect 4 КБ, бриф 32 КБ, прочее 64 КБ | `guard.ts` |

Регистрации, сброса пароля и поиска нет — лимиты для них не нужны. Если появится «забыли пароль»: 3 запроса на логин в час,
одинаковый ответ для существующих и несуществующих логинов, одноразовый токен на 30 минут, в базе — хеш токена.

### 2.6. Загрузка файлов (на будущее)

Сейчас загрузки нет. Если понадобится (например, клиент шлёт материалы в кабинет):
- принимать только нужные типы по **сигнатуре файла**, а не по расширению и `Content-Type`;
- лимит размера в Caddy (`request_body`) и в обработчике;
- хранить в `/srv/i-agency/uploads` — **вне** `public/`, отдавать через route handler с проверкой прав и `Content-Disposition: attachment`;
- имя файла — `randomUUID()`, исходное имя только в базе;
- SVG и HTML не принимать (в них может быть скрипт).

### 2.7. Секреты

| Секрет | Где | Правило |
|---|---|---|
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | `/srv/i-agency/.env.local` | Вписывает руководитель. Права файла: `chown iagency:iagency` и `chmod 600` |
| Секрет сервера (хеши адресов) | создаётся сервером | Не переносить в git |
| SSH-ключ | ПК руководителя `~/.ssh/id_ed25519` | Поставить парольную фразу на ключ (`ssh-keygen -p -f ~/.ssh/id_ed25519`) |

Проверка прав (на сервере, только читает):
```bash
stat -c '%a %U %n' /srv/i-agency/.env.local /srv/i-agency/data/iagency.db   # ожидаем 600 iagency
```

**Ротация токена бота** — при подозрении на утечку и раз в год: @BotFather → `/revoke` → новый токен в `.env.local` →
`systemctl restart i-agency`. Делает руководитель.

### 2.8. Логи и мониторинг

**Логировать:** вход и выход админов и клиентов (уже `admin_log`), неудачные входы (уже `login_attempts`, адрес — хешем),
ответы 429/403 по API (счётчик), ошибки 5xx (journald), выкладки (git-коммит в журнале).

**Не логировать:** пароли, токены сессий, токен бота, текст брифа, полные IP-адреса (в политике сказано, что IP мы не храним;
у Caddy журнал запросов сейчас выключен — так и оставить или включить без адресов).

Добавить: **уведомление в Telegram** руководителю — вход админа с нового адреса (по хешу), 10+ неудачных входов за 15 минут,
бриф заблокирован общим лимитом 40/час. Это одна функция рядом с отправкой брифа (`briefs.ts`).

### 2.9. Зависимости

```bash
npm audit --omit=dev   # перед каждой выкладкой; любая high/critical — не выкладывать
npm outdated           # раз в неделю
```

> **Статус 8 декабря 2026: `.github/dependabot.yml` добавлен** (понедельник 09:00 МСК). Предупреждения об уязвимостях включает руководитель в настройках репозитория.

Dependabot — файл `.github/dependabot.yml` в репозитории (GitHub сам создаёт PR с обновлениями и предупреждения об уязвимостях):

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
    groups:
      minor-and-patch:          # мелкие обновления одним PR
        update-types: [minor, patch]
```

Плюс в настройках репозитория: Settings → Security → Dependabot alerts и security updates — включить.

### 2.10. Сервер (Ubuntu 24.04)

Уже есть: вход только по ключу, ufw 22/80/443, сайт под отдельным пользователем `iagency`, Node слушает только `127.0.0.1`.

Проверить (только читает):
```bash
sshd -T | grep -E 'passwordauthentication|permitrootlogin|kbdinteractive|x11forwarding|maxauthtries'
ufw status verbose
ss -tlnp                      # слушать снаружи должны только caddy (80, 443) и sshd (22)
systemctl list-units --type=service --state=running
```

Добавить:
```bash
# 1. Автоматические обновления безопасности
apt install -y unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades

# 2. fail2ban для SSH (перебор идёт постоянно; с ключом он безопасен, но засоряет журнал)
apt install -y fail2ban
cat > /etc/fail2ban/jail.d/sshd.local <<'EOF'
[sshd]
enabled  = true
backend  = systemd
maxretry = 5
findtime = 10m
bantime  = 1h
EOF
systemctl enable --now fail2ban

# 3. SSH: явно запретить всё, кроме ключа
cat > /etc/ssh/sshd_config.d/10-hardening.conf <<'EOF'
PermitRootLogin prohibit-password
PasswordAuthentication no
KbdInteractiveAuthentication no
X11Forwarding no
MaxAuthTries 3
EOF
sshd -t && systemctl reload ssh   # sshd -t проверяет синтаксис, без ошибки не перезапускаем
```

Перед изменением SSH держать открытой вторую сессию: если что-то пойдёт не так, есть консоль Beget.

### 2.11. Автотест защиты

> **Статус 8 декабря 2026: сделано** — `scripts/security-check.mjs`, `npm run security [-- <адрес>]` (отдельно от `npm test`: нужен запущенный сайт). Сверх плана: Sec-Fetch-Site без Origin, неверный вход без cookie, поддельный талон 2FA, лимиты тела у входа и аналитики; на живом сайте — HTTPS, www, пути сканеров, методы, 2 МБ, подложенный X-Forwarded-Host.

Было в плане: добавить `tests/security.test.mts` (запускать на локальной продакшен-сборке, как в аудите 6 декабря): все `/api/admin/*` и
`/api/cabinet/*` без cookie → 401; POST с чужим `Origin` → 403; тело больше лимита → 413; `text/plain` в бриф → 415;
у всех ответов API `Cache-Control: no-store`; на главной есть CSP и HSTS. Запуск — `npm test` перед выкладкой.

### 2.12. Резервные копии по правилу 3-2-1

Сейчас: копия базы каждую ночь на том же сервере (`data/backups`, 30 штук) + бэкапы сервера в Beget. Это **две копии у одного
провайдера** — если пропадёт аккаунт Beget, пропадёт всё.

> **Статус 8 декабря 2026: сделано** — `scripts/pull-backup.ps1` (с проверкой целостности и предупреждением, если копия на сервере устарела), задание «I-agency - копия базы сайта», папка `D:\backups\i-agency`. Подробно — `docs/deploy.md`.

Третья копия — на компьютере руководителя, каждую ночь (Планировщик заданий Windows, ежедневно в 04:00):
```powershell
# скрипт scripts/pull-backup.ps1 (сделать по согласию): забирает свежую копию базы с сервера
$dst = "D:\backups\i-agency"
New-Item -ItemType Directory -Force $dst | Out-Null
$name = ssh -o BatchMode=yes root@62.217.182.48 "ls -t /srv/i-agency/data/backups/*.db | head -1"
scp -o BatchMode=yes "root@62.217.182.48:$name" $dst
Get-ChildItem $dst -Filter *.db | Sort-Object LastWriteTime -Descending | Select-Object -Skip 30 | Remove-Item
```

**Проверка восстановления раз в месяц:** открыть последнюю копию локально и проверить целостность:
```bash
node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.argv[1],{readOnly:true});console.log(d.prepare('PRAGMA integrity_check').get(), d.prepare('SELECT COUNT(*) n FROM briefs').get())" D:/backups/i-agency/<файл>.db
```

---

## Часть 3. Cloudflare

### 3.0. Главное: прокси Cloudflare для нашего сайта сейчас вреден

С 9 июня 2025 года крупные российские провайдеры (Ростелеком, МТС, МегаФон, Билайн, МГТС) замедляют соединения с сетью Cloudflare:
с адресов Cloudflare загружаются только первые ~16 КБ каждого файла, дальше соединение обрывается. Cloudflare подтвердил это в своём
блоге и пишет, что восстановить доступ для пользователей из России не может. Наша главная страница — 742 КБ, 3D-модель, шрифты и
ролик — с включённым «оранжевым облаком» сайт у российских посетителей просто не загрузится. Turnstile (капча Cloudflare) грузится
с тех же адресов — квиз тоже сломается.

Три варианта:

| Вариант | Что даёт | Минусы |
|---|---|---|
| **A. Без Cloudflare, защита на своём сервере (рекомендую сейчас)** | Всё из части 2 + готовность быстро включить российскую защиту от DDoS | Нет «щита» перед сервером, пока нет атаки |
| B. Российский сервис защиты (DDoS-Guard, Qrator, StormWall, Servicepipe, Yandex Cloud Smart Web Security) | WAF, защита от DDoS и ботов, работает в России; меняется только A-запись | Платно (тарифы уточнять у сервиса); ещё одна сторона видит трафик |
| C. Cloudflare только как DNS (серое облако) | DNSSEC, удобный DNS | Защиты не даёт; DNS у Timeweb и так работает |

Для варианта B шаги те же, что ниже для Cloudflare: прокси перед сервером → Full (strict) → закрыть сервер для всех, кроме
адресов сервиса → WAF и лимиты. Ниже — пошаговый план для Cloudflare, если аудитория сайта окажется не в России или если
ограничения снимут. Тариф — **Free** (в таблицах указано, что доступно).

### 3.1. Подключение домена

1. dash.cloudflare.com → Add a site → `i-agency-web.ru` → Free.
2. Cloudflare сам импортирует DNS. Сверить с Timeweb **до** смены NS:

| Запись | Значение | Облако |
|---|---|---|
| A `@` | 62.217.182.48 | оранжевое (прокси) |
| A `www` | 62.217.182.48 | оранжевое |
| MX, TXT (SPF/DKIM/DMARC), записи почты | как в Timeweb | — (не проксируются) |
| A `mail`, `smtp`, `imap` и другие почтовые, если есть | как в Timeweb | **серое**: прокси раскрыл бы, что это за адрес, и сломал бы почту |

3. В Timeweb (раздел домена) заменить NS на два сервера, которые выдаст Cloudflare. Обновление — до 24 часов.
4. Проверка: `nslookup -type=NS i-agency-web.ru` → серверы `*.ns.cloudflare.com`.

### 3.2. SSL/TLS (всё доступно на Free)

1. SSL/TLS → Overview → **Full (strict)**. Caddy уже отдаёт действительный сертификат Let's Encrypt — Origin Certificate не обязателен.
   Если сервер закрыт только для Cloudflare (п. 3.3), выпуск Let's Encrypt по HTTP-01 продолжит работать через прокси.
2. Edge Certificates → Always Use HTTPS — On; Minimum TLS Version — **1.2**; TLS 1.3 — On; Automatic HTTPS Rewrites — On.
3. HSTS в Cloudflare **не включать**: заголовок уже ставит Next (двойной заголовок не нужен).

### 3.3. Скрыть и закрыть сервер

1. Сервер принимает 80/443 только с адресов Cloudflare (ufw):
```bash
# на сервере; списки адресов Cloudflare публикует сам: https://www.cloudflare.com/ips-v4 и /ips-v6
ufw delete allow 80/tcp; ufw delete allow 443/tcp
for ip in $(curl -s https://www.cloudflare.com/ips-v4) $(curl -s https://www.cloudflare.com/ips-v6); do
  ufw allow proto tcp from "$ip" to any port 80,443 comment cloudflare
done
ufw reload
```
   Списки меняются редко; обновлять раз в квартал тем же скриптом.
2. **Authenticated Origin Pulls** (Free): SSL/TLS → Origin Server → On; в Caddy — проверка клиентского сертификата Cloudflare:
```caddy
i-agency-web.ru {
	tls {
		client_auth {
			mode require_and_verify
			trusted_ca_cert_file /etc/caddy/cloudflare-origin-pull-ca.pem   # сертификат из документации Cloudflare
		}
	}
	# остальное как в п. 2.1
}
```
3. В `.env.local` — `TRUST_PROXY=2` (Cloudflare + Caddy) или настоящий адрес из `CF-Connecting-IP`, который Caddy пропускает
   только от адресов Cloudflare (`trusted_proxies` в Caddy).
4. Адрес сервера уже был в открытом DNS — он есть в архивах DNS-истории. Чтобы спрятать его по-настоящему, после переезда за прокси
   **сменить IP сервера** в Beget. Письма с сервера не отправлять напрямую (в заголовках писем виден адрес).

### 3.4. WAF

| Что | Free | Pro и выше |
|---|---|---|
| Cloudflare Free Managed Ruleset | да, включён | полный Managed Ruleset |
| OWASP Core Ruleset | нет | да (Paranoia Level 1, порог Medium, действие Block после недели в Log) |
| Custom rules | 5 | 20+ |

Пять пользовательских правил (Security → WAF → Custom rules), выражения для редактора выражений:

```
# 1. Мусорные пути сканеров → Block
(http.request.uri.path contains "/wp-" or http.request.uri.path contains "xmlrpc" or http.request.uri.path contains "/.env" or http.request.uri.path contains "/.git" or ends_with(http.request.uri.path, ".php"))

# 2. Лишние методы → Block
(not http.request.method in {"GET" "HEAD" "POST" "OPTIONS"})

# 3. Вход в админку и кабинет: явные боты и пустой User-Agent → Managed Challenge
(http.request.uri.path in {"/api/admin/login" "/api/cabinet/login"} and (http.user_agent eq "" or cf.client.bot or http.user_agent contains "curl" or http.user_agent contains "python"))

# 4. Админку открывать только из нужных стран → Managed Challenge (не Block: вдруг руководитель в поездке)
(starts_with(http.request.uri.path, "/admin") or starts_with(http.request.uri.path, "/api/admin")) and not ip.src.country in {"RU" "BY" "KZ"}

# 5. POST в API без заголовка Origin (бриф и вход всегда шлются браузером с Origin) → Block
(http.request.method eq "POST" and starts_with(http.request.uri.path, "/api/") and http.request.uri.path ne "/api/collect" and not any(http.request.headers.names[*] eq "origin"))
```

Новые правила первую неделю держать в режиме Log и смотреть Security → Events, потом переключать на Block/Challenge.

### 3.5. Rate Limiting

На Free — **одно** правило с периодом 10 секунд. Ставим его на вход:

```
Выражение: (http.request.uri.path in {"/api/admin/login" "/api/cabinet/login"} and http.request.method eq "POST")
Счёт: по IP; порог: 5 запросов за 10 с; действие: Block на 10 с
```

На Pro и выше (периоды до 1 часа) добавить:

| Путь | Порог | Действие |
|---|---|---|
| `/api/lead` POST | 5 за 10 мин | Block 1 ч |
| `/api/collect` POST | 600 за 1 мин | Block 1 мин |
| `/api/*` всё остальное | 300 за 1 мин | Managed Challenge |

Приложение всё равно держит свои лимиты (п. 2.5) — Cloudflare снимает нагрузку раньше, чем она дойдёт до Node.

### 3.6. Боты и капча

- **Bot Fight Mode** (Free): включить. Он не настраивается и может мешать `/api/collect` с сайтов клиентов — после включения
  проверить, что аналитика продолжает приходить.
- Super Bot Fight Mode — только Pro и выше.
- **Turnstile** на квизе: виджет на клиенте + проверка токена на сервере в `/api/lead`. Для российской аудитории не подходит
  (грузится с адресов Cloudflare). Замена — **Yandex SmartCaptcha** (бесплатный уровень есть, проверка на сервере в `api/lead`):

```ts
// src/app/api/lead/route.ts — проверка токена капчи (ключ сервера — в .env.local, вписывает руководитель)
const ok = await fetch("https://smartcaptcha.yandexcloud.net/validate", {
  method: "POST",
  body: new URLSearchParams({ secret: process.env.SMARTCAPTCHA_SERVER_KEY!, token, ip }),
}).then((r) => r.json()).then((j) => j.status === "ok").catch(() => false);
if (!ok) return Response.json({ error: "captcha" }, { status: 400 });
```
  В CSP добавить `https://smartcaptcha.yandexcloud.net` в `script-src`, `frame-src`, `connect-src`. Включать только если пойдёт спам:
  сейчас хватает honeypot и лимитов.

### 3.7. DDoS

- HTTP DDoS Attack Protection включён на всех тарифах сам. Оставить чувствительность по умолчанию (High), действие — по умолчанию.
- **Under Attack Mode** (Free): включать только во время атаки (Overview → Quick Actions). Каждый посетитель видит проверку 5 секунд,
  `/api/collect` с сайтов клиентов перестанет работать — выключить сразу после атаки.

### 3.8. Кэширование (Cache Rules, Free — 10 правил)

| Что | Правило |
|---|---|
| `/_next/static/*`, `/brand/*`, `/work/*.webp` | Eligible for cache, Edge TTL 1 год (имена файлов с хешем) |
| `/media/*.mp4` | Eligible for cache, Edge TTL 1 месяц. На Free размер файла в кэше ограничен 512 МБ — ролик 4K влезает, но проверить |
| `/api/*`, `/admin*`, `/cabinet*` | **Bypass cache** |
| HTML-страницы | По заголовку `Cache-Control` от сервера (Next отдаёт `s-maxage` у статических страниц). После выкладки — Purge Everything |

Page Rules устарели — использовать Cache Rules.

### 3.9. Дополнительно

| Что | Тариф | Как |
|---|---|---|
| Cloudflare Access (Zero Trust) на `/admin*` | Free до 50 человек | Applications → Self-hosted → путь `/admin*` и `/api/admin/*` → вход по одноразовому коду на почту трёх админов. Второй рубеж поверх пароля |
| DNSSEC | Free | DNS → Settings → Enable DNSSEC → DS-запись внести в Timeweb (регистратор) |
| CAA | любой DNS | `i-agency-web.ru CAA 0 issue "letsencrypt.org"` (+ `pki.goog`, если Cloudflare выпускает свои сертификаты) |
| SPF / DKIM / DMARC | любой DNS | SPF — из настроек почты Timeweb, `~all` → `-all`; DKIM — ключ из панели почты; DMARC: `_dmarc TXT "v=DMARC1; p=quarantine; rua=mailto:<почта для отчётов>"`, через месяц `p=reject` |
| Transform Rules (заголовки) | Free | Не нужно: заголовки ставит Next |
| Security Events | Free (журнал за 24 часа) | Смотреть после каждой атаки и раз в неделю при новых правилах |

**Без Cloudflare** CAA, SPF/DKIM/DMARC делаются в DNS Timeweb точно так же; DNSSEC — если Timeweb поддерживает его для `.ru`
(проверить в панели домена).

---

## Часть 4. План внедрения и проверка

### 4.1. Порядок действий

**Сегодня** (по 5–15 минут, ничего не ломают):
1. Сверить порты и SSH на сервере (п. 2.10, только чтение).
2. Права `600` на `.env.local` и базу (п. 2.7).
3. `unattended-upgrades` и fail2ban (п. 2.10).
4. Dependabot в репозитории (п. 2.9).
5. CAA-запись в Timeweb (п. 3.9).

**На этой неделе:**
6. Ночная копия базы на ПК руководителя + первая проверка восстановления (п. 2.12).
7. Caddy: лимит тела, мусорные пути, методы, без `Via`/`Server` (п. 2.1).
8. scrypt N=2^17 с тихим перехешированием (п. 2.3).
9. Cookie `__Host-` (п. 2.2).
10. Автотест защиты (п. 2.11).

**В течение месяца:**
11. TOTP для админов (п. 2.3).
12. Уведомления в Telegram о подозрительных входах (п. 2.8).
13. SPF/DKIM/DMARC (п. 3.9).
14. Выбрать российский сервис защиты от DDoS и держать готовую инструкцию переезда (п. 3.0, вариант B).

### 4.2. Как проверить

Только против своего домена и своего сервера.

| Инструмент | Что проверяет | Команда / адрес |
|---|---|---|
| Mozilla Observatory | Заголовки, cookie | developer.mozilla.org/observatory → i-agency-web.ru (цель: A+) |
| securityheaders.com | Заголовки | securityheaders.com/?q=i-agency-web.ru (цель: A; минус за `unsafe-inline` ожидаем) |
| SSL Labs | TLS, сертификат | ssllabs.com/ssltest → i-agency-web.ru (цель: A+) |
| testssl.sh | TLS локально | `docker run --rm drwetter/testssl.sh https://i-agency-web.ru` |
| OWASP ZAP baseline | Пассивный обход сайта | `docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://i-agency-web.ru` |
| nuclei | Известные ошибки конфигурации | `nuclei -u https://i-agency-web.ru -severity medium,high,critical -rl 10` (низкая частота: наш же лимит иначе заблокирует) |
| Nikto | Устаревшие файлы, заголовки | `nikto -h https://i-agency-web.ru -Tuning 123b` |
| Порты | Что открыто снаружи | `nmap -Pn -p- 62.217.182.48` **из сети без VPN** (с рабочего ПК результат недостоверен) или `ss -tlnp` на сервере |
| Кэш API | `no-store` у приватных ответов | `curl -sI https://i-agency-web.ru/api/cabinet/me \| grep -i cache-control` |

Сканеры шлют много запросов: перед запуском предупредить себя же, что в журнале будут 404/429, и не запускать во время показа клиенту.

### 4.3. Чек-лист перед выкладкой и после

До:
- [ ] `npm audit --omit=dev` — без high/critical
- [ ] `npx tsc --noEmit`, `npx eslint src`, `npm test` (включая автотест защиты)
- [ ] Всё закоммичено, ветка `main`
- [ ] Новые API: проверка сессии, `sameOrigin`, лимит тела, `no-store`

После:
- [ ] `systemctl is-active i-agency` → `active`
- [ ] `curl -sI https://i-agency-web.ru/` — есть CSP и HSTS
- [ ] `/api/admin/me` без cookie → 401
- [ ] Главная, «Контакты» и квиз открываются (бриф в Telegram — тестовый бриф на сервере **не создаём**)

### 4.4. Если что-то случилось

**Подозрение на взлом админки или сервера**
1. Закрыть все сессии: на сервере
   `cd /srv/i-agency && sudo -u iagency node -e "new (require('node:sqlite').DatabaseSync)('data/iagency.db').exec('DELETE FROM sessions')"`
   (или сразу остановить сайт: `systemctl stop i-agency`).
2. Сменить пароли админов (`scripts/admin.mjs set <логин>` — вводит руководитель), отозвать токен бота (@BotFather `/revoke`).
3. Снять копию базы и журналов **до** правок: `journalctl -u i-agency -u caddy --since "-7d" > /root/incident.log`, копия `data/`.
4. Посмотреть `admin_log`, `login_attempts`, `/root/.ssh/authorized_keys`, `last`, `crontab -l`, `/etc/cron.d/`.
5. Если сервер скомпрометирован — не «чистить», а поднять новый VPS из репозитория (`docs/deploy.md`) и восстановить базу из копии
   до даты взлома.

**Утечка базы**
1. Пароли в базе — только хеши scrypt; всё равно сменить пароли всех админов и выдать новые клиентам.
2. Персональных данных в брифах мы не собираем, но в поле «Референсы» человек мог вписать контакты — оценить с юристом,
   нужно ли уведомление Роскомнадзора (152-ФЗ: в течение 24 часов о факте утечки, 72 часов — о результатах расследования).

**DDoS**
1. Сайт недоступен, сервер жив: `ss -s`, `journalctl -u caddy -n 200`, нагрузка `top`.
2. Атака по HTTP — временно поднять лимиты в Caddy, включить защиту у российского сервиса (вариант B) и переключить A-запись.
3. Атака по сети (канал забит) — обратиться в поддержку Beget; самостоятельно сервер это не отразит.
4. После атаки — разбор: что помогло, что добавить в правила.

### 4.5. Регулярно

| Как часто | Что |
|---|---|
| Каждая выкладка | Чек-лист 4.3 |
| Еженедельно | Разобрать PR Dependabot; `npm outdated`; журнал `admin_log` |
| Ежемесячно | Проверка восстановления копии (п. 2.12); Observatory и SSL Labs; `apt list --upgradable` |
| Раз в квартал | Пересмотр правил WAF (если будет прокси); обновление списка адресов Cloudflare (если будет); ревизия SSH-ключей в `authorized_keys` |
| Раз в год | Ротация токена бота; проверка, что параметры хеширования паролей ещё соответствуют OWASP; повторный аудит |

---

## Вопросы руководителю (ответы уточнят план)

1. Аудитория сайта — только Россия? (Если да — Cloudflare-прокси не ставим, см. п. 3.0.)
2. Если всё-таки Cloudflare — какой тариф: Free или Pro?
3. Почта на домене `i-agency-web.ru` используется (есть ящики в Timeweb)? От этого зависят SPF/DMARC.
4. Можно ли мне читать конфигурацию сервера (Caddyfile, ufw, sshd, наличие `TRUST_PROXY` без значения) для сверки — только чтение?
5. Делаем 2FA для админов сейчас или позже?

## 10 самых важных действий

1. **Не ставить прокси Cloudflare**, пока сайт для российской аудитории; для DDoS держать наготове российский сервис.
2. Ночная копия базы на ПК руководителя (третья копия вне Beget) и ежемесячная проверка восстановления.
3. Автоматические обновления безопасности Ubuntu (`unattended-upgrades`).
4. Dependabot и `npm audit` перед каждой выкладкой.
5. TOTP-2FA для трёх админов.
6. scrypt N=2^17 с тихим перехешированием при входе.
7. Caddy: лимит тела 1 МБ, отсечение `/wp-*`, `.env`, `.git`, лишних методов.
8. fail2ban и явный запрет входа по паролю в SSH, сверка открытых портов с самого сервера.
9. Уведомления в Telegram о входе админа с нового адреса и о всплесках неудачных входов.
10. CAA, SPF, DKIM, DMARC в DNS Timeweb.

Источники по Cloudflare в России:
[блог Cloudflare](https://blog.cloudflare.com/russian-internet-users-are-unable-to-access-the-open-internet/),
[Cybernews](https://cybernews.com/security/russia-blocks-cloudflare-protected-sites/),
[CDN delivery into Russia 2026](https://www.cdnworld.com/article/russia-and-cis-delivery-2026).
