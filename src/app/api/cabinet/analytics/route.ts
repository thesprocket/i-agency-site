/** Аналитика сайта клиента: доступна только владельцу кабинета и только после сдачи сайта. */
import { currentClient, json } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { parseRange, stats } from "@/lib/server/analytics";

export async function GET(request: Request) {
  const client = await currentClient();
  if (!client) return json({ ok: false, error: "unauthorized" }, 401);
  const p = db().prepare("SELECT status FROM projects WHERE id = ?").get(client.projectId);
  if (!p || p.status !== "delivered") return json({ ok: false, error: "forbidden", message: "Аналитика появится после сдачи сайта" }, 403);
  return json({ ok: true, stats: stats(client.projectId, parseRange(new URL(request.url))) });
}
