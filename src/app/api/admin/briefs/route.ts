/** Брифы для админки: последние или поиск по номеру (?q=BR-0001). Только для вошедших админов. */
import { currentAdmin, json } from "@/lib/server/auth";
import { findBrief, normalizeCode, recentBriefs } from "@/lib/server/briefs";
import { listProjects } from "@/lib/server/projects";

export async function GET(request: Request) {
  if (!(await currentAdmin())) return json({ ok: false, error: "unauthorized" }, 401);
  const q = new URL(request.url).searchParams.get("q");
  if (q != null) {
    const code = normalizeCode(q);
    const brief = code ? findBrief(code) : null;
    return brief ? json({ ok: true, brief }) : json({ ok: false, error: "not_found", message: "Бриф с таким номером не найден" }, 404);
  }
  return json({ ok: true, briefs: recentBriefs(50), projects: listProjects() });
}
