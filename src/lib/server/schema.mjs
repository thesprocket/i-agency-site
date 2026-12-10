/**
 * Схема базы данных. Общая для сайта (src/lib/server/db.ts) и консольных скриптов (scripts/admin.mjs),
 * поэтому это обычный JavaScript-модуль. Новая версия схемы — новая строка в конце MIGRATIONS;
 * старые строки не меняем. Номер применённой версии хранится в PRAGMA user_version.
 */
export const MIGRATIONS = [
  // 1 — брифы, админы, проекты, кабинеты клиентов, сессии, попытки входа
  `
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE briefs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE,
    answers TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    telegram_ok INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    login TEXT NOT NULL UNIQUE,
    pass_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brief_id INTEGER NOT NULL UNIQUE REFERENCES briefs(id),
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    current_stage INTEGER NOT NULL DEFAULT 0,
    analytics_key TEXT UNIQUE,
    site_url TEXT,
    created_at INTEGER NOT NULL,
    delivered_at INTEGER
  );

  CREATE TABLE clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL UNIQUE REFERENCES projects(id),
    login TEXT NOT NULL UNIQUE,
    pass_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE stages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    idx INTEGER NOT NULL,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    done_at INTEGER
  );
  CREATE INDEX stages_project ON stages(project_id, idx);

  CREATE TABLE tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    stage_id INTEGER NOT NULL REFERENCES stages(id),
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX tasks_project ON tasks(project_id);

  CREATE TABLE requirements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    text TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    from_brief INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX requirements_project ON requirements(project_id);

  CREATE TABLE comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    stage_id INTEGER REFERENCES stages(id),
    text TEXT NOT NULL,
    internal INTEGER NOT NULL DEFAULT 0,
    author TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX comments_project ON comments(project_id);

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE login_attempts (
    key TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX login_attempts_key ON login_attempts(key, at);
  `,
  // 2 — собственная аналитика сайтов заказчиков
  `
  CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    ts INTEGER NOT NULL,
    kind TEXT NOT NULL,
    pv_id TEXT,
    visitor_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    path TEXT NOT NULL,
    referrer TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    utm_source TEXT NOT NULL DEFAULT '',
    utm_medium TEXT NOT NULL DEFAULT '',
    utm_campaign TEXT NOT NULL DEFAULT '',
    utm_term TEXT NOT NULL DEFAULT '',
    utm_content TEXT NOT NULL DEFAULT '',
    device TEXT NOT NULL DEFAULT '',
    browser TEXT NOT NULL DEFAULT '',
    os TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    duration_ms INTEGER NOT NULL DEFAULT 0,
    goal TEXT NOT NULL DEFAULT '',
    goal_label TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX events_project_ts ON events(project_id, ts);
  CREATE INDEX events_pv ON events(project_id, pv_id);
  CREATE INDEX events_session ON events(project_id, session_id);
  `,
  // 3 — лимиты запросов в базе (переживают перезапуск) и журнал действий админов (аудит 6 декабря 2026).
  `
  CREATE TABLE rate_hits (
    key TEXT NOT NULL,
    at INTEGER NOT NULL
  );
  CREATE INDEX rate_hits_key_at ON rate_hits(key, at);
  CREATE TABLE admin_log (
    id INTEGER PRIMARY KEY,
    admin TEXT NOT NULL,
    action TEXT NOT NULL,
    project_id INTEGER,
    detail TEXT NOT NULL DEFAULT '',
    at INTEGER NOT NULL
  );
  CREATE INDEX admin_log_at ON admin_log(at);
  `,
  // 4 — хостинг сайтов клиентов (у каждого клиента свой аккаунт Timeweb; пароли от него не храним).
  // paid_until — дата 'ГГГГ-ММ-ДД' по Москве. pending_login — логин, который прислал клиент и ещё не подтвердил менеджер.
  `
  CREATE TABLE hosting_sites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    domain TEXT NOT NULL DEFAULT '',
    timeweb_login TEXT NOT NULL DEFAULT '',
    pending_login TEXT NOT NULL DEFAULT '',
    tariff TEXT NOT NULL DEFAULT '',
    paid_until TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX hosting_sites_project ON hosting_sites(project_id);
  CREATE TABLE hosting_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site_id INTEGER NOT NULL REFERENCES hosting_sites(id),
    project_id INTEGER NOT NULL REFERENCES projects(id),
    kind TEXT NOT NULL,
    login TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    handled_at INTEGER,
    handled_by TEXT
  );
  CREATE INDEX hosting_requests_open ON hosting_requests(handled_at, id);
  CREATE TABLE hosting_reminders (
    site_id INTEGER NOT NULL REFERENCES hosting_sites(id),
    paid_until TEXT NOT NULL,
    days INTEGER NOT NULL,
    sent_at INTEGER NOT NULL,
    PRIMARY KEY (site_id, paid_until, days)
  );
  `,
  // 5 — двухфакторный вход админов (TOTP), 8 декабря 2026, docs/security-plan-2026-12-08.md.
  // totp_secret — подключённый ключ (base32), totp_pending — выданный, но ещё не подтверждённый кодом;
  // totp_step — номер последнего принятого 30-секундного шага (один код нельзя использовать дважды).
  // sessions.stage: 'full' — обычная сессия, 'setup' — пароль верный, но 2FA ещё не подключена: доступно только подключение.
  // login_tickets — между паролем и кодом (5 минут, не больше 5 попыток); admin_recovery — резервные коды (хеши).
  `
  ALTER TABLE admins ADD COLUMN totp_secret TEXT;
  ALTER TABLE admins ADD COLUMN totp_pending TEXT;
  ALTER TABLE admins ADD COLUMN totp_step INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE sessions ADD COLUMN stage TEXT NOT NULL DEFAULT 'full';
  CREATE TABLE login_tickets (
    token_hash TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE admin_recovery (
    admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    used_at INTEGER
  );
  CREATE INDEX admin_recovery_admin ON admin_recovery(admin_id);
  `,
  // 6 — отзывы клиентов (10 декабря 2026, docs/portal.md). Один отзыв на проект (у клиента ровно один проект).
  // author — подпись на сайте: название проекта, без имён (решение руководителя: персональные данные не собираем).
  // status: pending — на модерации, published — опубликован, rejected — отклонён (причина в reject_reason).
  // status_seen = 0 — модерация сменила статус, а клиент ещё не видел (отметка в кабинете).
  // review_photos.review_id = NULL — фото загружено, но отзыв ещё не отправлен; такие удаляются через сутки.
  `
  CREATE TABLE reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    project_id INTEGER NOT NULL UNIQUE REFERENCES projects(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    text TEXT NOT NULL,
    author TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'rejected')),
    reject_reason TEXT,
    company_reply TEXT,
    status_seen INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    published_at INTEGER
  );
  CREATE INDEX reviews_public ON reviews(status, published_at);
  CREATE TABLE review_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id INTEGER REFERENCES reviews(id) ON DELETE CASCADE,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    file TEXT NOT NULL UNIQUE,
    thumb TEXT NOT NULL UNIQUE,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    pos INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX review_photos_review ON review_photos(review_id, pos);
  CREATE INDEX review_photos_client ON review_photos(client_id, review_id);
  `,
];

/** Применить недостающие миграции. db — DatabaseSync из node:sqlite. */
export function migrate(db) {
  const version = Number(db.prepare("PRAGMA user_version").get().user_version);
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}

/** Срок хранения брифов, по которым работа не началась (политика конфиденциальности: 6 месяцев). */
export const BRIEF_RETENTION_MONTHS = 6;

/**
 * Удалить брифы старше срока хранения. Бриф, по которому начат проект, не трогаем: он хранится вместе с проектом,
 * пока клиент не попросит удалить. Возвращает число удалённых брифов.
 */
export function purgeOldBriefs(db, nowMs = Date.now()) {
  const cutoff = new Date(nowMs);
  cutoff.setMonth(cutoff.getMonth() - BRIEF_RETENTION_MONTHS);
  const res = db
    .prepare("DELETE FROM briefs WHERE created_at < ? AND id NOT IN (SELECT brief_id FROM projects)")
    .run(cutoff.getTime());
  return Number(res.changes);
}
