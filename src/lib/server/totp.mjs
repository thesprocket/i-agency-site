/**
 * Одноразовые коды для двухфакторного входа админов — TOTP (RFC 6238: HMAC-SHA1, 6 цифр, шаг 30 с).
 * Совместимо с Яндекс Ключом, Google Authenticator, 1Password и любым приложением с «вводом ключа вручную».
 * Только node:crypto, без внешних пакетов. Обычный JavaScript-модуль: им пользуются и сайт, и scripts/admin.mjs.
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const STEP_MS = 30_000;

export function base32(buf) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of buf) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(s) {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Новый ключ: 20 случайных байт (160 бит, как советует RFC 4226), в base32 — 32 символа. */
export const newSecret = () => base32(randomBytes(20));

/** Код для шага step (номер 30-секундного интервала от начала эпохи). */
export function codeAt(secretB32, step) {
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", fromBase32(secretB32)).update(c).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/**
 * Проверить код. Принимаются текущий шаг и соседние (часы телефона могут расходиться на ±30 с),
 * но только шаги новее lastStep — один и тот же код дважды не пройдёт.
 * Возвращает номер принятого шага или 0.
 */
export function verifyCode(secretB32, code, lastStep = 0, nowMs = Date.now()) {
  const digits = String(code ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(digits)) return 0;
  const cur = Math.floor(nowMs / STEP_MS);
  for (const step of [cur - 1, cur, cur + 1]) {
    if (step <= lastStep) continue;
    const want = Buffer.from(codeAt(secretB32, step));
    if (timingSafeEqual(want, Buffer.from(digits))) return step;
  }
  return 0;
}

/** Ссылка для приложения: на телефоне открывает добавление аккаунта. */
export const otpauthUri = (login, secretB32) =>
  `otpauth://totp/${encodeURIComponent(`I-agency:${login}`)}?secret=${secretB32}&issuer=I-agency&algorithm=SHA1&digits=6&period=30`;

/** Резервные коды: 10 символов без похожих букв, вида abcde-fghjk. Хранятся только SHA-256 (энтропия ~55 бит). */
const ABC = "abcdefghijkmnpqrstuvwxyz23456789";
export function newRecoveryCodes(n = 8) {
  return Array.from({ length: n }, () => {
    let s = "";
    for (let i = 0; i < 10; i++) s += ABC[randomInt(ABC.length)];
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
}
export const normalizeRecovery = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const recoveryHash = (s) => createHash("sha256").update(normalizeRecovery(s)).digest("hex");
