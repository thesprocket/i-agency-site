/**
 * Проект в админке.
 *   GET  ?id=12                         — проект целиком (этапы, задачи, требования, комментарии)
 *   POST { action: "take", code }       — «Взять в работу»: проект + логин и пароль клиента (показываются один раз)
 *   POST { action: "resetPassword", id } — новый пароль клиента (тоже один раз)
 *   POST { action: ..., id, ... }       — правки таск-листа, комментарии, «Сайт сдан» (см. applyAction)
 * Права проверяются на сервере: только вошедший админ.
 */
import { currentAdmin, json, logAdmin, readJson, sameOrigin } from "@/lib/server/auth";
import { normalizeCode } from "@/lib/server/briefs";
import { db } from "@/lib/server/db";
import { ProjectError, applyAction, projectExists, projectView, resetClientPassword, takeBrief } from "@/lib/server/projects";

export async function GET(request: Request) {
  if (!(await currentAdmin())) return json({ ok: false, error: "unauthorized" }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  const project = Number.isInteger(id) ? projectView(id) : null;
  return project ? json({ ok: true, project }) : json({ ok: false, error: "not_found", message: "Проект не найден" }, 404);
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const admin = await currentAdmin();
  if (!admin) return json({ ok: false, error: "unauthorized" }, 401);
  const body = await readJson(request);
  if (!body) return json({ ok: false, error: "bad_json" }, 400);

  try {
    if (body.action === "take") {
      const code = typeof body.code === "string" ? normalizeCode(body.code) : null;
      if (!code) return json({ ok: false, error: "bad_code", message: "Неверный номер брифа" }, 400);
      const res = await takeBrief(code);
      logAdmin(admin.login, "take", res.projectId, code);
      return json({ ok: true, ...res, project: projectView(res.projectId) });
    }
    const id = Number(body.id);
    if (!Number.isInteger(id) || !projectExists(id)) return json({ ok: false, error: "not_found", message: "Проект не найден" }, 404);
    if (body.action === "resetPassword") {
      const res = await resetClientPassword(id);
      logAdmin(admin.login, "resetPassword", id);
      return json({ ok: true, ...res, project: projectView(id) });
    }
    const detail = logDetail(id, body);
    applyAction(id, admin.login, body);
    logAdmin(admin.login, String(body.action).slice(0, 40), id, detail);
    return json({ ok: true, project: projectView(id) });
  } catch (e) {
    if (e instanceof ProjectError) return json({ ok: false, error: "rejected", message: e.message }, 400);
    console.error("[admin/project]", e);
    return json({ ok: false, error: "server", message: "Ошибка сервера" }, 500);
  }
}

/** Короткое описание действия для журнала: название этапа, текст задачи или комментария, адрес сайта. */
function logDetail(projectId: number, body: Record<string, unknown>): string {
  const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 120) : "");
  const d = db();
  const row = (table: string, id: unknown, col: string) =>
    typeof id === "number" ? d.prepare(`SELECT ${col} AS v FROM ${table} WHERE id = ? AND project_id = ?`).get(id, projectId)?.v : undefined;
  switch (body.action) {
    case "setStage":
    case "toggleStage":
      return String(row("stages", body.stageId, "title") ?? "");
    case "toggleTask":
    case "deleteTask":
      return String(row("tasks", body.itemId, "title") ?? "");
    case "toggleRequirement":
    case "deleteRequirement":
      return String(row("requirements", body.itemId, "text") ?? "").slice(0, 120);
    case "deleteComment":
      return String(row("comments", body.itemId, "text") ?? "").slice(0, 120);
    case "addTask":
    case "rename":
      return text(body.title);
    case "addRequirement":
    case "addComment":
      return text(body.text);
    case "deliver":
    case "setSiteUrl":
      return text(body.siteUrl);
    default:
      return "";
  }
}
