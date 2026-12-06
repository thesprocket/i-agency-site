/**
 * Проекты: создание из брифа («Взять в работу»), таск-лист (этапы «Процесса», задачи, требования клиента),
 * комментарии, сдача сайта и ключ аналитики.
 */
import { randomBytes } from "node:crypto";
import { PROCESS } from "@/lib/content";
import { QUIZ, briefRequirements, type QuizAnswer } from "@/lib/quiz";
import type { ProjectView } from "@/lib/portal";
import { db, now, tx } from "./db";
import { briefCode } from "./briefs";
import { dropSessions, generatePassword, hashPassword } from "./auth";

export class ProjectError extends Error {}

function clientLogin(briefId: number): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(4);
  const tail = Array.from(bytes, (b) => abc[b % abc.length]).join("");
  return `br${String(briefId).padStart(4, "0")}-${tail}`;
}

/** «Взять в работу»: проект, этапы из «Процесса», требования из брифа и доступ клиента. Пароль возвращается один раз. */
export async function takeBrief(code: string): Promise<{ projectId: number; login: string; password: string }> {
  const d = db();
  const brief = d.prepare("SELECT id, answers FROM briefs WHERE code = ?").get(code);
  if (!brief) throw new ProjectError("Бриф не найден");
  const briefId = Number(brief.id);
  if (d.prepare("SELECT id FROM projects WHERE brief_id = ?").get(briefId)) throw new ProjectError("Бриф уже в работе");

  const answers = JSON.parse(String(brief.answers)) as QuizAnswer[];
  const typeIdx = QUIZ.findIndex((q) => q.id === "type");
  const type = Array.isArray(answers[typeIdx]) ? QUIZ[typeIdx].options![(answers[typeIdx] as number[])[0]] : "";
  const password = generatePassword();
  const passHash = await hashPassword(password);
  const login = clientLogin(briefId);

  const projectId = tx(() => {
    const t = now();
    const pid = Number(
      d.prepare("INSERT INTO projects (brief_id, title, created_at) VALUES (?, ?, ?)").run(
        briefId, `${briefCode(briefId)}${type ? ` · ${type}` : ""}`, t,
      ).lastInsertRowid,
    );
    const st = d.prepare("INSERT INTO stages (project_id, idx, title) VALUES (?, ?, ?)");
    PROCESS.forEach((p, i) => st.run(pid, i, p.title));
    const rq = d.prepare("INSERT INTO requirements (project_id, text, from_brief, created_at) VALUES (?, ?, 1, ?)");
    for (const r of briefRequirements(answers)) rq.run(pid, r, t);
    d.prepare("INSERT INTO clients (project_id, login, pass_hash, created_at) VALUES (?, ?, ?, ?)").run(pid, login, passHash, t);
    return pid;
  });
  return { projectId, login, password };
}

/** Новый пароль клиента (старый перестаёт работать, все его сессии закрываются). */
export async function resetClientPassword(projectId: number): Promise<{ login: string; password: string }> {
  const d = db();
  const client = d.prepare("SELECT id, login FROM clients WHERE project_id = ?").get(projectId);
  if (!client) throw new ProjectError("У проекта нет кабинета");
  const password = generatePassword();
  d.prepare("UPDATE clients SET pass_hash = ? WHERE id = ?").run(await hashPassword(password), Number(client.id));
  dropSessions("client", Number(client.id));
  return { login: String(client.login), password };
}

/** Проект целиком. forClient — без внутренних комментариев и служебных полей. */
export function projectView(projectId: number, forClient = false): ProjectView | null {
  const d = db();
  const p = d
    .prepare(
      `SELECT p.*, b.code AS brief_code, c.login AS client_login FROM projects p
       JOIN briefs b ON b.id = p.brief_id LEFT JOIN clients c ON c.project_id = p.id WHERE p.id = ?`,
    )
    .get(projectId);
  if (!p) return null;
  const stages = d.prepare("SELECT * FROM stages WHERE project_id = ? ORDER BY idx").all(projectId);
  const tasks = d.prepare("SELECT * FROM tasks WHERE project_id = ? ORDER BY id").all(projectId);
  const reqs = d.prepare("SELECT * FROM requirements WHERE project_id = ? ORDER BY from_brief DESC, id").all(projectId);
  const comments = d
    .prepare(`SELECT * FROM comments WHERE project_id = ? ${forClient ? "AND internal = 0" : ""} ORDER BY id DESC`)
    .all(projectId);
  const doneStages = stages.filter((s) => Number(s.done)).length;
  return {
    id: Number(p.id),
    title: String(p.title),
    briefCode: String(p.brief_code),
    status: p.status === "delivered" ? "delivered" : "active",
    currentStage: Number(p.current_stage),
    createdAt: Number(p.created_at),
    deliveredAt: p.delivered_at == null ? null : Number(p.delivered_at),
    progress: stages.length ? doneStages / stages.length : 0,
    clientLogin: forClient ? null : p.client_login == null ? null : String(p.client_login),
    analyticsKey: forClient ? null : p.analytics_key == null ? null : String(p.analytics_key),
    siteUrl: p.site_url == null ? null : String(p.site_url),
    stages: stages.map((s) => ({
      id: Number(s.id),
      idx: Number(s.idx),
      title: String(s.title),
      text: PROCESS[Number(s.idx)]?.text ?? "",
      time: PROCESS[Number(s.idx)]?.time ?? "",
      done: Boolean(s.done),
      doneAt: s.done_at == null ? null : Number(s.done_at),
      tasks: tasks
        .filter((t) => Number(t.stage_id) === Number(s.id))
        .map((t) => ({ id: Number(t.id), title: String(t.title), done: Boolean(t.done) })),
    })),
    requirements: reqs.map((r) => ({ id: Number(r.id), text: String(r.text), done: Boolean(r.done), fromBrief: Boolean(r.from_brief) })),
    comments: comments.map((c) => ({
      id: Number(c.id),
      stageId: c.stage_id == null ? null : Number(c.stage_id),
      text: String(c.text),
      internal: Boolean(c.internal),
      author: forClient ? "I-agency" : String(c.author),
      createdAt: Number(c.created_at),
    })),
  };
}

export function listProjects() {
  return db()
    .prepare(
      `SELECT p.id, p.title, p.status, p.current_stage, p.created_at, p.delivered_at, b.code AS brief_code,
        (SELECT COUNT(*) FROM stages s WHERE s.project_id = p.id AND s.done = 1) AS done,
        (SELECT COUNT(*) FROM stages s WHERE s.project_id = p.id) AS total
       FROM projects p JOIN briefs b ON b.id = p.brief_id ORDER BY p.status = 'delivered', p.id DESC`,
    )
    .all()
    .map((r) => ({
      id: Number(r.id),
      title: String(r.title),
      briefCode: String(r.brief_code),
      status: r.status === "delivered" ? ("delivered" as const) : ("active" as const),
      currentStage: Number(r.current_stage),
      progress: Number(r.total) ? Number(r.done) / Number(r.total) : 0,
      createdAt: Number(r.created_at),
      deliveredAt: r.delivered_at == null ? null : Number(r.delivered_at),
    }));
}

// ───────── правки таск-листа (только админ) ─────────
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : NaN);

/** Проверка, что строка (этап, задача, требование, комментарий) принадлежит этому проекту. */
function owned(table: "stages" | "tasks" | "requirements" | "comments", id: number, projectId: number) {
  const row = db().prepare(`SELECT * FROM ${table} WHERE id = ? AND project_id = ?`).get(id, projectId);
  if (!row) throw new ProjectError("Не найдено");
  return row;
}

/** Адрес сайта клиента: только http(s) и настоящий домен; храним как «https://домен». Пусто — null. */
function normalizeSiteUrl(raw: unknown): string | null {
  const v = str(raw, 200);
  if (!v) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    throw new ProjectError("Неверный адрес сайта");
  }
  const host = u.hostname.toLowerCase();
  if (!/^https?:$/.test(u.protocol) || !(host.includes(".") || host === "localhost")) throw new ProjectError("Неверный адрес сайта");
  return `${u.protocol}//${u.host.toLowerCase()}`;
}

function requireActive(projectId: number) {
  const p = db().prepare("SELECT status FROM projects WHERE id = ?").get(projectId);
  if (!p) throw new ProjectError("Проект не найден");
  if (p.status === "delivered") throw new ProjectError("Сайт уже сдан — таск-лист закрыт");
}

export function applyAction(projectId: number, author: string, body: Record<string, unknown>) {
  const d = db();
  const t = now();
  switch (body.action) {
    case "rename": {
      const title = str(body.title, 120);
      if (!title) throw new ProjectError("Пустое название");
      d.prepare("UPDATE projects SET title = ? WHERE id = ?").run(title, projectId);
      return;
    }
    case "setStage": {
      requireActive(projectId);
      const s = owned("stages", int(body.stageId), projectId);
      d.prepare("UPDATE projects SET current_stage = ? WHERE id = ?").run(Number(s.idx), projectId);
      return;
    }
    case "toggleStage": {
      requireActive(projectId);
      const s = owned("stages", int(body.stageId), projectId);
      const done = s.done ? 0 : 1;
      tx(() => {
        d.prepare("UPDATE stages SET done = ?, done_at = ? WHERE id = ?").run(done, done ? t : null, Number(s.id));
        // Закрыли текущий этап — текущим становится следующий незакрытый.
        if (done) {
          const next = d.prepare("SELECT idx FROM stages WHERE project_id = ? AND done = 0 ORDER BY idx LIMIT 1").get(projectId);
          if (next) d.prepare("UPDATE projects SET current_stage = ? WHERE id = ?").run(Number(next.idx), projectId);
        }
      });
      return;
    }
    case "addTask": {
      requireActive(projectId);
      const s = owned("stages", int(body.stageId), projectId);
      const title = str(body.title, 300);
      if (!title) throw new ProjectError("Пустая задача");
      d.prepare("INSERT INTO tasks (project_id, stage_id, title, created_at) VALUES (?, ?, ?, ?)").run(projectId, Number(s.id), title, t);
      return;
    }
    case "toggleTask": {
      requireActive(projectId);
      const x = owned("tasks", int(body.itemId), projectId);
      d.prepare("UPDATE tasks SET done = ? WHERE id = ?").run(x.done ? 0 : 1, Number(x.id));
      return;
    }
    case "deleteTask": {
      requireActive(projectId);
      owned("tasks", int(body.itemId), projectId);
      d.prepare("DELETE FROM tasks WHERE id = ?").run(int(body.itemId));
      return;
    }
    case "addRequirement": {
      requireActive(projectId);
      const text = str(body.text, 400);
      if (!text) throw new ProjectError("Пустое требование");
      d.prepare("INSERT INTO requirements (project_id, text, created_at) VALUES (?, ?, ?)").run(projectId, text, t);
      return;
    }
    case "toggleRequirement": {
      requireActive(projectId);
      const x = owned("requirements", int(body.itemId), projectId);
      d.prepare("UPDATE requirements SET done = ? WHERE id = ?").run(x.done ? 0 : 1, Number(x.id));
      return;
    }
    case "deleteRequirement": {
      requireActive(projectId);
      owned("requirements", int(body.itemId), projectId);
      d.prepare("DELETE FROM requirements WHERE id = ?").run(int(body.itemId));
      return;
    }
    case "addComment": {
      const text = str(body.text, 2000);
      if (!text) throw new ProjectError("Пустой комментарий");
      const stageId = body.stageId == null ? null : Number(owned("stages", int(body.stageId), projectId).id);
      d.prepare("INSERT INTO comments (project_id, stage_id, text, internal, author, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
        projectId, stageId, text, body.internal ? 1 : 0, author, t,
      );
      return;
    }
    case "deleteComment": {
      owned("comments", int(body.itemId), projectId);
      d.prepare("DELETE FROM comments WHERE id = ?").run(int(body.itemId));
      return;
    }
    case "deliver": {
      requireActive(projectId);
      const open = d.prepare("SELECT COUNT(*) AS n FROM stages WHERE project_id = ? AND done = 0").get(projectId);
      if (Number(open!.n) > 0) throw new ProjectError("Сначала закройте все этапы");
      const siteUrl = normalizeSiteUrl(body.siteUrl);
      const key = "ia_" + randomBytes(16).toString("base64url");
      d.prepare("UPDATE projects SET status = 'delivered', delivered_at = ?, analytics_key = COALESCE(analytics_key, ?), site_url = ? WHERE id = ?").run(
        t, key, siteUrl, projectId,
      );
      return;
    }
    case "setSiteUrl": {
      // Адрес сайта можно поменять и после сдачи: по нему аналитика проверяет, откуда пришли события.
      d.prepare("UPDATE projects SET site_url = ? WHERE id = ?").run(normalizeSiteUrl(body.siteUrl), projectId);
      return;
    }
    case "reopen": {
      // Вернуть проект в работу (ключ аналитики сохраняется, данные не удаляются).
      d.prepare("UPDATE projects SET status = 'active', delivered_at = NULL WHERE id = ?").run(projectId);
      return;
    }
    default:
      throw new ProjectError("Неизвестное действие");
  }
}

export function projectExists(id: number) {
  return Boolean(db().prepare("SELECT 1 AS x FROM projects WHERE id = ?").get(id));
}
