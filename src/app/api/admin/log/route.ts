/** Журнал действий админов: последние 50 записей (кто, что, в каком проекте, когда). Только для админов. */
import { currentAdmin, json } from "@/lib/server/auth";
import { db } from "@/lib/server/db";

export async function GET() {
  if (!(await currentAdmin())) return json({ ok: false, error: "unauthorized" }, 401);
  const rows = db()
    .prepare(
      `SELECT l.id, l.admin, l.action, l.project_id, l.detail, l.at, p.title AS project_title
       FROM admin_log l LEFT JOIN projects p ON p.id = l.project_id ORDER BY l.id DESC LIMIT 50`,
    )
    .all();
  return json({
    ok: true,
    log: rows.map((r) => ({
      id: Number(r.id),
      admin: String(r.admin),
      action: String(r.action),
      projectId: r.project_id == null ? null : Number(r.project_id),
      projectTitle: r.project_title == null ? null : String(r.project_title),
      detail: String(r.detail),
      at: Number(r.at),
    })),
  });
}
