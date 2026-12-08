/**
 * Двухфакторный вход админа (8 декабря 2026).
 *  GET                         — подключена ли 2FA и сколько осталось резервных кодов
 *  POST { action: "start" }    — выдать новый ключ (пока не подтверждён кодом, не действует)
 *  POST { action: "confirm", code } — подтвердить ключ кодом из приложения → 8 резервных кодов (показываются один раз)
 *  POST { action: "recovery", code } — новые резервные коды взамен старых (нужен текущий код из приложения)
 * Отключить 2FA через сайт нельзя: только `npm run admin -- 2fa-reset <логин>` на сервере.
 */
import { adminSession, json, logAdmin, promoteAdminSession, readJson, sameOrigin } from "@/lib/server/auth";
import { db, now } from "@/lib/server/db";
import { rateHit } from "@/lib/server/guard";
import { newRecoveryCodes, newSecret, otpauthUri, recoveryHash, verifyCode } from "@/lib/server/totp.mjs";

function status(adminId: number) {
  const d = db();
  const row = d.prepare("SELECT totp_secret FROM admins WHERE id = ?").get(adminId);
  const left = d.prepare("SELECT COUNT(*) AS n FROM admin_recovery WHERE admin_id = ? AND used_at IS NULL").get(adminId);
  return { on: Boolean(row?.totp_secret), recoveryLeft: Number(left?.n ?? 0) };
}

function saveRecovery(adminId: number): string[] {
  const d = db();
  const codes = newRecoveryCodes();
  d.prepare("DELETE FROM admin_recovery WHERE admin_id = ?").run(adminId);
  const ins = d.prepare("INSERT INTO admin_recovery (admin_id, code_hash) VALUES (?, ?)");
  for (const c of codes) ins.run(adminId, recoveryHash(c));
  return codes;
}

export async function GET() {
  const a = await adminSession();
  if (!a) return json({ ok: false, error: "unauthorized" }, 401);
  return json({ ok: true, ...status(a.id) });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, error: "forbidden" }, 403);
  const a = await adminSession();
  if (!a) return json({ ok: false, error: "unauthorized" }, 401);
  const body = await readJson(request, 4 * 1024);
  if (!body) return json({ ok: false, error: "bad_body" }, 400);
  // Подбор кода: не больше 10 попыток за 15 минут на админа
  const wait = rateHit([{ key: `2fa:${a.id}`, limit: 10, windowMs: 15 * 60_000 }]);
  if (wait > 0) return json({ ok: false, error: "locked", retryAfter: wait }, 429, { "Retry-After": String(wait) });

  const d = db();
  const row = d.prepare("SELECT totp_secret, totp_pending, totp_step FROM admins WHERE id = ?").get(a.id);
  if (!row) return json({ ok: false, error: "unauthorized" }, 401);

  switch (body.action) {
    case "start": {
      if (row.totp_secret) return json({ ok: false, error: "already_on" }, 409);
      const secret = newSecret();
      d.prepare("UPDATE admins SET totp_pending = ? WHERE id = ?").run(secret, a.id);
      return json({ ok: true, secret, uri: otpauthUri(a.login, secret) });
    }
    case "confirm": {
      if (row.totp_secret) return json({ ok: false, error: "already_on" }, 409);
      if (!row.totp_pending) return json({ ok: false, error: "no_pending" }, 409);
      const step = verifyCode(String(row.totp_pending), body.code, 0);
      if (!step) return json({ ok: false, error: "bad_code" }, 401);
      d.prepare("UPDATE admins SET totp_secret = totp_pending, totp_pending = NULL, totp_step = ? WHERE id = ?").run(step, a.id);
      const codes = saveRecovery(a.id);
      // Прочие сессии этого админа (открытые до подключения) закрываем, текущая становится полноценной
      d.prepare("DELETE FROM sessions WHERE kind = 'admin' AND user_id = ? AND token_hash != ?").run(a.id, a.tokenHash);
      await promoteAdminSession(a.tokenHash);
      logAdmin(a.login, "2faOn");
      return json({ ok: true, codes });
    }
    case "recovery": {
      if (a.stage !== "full" || !row.totp_secret) return json({ ok: false, error: "forbidden" }, 403);
      const step = verifyCode(String(row.totp_secret), body.code, Number(row.totp_step));
      if (!step) return json({ ok: false, error: "bad_code" }, 401);
      d.prepare("UPDATE admins SET totp_step = ? WHERE id = ?").run(step, a.id);
      const codes = saveRecovery(a.id);
      logAdmin(a.login, "2faRecovery");
      return json({ ok: true, codes, at: now() });
    }
    default:
      return json({ ok: false, error: "bad_action" }, 400);
  }
}
