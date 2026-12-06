/**
 * Наша база данных: SQLite через встроенный в Node.js модуль node:sqlite (без внешних пакетов).
 * Файл базы — data/iagency.db (путь можно сменить переменной DATABASE_PATH). Папка data в git не попадает.
 *
 * Схема создаётся и обновляется сама при первом обращении (см. MIGRATIONS).
 * Только для сервера: этот модуль нельзя импортировать в клиентские компоненты.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { migrate, purgeOldBriefs } from "./schema.mjs";

function open(): DatabaseSync {
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "iagency.db");
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file, { timeout: 5000 });
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL;");
  migrate(db);
  // Брифы старше срока хранения удаляются при каждом запуске сайта (и раз в час при новых брифах).
  purgeOldBriefs(db);
  return db;
}

// В режиме разработки модули перезагружаются, а соединение должно быть одно.
const g = globalThis as unknown as { __iaDb?: DatabaseSync };
export function db(): DatabaseSync {
  if (!g.__iaDb) g.__iaDb = open();
  return g.__iaDb;
}

/** Выполнить несколько запросов атомарно. */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    d.exec("COMMIT");
    return out;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

/** Секрет сервера (для хеширования IP в журнале попыток входа). Создаётся один раз и хранится в базе. */
export function serverSecret(): string {
  const d = db();
  const row = d.prepare("SELECT value FROM meta WHERE key = 'secret'").get();
  if (row) return String(row.value);
  const value = randomBytes(32).toString("hex");
  d.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('secret', ?)").run(value);
  return String(d.prepare("SELECT value FROM meta WHERE key = 'secret'").get()!.value);
}

export const now = () => Date.now();
