import { currentAdmin, json } from "@/lib/server/auth";

export async function GET() {
  const admin = await currentAdmin();
  return admin ? json({ ok: true, login: admin.login }) : json({ ok: false, error: "unauthorized" }, 401);
}
