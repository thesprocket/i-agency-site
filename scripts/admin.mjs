#!/usr/bin/env node
/**
 * Аккаунты команды для админки (/admin). Регистрации через сайт нет — только этой командой.
 *
 *   npm run admin -- add <логин>      создать админа; пароль сгенерируется и покажется один раз
 *   npm run admin -- reset <логин>    выдать новый пароль (все сессии этого админа закрываются)
 *   npm run admin -- remove <логин>   удалить админа
 *   npm run admin -- list             список логинов
 *
 * База: data/iagency.db или DATABASE_PATH. Схема та же, что у сайта (src/lib/server/schema.mjs).
 * Хеш пароля — scrypt в том же формате, что и в src/lib/server/auth.ts.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "../src/lib/server/schema.mjs";

const [cmd, rawLogin] = process.argv.slice(2);
const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "iagency.db");
mkdirSync(path.dirname(file), { recursive: true });
const db = new DatabaseSync(file, { timeout: 5000 });
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
migrate(db);

function password(len = 16) {
  const abc = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < len; i++) s += abc[randomInt(abc.length)];
  return s;
}
function hash(pw) {
  const salt = randomBytes(16);
  const key = scryptSync(pw.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
}

const login = (rawLogin || "").trim().toLowerCase();
function needLogin() {
  if (!/^[a-z0-9._-]{3,32}$/.test(login)) {
    console.error("Логин: 3–32 символа — латиница, цифры, точка, дефис, подчёркивание.");
    process.exit(1);
  }
}
function findAdmin() {
  const row = db.prepare("SELECT id FROM admins WHERE login = ?").get(login);
  if (!row) {
    console.error(`Админа ${login} нет.`);
    process.exit(1);
  }
  return row;
}

switch (cmd) {
  case "add": {
    needLogin();
    if (db.prepare("SELECT 1 AS x FROM admins WHERE login = ?").get(login)) {
      console.error(`Админ ${login} уже есть. Новый пароль: npm run admin -- reset ${login}`);
      process.exit(1);
    }
    const pw = password();
    db.prepare("INSERT INTO admins (login, pass_hash, created_at) VALUES (?, ?, ?)").run(login, hash(pw), Date.now());
    console.log(`Админ создан.\n  Логин:  ${login}\n  Пароль: ${pw}\nПароль показывается один раз — сохраните его.`);
    break;
  }
  case "reset": {
    needLogin();
    const row = findAdmin();
    const pw = password();
    db.prepare("UPDATE admins SET pass_hash = ? WHERE id = ?").run(hash(pw), row.id);
    db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND user_id = ?").run(row.id);
    console.log(`Новый пароль для ${login}: ${pw}\nПароль показывается один раз — сохраните его.`);
    break;
  }
  case "remove": {
    needLogin();
    const row = findAdmin();
    db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND user_id = ?").run(row.id);
    db.prepare("DELETE FROM admins WHERE id = ?").run(row.id);
    console.log(`Админ ${login} удалён.`);
    break;
  }
  case "list": {
    const rows = db.prepare("SELECT login, created_at FROM admins ORDER BY id").all();
    if (!rows.length) console.log("Админов нет. Создать: npm run admin -- add <логин>");
    for (const r of rows) console.log(`${r.login}  (с ${new Date(r.created_at).toLocaleDateString("ru-RU")})`);
    break;
  }
  default:
    console.log("Команды: add <логин> | reset <логин> | remove <логин> | list");
}
db.close();
