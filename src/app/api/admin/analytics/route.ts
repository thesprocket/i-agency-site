/** Аналитика любого проекта для админа: ?project=12&days=30 или &from=…&to=… (мс), &tz=смещение в минутах. */
import { currentAdmin, json } from "@/lib/server/auth";
import { parseRange, stats } from "@/lib/server/analytics";
import { projectExists } from "@/lib/server/projects";

export async function GET(request: Request) {
  if (!(await currentAdmin())) return json({ ok: false, error: "unauthorized" }, 401);
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("project"));
  if (!Number.isInteger(id) || !projectExists(id)) return json({ ok: false, error: "not_found" }, 404);
  return json({ ok: true, stats: stats(id, parseRange(url)) });
}
