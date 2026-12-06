import { currentAdmin, endSession, json, logAdmin, sameOrigin } from "@/lib/server/auth";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const admin = await currentAdmin();
  await endSession("admin");
  if (admin) logAdmin(admin.login, "logout");
  return json({ ok: true });
}
