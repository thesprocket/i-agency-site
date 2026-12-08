#!/usr/bin/env node
/**
 * Аккаунты команды для панели администратора (/admin). Регистрации через сайт нет — только этой командой.
 *
 *   npm run admin -- set <логин>      создать админа или сменить пароль: свой пароль вводится с клавиатуры
 *                                     (на экране не виден, в файлы и в историю команд не попадает)
 *   npm run admin -- add <логин>      создать админа; пароль сгенерируется и покажется один раз
 *   npm run admin -- reset <логин>    выдать новый пароль (все сессии этого админа закрываются)
 *   npm run admin -- remove <логин>   удалить админа
 *   npm run admin -- 2fa-reset <логин>  сбросить вход по коду (потерян телефон); подключить заново при входе
 *   npm run admin -- list             список логинов
 *
 * База: data/iagency.db или DATABASE_PATH. Схема та же, что у сайта (src/lib/server/schema.mjs).
 * Хеш пароля — scrypt в том же формате, что и в src/lib/server/auth.ts.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import readline from "node:readline";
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
  // N=2^17 — как в auth.ts (OWASP, 8 декабря 2026); 128 МБ памяти на хеш.
  const key = scryptSync(pw.normalize("NFKC"), salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
  return `scrypt$131072$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
}

/** Спросить пароль в терминале так, чтобы он не показывался на экране. */
function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (s) => {
      if (!muted) process.stdout.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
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
  case "set": {
    needLogin();
    if (!process.stdin.isTTY) {
      console.error("Запустите команду в обычном терминале: пароль вводится с клавиатуры.");
      process.exit(1);
    }
    const pw = await askHidden(`Пароль для ${login} (не короче 12 символов, на экране не виден): `);
    if (pw.length < 12 || pw.length > 200) {
      console.error("Пароль должен быть от 12 до 200 символов. Ничего не изменено.");
      process.exit(1);
    }
    if ((await askHidden("Ещё раз: ")) !== pw) {
      console.error("Пароли не совпали. Ничего не изменено.");
      process.exit(1);
    }
    const row = db.prepare("SELECT id FROM admins WHERE login = ?").get(login);
    if (row) {
      db.prepare("UPDATE admins SET pass_hash = ? WHERE id = ?").run(hash(pw), row.id);
      db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND user_id = ?").run(row.id);
      console.log(`Пароль для ${login} изменён, прежние сессии закрыты.`);
    } else {
      db.prepare("INSERT INTO admins (login, pass_hash, created_at) VALUES (?, ?, ?)").run(login, hash(pw), Date.now());
      console.log(`Админ ${login} создан.`);
    }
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
  case "2fa-reset": {
    // Потерян телефон: отключить 2FA. При следующем входе по паролю админ подключит её заново.
    needLogin();
    const row = findAdmin();
    db.prepare("UPDATE admins SET totp_secret = NULL, totp_pending = NULL, totp_step = 0 WHERE id = ?").run(row.id);
    db.prepare("DELETE FROM admin_recovery WHERE admin_id = ?").run(row.id);
    db.prepare("DELETE FROM sessions WHERE kind = 'admin' AND user_id = ?").run(row.id);
    db.prepare("INSERT INTO admin_log (admin, action, detail, at) VALUES (?, '2faReset', 'консоль', ?)").run(login, Date.now());
    console.log(`Вход по коду для ${login} сброшен, сессии закрыты. При следующем входе по паролю — подключить заново.`);
    break;
  }
  case "list": {
    const rows = db.prepare("SELECT login, created_at, totp_secret IS NOT NULL AS tfa FROM admins ORDER BY id").all();
    if (!rows.length) console.log("Админов нет. Создать: npm run admin -- set <логин>");
    for (const r of rows)
      console.log(`${r.login}  (с ${new Date(r.created_at).toLocaleDateString("ru-RU")})  2FA: ${r.tfa ? "подключена" : "не подключена"}`);
    break;
  }
  default:
    console.log("Команды: set <логин> | add <логин> | reset <логин> | remove <логин> | 2fa-reset <логин> | list");
}
db.close();
