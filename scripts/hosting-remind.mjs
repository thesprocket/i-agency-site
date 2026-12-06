#!/usr/bin/env node
/**
 * Ежедневные напоминания о хостинге клиентов. Запускать раз в день (cron / планировщик):
 *
 *   npm run hosting:remind              отправить менеджеру одну сводку в Telegram и отметить напоминания отправленными
 *   npm run hosting:remind -- --dry     только показать, что было бы отправлено (ничего не шлёт и не записывает)
 *   npm run hosting:remind -- --force   отправить сводку ещё раз, даже если сегодня она уже уходила
 *
 * В сводке: кому из клиентов сегодня пора напомнить (за HOSTING_REMIND_DAYS дней до конца оплаты и в день окончания),
 * у кого хостинг скоро закончится и у кого просрочен, сколько заявок ждёт обработки.
 * Одно и то же напоминание второй раз не попадает в сводку: отправленные хранятся в таблице hosting_reminders.
 *
 * Клиентам сайт писем не шлёт: почту и телефоны клиентов мы не храним (решение руководителя — без персональных данных).
 * Клиент видит статус и дату в кабинете, а менеджер напоминает ему в привычном канале.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fmtDMY, markReminders, mskToday, parseRemindDays, planReminders } from "../src/lib/hosting-core.mjs";
import { sendTelegram } from "../src/lib/server/notify.mjs";
import { migrate } from "../src/lib/server/schema.mjs";

const args = new Set(process.argv.slice(2));
const dry = args.has("--dry");
const force = args.has("--force");

const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "iagency.db");
mkdirSync(path.dirname(file), { recursive: true });
const db = new DatabaseSync(file, { timeout: 5000 });
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
migrate(db);

const today = mskToday();
const plan = planReminders(db, Date.now(), parseRemindDays(process.env.HOSTING_REMIND_DAYS));
const openRequests = Number(db.prepare("SELECT COUNT(*) AS n FROM hosting_requests WHERE handled_at IS NULL").get().n);
const lastDigest = db.prepare("SELECT value FROM meta WHERE key = 'hosting_digest'").get()?.value;

const site = (s) => `${s.domain || "домен не указан"} — ${s.projectTitle}${s.clientLogin ? ` (${s.clientLogin})` : ""}, логин Timeweb ${s.timewebLogin}`;
const when = (left) => (left === 0 ? "заканчивается сегодня" : `осталось ${left} дн.`);
const lines = [`Хостинг клиентов — сводка на ${fmtDMY(today)}`];
if (plan.remind.length) {
  lines.push("", "Напомнить клиентам сегодня:");
  for (const s of plan.remind) lines.push(`• ${site(s)} — оплачено до ${fmtDMY(s.paidUntil)}, ${when(s.left)}`);
}
if (plan.overdue.length) {
  lines.push("", "Требуется оплата (дата прошла):");
  for (const s of plan.overdue) lines.push(`• ${site(s)} — было оплачено до ${fmtDMY(s.paidUntil)}, просрочено на ${-s.left} дн.`);
}
if (plan.expiring.length) {
  lines.push("", "Скоро закончится:");
  for (const s of plan.expiring) lines.push(`• ${site(s)} — до ${fmtDMY(s.paidUntil)}, ${when(s.left)}`);
}
if (openRequests) lines.push("", `Ждут обработки в панели администратора: ${openRequests}`);
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
if (siteUrl) lines.push("", `Панель: ${siteUrl}/admin#hosting`, `Страница «Хостинг» для клиента: ${siteUrl}/cabinet`);
const text = lines.join("\n");
const nothing = !plan.remind.length && !plan.overdue.length && !plan.expiring.length && !openRequests;

let code = 0;
if (dry) {
  console.log(nothing ? "Сегодня сообщать не о чем." : text);
} else if (nothing) {
  console.log("Сегодня сообщать не о чем — сводка не отправлена.");
} else if (lastDigest === today && !force) {
  console.log("Сводка за сегодня уже отправлена. Повторить: npm run hosting:remind -- --force");
} else if (await sendTelegram(text)) {
  // Отмечаем только после доставки: если Telegram недоступен, напоминания уйдут при следующем запуске.
  markReminders(db, plan);
  db.prepare("INSERT INTO meta (key, value) VALUES ('hosting_digest', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(today);
  console.log(`Сводка отправлена: напоминаний ${plan.remind.length}, скоро закончится ${plan.expiring.length}, просрочено ${plan.overdue.length}.`);
} else {
  console.error("Сводка не отправлена: проверьте TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID в .env.local. Напоминания не отмечены и уйдут при следующем запуске.");
  code = 1;
}
db.close();
process.exit(code);
