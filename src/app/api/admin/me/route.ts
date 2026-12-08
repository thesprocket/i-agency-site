import { adminSession, json } from "@/lib/server/auth";

/** Кто вошёл. setup: true — пароль верный, но 2FA ещё не подключена (доступно только подключение). */
export async function GET() {
  const a = await adminSession();
  if (!a) return json({ ok: false, error: "unauthorized" }, 401);
  return json({ ok: true, login: a.login, setup: a.stage !== "full" });
}
