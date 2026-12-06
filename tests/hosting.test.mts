/**
 * Тесты блока «Хостинг»: npm test. Работают на временной базе, настоящую data/iagency.db не трогают, в Telegram ничего не шлют.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const dir = mkdtempSync(path.join(os.tmpdir(), "ia-hosting-test-"));
process.env.DATABASE_PATH = path.join(dir, "test.db");
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.TELEGRAM_CHAT_ID;
process.env.TIMEWEB_REF_URL = "https://timeweb.com/ru/?i=1";

const core = await import("../src/lib/hosting-core.mjs");
const { db } = await import("../src/lib/server/db");
const hosting = await import("../src/lib/server/hosting");

after(() => {
  db().close();
  rmSync(dir, { recursive: true, force: true });
});

// 12:00 по Москве 10 марта 2027 года.
const NOW = Date.parse("2027-03-10T09:00:00Z");
const day = (offset: number) => new Date(Date.parse("2027-03-10T00:00:00Z") + offset * 86_400_000).toISOString().slice(0, 10);
const today = (offset: number) => new Date(Date.now() + 3 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

let n = 0;
/** Проект с клиентом; возвращает id проекта. */
function project(title: string): number {
  n++;
  const d = db();
  const b = Number(d.prepare("INSERT INTO briefs (code, answers, created_at) VALUES (?, '[]', ?)").run(`BR-${1000 + n}`, Date.now()).lastInsertRowid);
  const p = Number(d.prepare("INSERT INTO projects (brief_id, title, created_at) VALUES (?, ?, ?)").run(b, title, Date.now()).lastInsertRowid);
  d.prepare("INSERT INTO clients (project_id, login, pass_hash, created_at) VALUES (?, ?, 'x', ?)").run(p, `client${n}`, Date.now());
  return p;
}
function addSite(projectId: number, fields: Record<string, unknown>): number {
  hosting.adminHostingAction("boss", { action: "create", projectId, domain: "", timewebLogin: "", tariff: "", paidUntil: "", notes: "", ...fields });
  return Number(db().prepare("SELECT MAX(id) AS id FROM hosting_sites").get()!.id);
}

test("статус по дате: больше 14 дней — активен, 14 и меньше — скоро закончится, дата прошла — требуется оплата", () => {
  const st = (paidUntil: string | null, timewebLogin = "cy1", pendingLogin = "") => core.hostingStatus({ timewebLogin, pendingLogin, paidUntil }, NOW);
  assert.equal(st(day(15)), "active");
  assert.equal(st(day(14)), "soon");
  assert.equal(st(day(1)), "soon");
  assert.equal(st(day(0)), "soon", "в день окончания оплата ещё действует");
  assert.equal(st(day(-1)), "overdue");
  assert.equal(st(null), "nodate");
  assert.equal(st(day(30), ""), "none");
  assert.equal(st(null, "", "cy2"), "pending");
});

test("граница суток считается по Москве, а не по UTC", () => {
  // 21:30 UTC 10 марта — в Москве уже 00:30 11 марта.
  const lateUtc = Date.parse("2027-03-10T21:30:00Z");
  assert.equal(core.mskToday(lateUtc), "2027-03-11");
  assert.equal(core.daysLeft("2027-03-11", lateUtc), 0);
  assert.equal(core.hostingStatus({ timewebLogin: "cy1", pendingLogin: "", paidUntil: "2027-03-10" }, lateUtc), "overdue");
});

test("дата показывается как ДД.ММ.ГГГГ, неверные даты отбрасываются", () => {
  assert.equal(core.fmtDMY("2027-03-05"), "05.03.2027");
  assert.equal(core.isIsoDate("2027-02-31"), false);
  assert.equal(core.isIsoDate("05.03.2027"), false);
});

test("дни напоминаний: настройка, порог и день окончания", () => {
  assert.deepEqual(core.parseRemindDays("14,7,1"), [14, 7, 1, 0]);
  assert.deepEqual(core.parseRemindDays("мусор"), [14, 7, 1, 0]);
  assert.deepEqual(core.parseRemindDays("3, 30"), [30, 3, 0]);
  const days = [14, 7, 1, 0];
  assert.equal(core.dueReminder(15, days), null);
  assert.equal(core.dueReminder(14, days), 14);
  assert.equal(core.dueReminder(9, days), 14);
  assert.equal(core.dueReminder(7, days), 7);
  assert.equal(core.dueReminder(1, days), 1);
  assert.equal(core.dueReminder(0, days), 0);
  assert.equal(core.dueReminder(-1, days), null);
});

test("клиент видит только сайты своего проекта и не видит внутренний комментарий", () => {
  const a = project("Альфа");
  const b = project("Бета");
  addSite(a, { domain: "alfa.ru", timewebLogin: "cy111", paidUntil: today(40), notes: "секрет команды" });
  addSite(b, { domain: "beta.ru", timewebLogin: "cy222", paidUntil: today(40) });
  const view = hosting.clientHosting(a);
  assert.deepEqual(view.sites.map((s) => s.domain), ["alfa.ru"]);
  assert.equal(JSON.stringify(view).includes("секрет"), false);
  assert.equal(JSON.stringify(view).includes("cy222"), false);
  assert.equal(view.sites[0].status, "active");
});

test("клиент не может действовать с чужим сайтом", async () => {
  const a = project("Гамма");
  const b = project("Дельта");
  const foreign = addSite(b, { domain: "delta.ru", timewebLogin: "cy333", paidUntil: today(3) });
  const foreignEmpty = addSite(b, { domain: "delta2.ru" });
  await assert.rejects(hosting.clientPaid(a, foreign), (e: Error & { status?: number }) => e.status === 404);
  await assert.rejects(hosting.clientConnect(a, foreignEmpty, "hacker1"), (e: Error & { status?: number }) => e.status === 404);
  await assert.rejects(hosting.clientPaid(a, "1 OR 1=1"), (e: Error & { status?: number }) => e.status === 404);
  assert.equal(Number(db().prepare("SELECT COUNT(*) AS n FROM hosting_requests WHERE project_id = ?").get(b)!.n), 0);
  assert.equal(String(db().prepare("SELECT pending_login FROM hosting_sites WHERE id = ?").get(foreignEmpty)!.pending_login), "");
});

test("«Я оплатил» — не чаще раза в час на сайт", async () => {
  const p = project("Эпсилон");
  const site = addSite(p, { domain: "eps.ru", timewebLogin: "cy444", paidUntil: today(2) });
  await hosting.clientPaid(p, site);
  await assert.rejects(hosting.clientPaid(p, site), (e: Error & { status?: number; retryAfter?: number }) => e.status === 429 && (e.retryAfter ?? 0) > 3500);
  await assert.rejects(hosting.clientPaid(p, site), (e: Error & { status?: number }) => e.status === 429);
  assert.equal(Number(db().prepare("SELECT COUNT(*) AS n FROM hosting_requests WHERE site_id = ? AND kind = 'paid'").get(site)!.n), 1);
  // Через час можно снова.
  db().prepare("UPDATE rate_hits SET at = at - 3600001 WHERE key = ?").run(`hosting-paid:${site}`);
  await hosting.clientPaid(p, site);
  assert.equal(Number(db().prepare("SELECT COUNT(*) AS n FROM hosting_requests WHERE site_id = ? AND kind = 'paid'").get(site)!.n), 2);
});

test("«Я оплатил» недоступно, пока хостинг не подключён", async () => {
  const p = project("Дзета");
  const site = addSite(p, { domain: "zeta.ru" });
  await assert.rejects(hosting.clientPaid(p, site), (e: Error & { status?: number }) => e.status === 400);
});

test("заявка на подключение: «На проверке» до подтверждения менеджером", async () => {
  const p = project("Эта");
  assert.equal(hosting.clientHosting(p).sites.length, 0);
  await hosting.clientConnect(p, null, "  cy555  ");
  let s = hosting.clientHosting(p).sites[0];
  assert.equal(s.status, "pending");
  assert.equal(s.pendingLogin, "cy555");
  assert.equal(s.timewebLogin, "", "логин клиента не становится подтверждённым сам");
  // Клиент исправил логин: заявка одна, а не две.
  await hosting.clientConnect(p, s.id, "cy556");
  assert.equal(Number(db().prepare("SELECT COUNT(*) AS n FROM hosting_requests WHERE site_id = ? AND handled_at IS NULL").get(s.id)!.n), 1);
  hosting.adminHostingAction("boss", { action: "confirmLogin", siteId: s.id });
  s = hosting.clientHosting(p).sites[0];
  assert.equal(s.timewebLogin, "cy556");
  assert.equal(s.pendingLogin, "");
  assert.equal(s.status, "nodate");
  assert.equal(Number(db().prepare("SELECT COUNT(*) AS n FROM hosting_requests WHERE site_id = ? AND handled_at IS NULL").get(s.id)!.n), 0);
  await assert.rejects(hosting.clientConnect(p, s.id, "cy999"), /уже подключён/);
});

test("проверка полей: логин, домен, дата", async () => {
  const p = project("Тета");
  await assert.rejects(hosting.clientConnect(p, null, "<script>"), /Логин/);
  await assert.rejects(hosting.clientConnect(p, null, "ab"), /Логин/);
  assert.throws(() => addSite(p, { domain: "не домен" }), /Домен/);
  assert.throws(() => addSite(p, { domain: "ok.ru", paidUntil: "2027-02-31" }), /Дата/);
  assert.throws(() => addSite(999999, { domain: "ok.ru" }), /Проект не найден/);
  const id = addSite(p, { domain: "https://www.Example.RU/page?x=1" });
  assert.equal(String(db().prepare("SELECT domain FROM hosting_sites WHERE id = ?").get(id)!.domain), "example.ru");
  assert.equal(core.safeHttpsUrl("javascript:alert(1)", "https://timeweb.com/ru/"), "https://timeweb.com/ru/");
});

test("в базе нет полей для пароля от Timeweb", () => {
  const cols = db().prepare("PRAGMA table_info(hosting_sites)").all().map((c) => String(c.name));
  assert.deepEqual(cols.filter((c) => /pass|pwd|secret|token/i.test(c)), []);
});

test("напоминания не отправляются дважды", () => {
  const d = db();
  d.exec("DELETE FROM hosting_reminders; DELETE FROM hosting_requests; DELETE FROM hosting_sites;");
  const p = project("Йота");
  const days = [14, 7, 1, 0];
  const s7 = addSite(p, { domain: "seven.ru", timewebLogin: "cy701", paidUntil: day(7) });
  addSite(p, { domain: "far.ru", timewebLogin: "cy702", paidUntil: day(60) });
  addSite(p, { domain: "late.ru", timewebLogin: "cy703", paidUntil: day(-3) });
  addSite(p, { domain: "off.ru", paidUntil: day(1) });

  const first = core.planReminders(d, NOW, days);
  assert.deepEqual(first.remind.map((r) => [r.domain, r.days]), [["seven.ru", 7]]);
  assert.deepEqual(first.expiring.map((r) => r.domain), ["seven.ru"]);
  assert.deepEqual(first.overdue.map((r) => r.domain), ["late.ru"]);
  core.markReminders(d, first, NOW);

  // Повторный запуск в тот же день и на следующий: напоминание «за 7 дней» второй раз не уходит.
  assert.equal(core.planReminders(d, NOW, days).remind.length, 0);
  assert.equal(core.planReminders(d, NOW + 86_400_000, days).remind.length, 0);
  // За день до конца и в день окончания — следующие напоминания, каждое один раз.
  for (const [offset, expected] of [[6, 1], [7, 0]] as const) {
    const plan = core.planReminders(d, NOW + offset * 86_400_000, days);
    assert.deepEqual(plan.remind.map((r) => r.days), [expected]);
    core.markReminders(d, plan, NOW);
    assert.equal(core.planReminders(d, NOW + offset * 86_400_000, days).remind.length, 0);
  }
  // Клиент оплатил, менеджер продлил дату: счёт напоминаний начинается заново для новой даты.
  hosting.adminHostingAction("boss", { action: "update", siteId: s7, domain: "seven.ru", timewebLogin: "cy701", tariff: "", paidUntil: day(372), notes: "" });
  assert.equal(core.planReminders(d, NOW, days).remind.length, 0);
  assert.deepEqual(core.planReminders(d, NOW + 358 * 86_400_000, days).remind.map((r) => r.days), [14]);
});

test("удаление сайта убирает его заявки и напоминания", () => {
  const p = project("Каппа");
  const id = addSite(p, { domain: "kappa.ru", timewebLogin: "cy801", paidUntil: day(1) });
  core.markReminders(db(), core.planReminders(db(), NOW, [14, 7, 1, 0]), NOW);
  hosting.adminHostingAction("boss", { action: "delete", siteId: id });
  assert.equal(Number(db().prepare("SELECT COUNT(*) AS n FROM hosting_reminders WHERE site_id = ?").get(id)!.n), 0);
  assert.equal(hosting.clientHosting(p).sites.length, 0);
});
