/**
 * Кабинет клиента: только свой проект и только на чтение.
 * Пока проект в работе — этапы, прогресс, требования и комментарии (без внутренних).
 * После сдачи отслеживание работы скрыто: остаются название, дата сдачи и адрес сайта, дальше — аналитика.
 */
import { currentClient, json } from "@/lib/server/auth";
import { projectView } from "@/lib/server/projects";

export async function GET() {
  const client = await currentClient();
  if (!client) return json({ ok: false, error: "unauthorized" }, 401);
  const p = projectView(client.projectId, true);
  if (!p) return json({ ok: false, error: "not_found" }, 404);
  if (p.status === "delivered") {
    return json({
      ok: true,
      login: client.login,
      project: { ...p, stages: [], requirements: [], comments: [] },
    });
  }
  return json({ ok: true, login: client.login, project: p });
}
