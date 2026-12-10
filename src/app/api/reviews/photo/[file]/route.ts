/**
 * Фото отзывов. Фото опубликованного отзыва видны всем; остальные — только автору отзыва и команде.
 * Имя файла проверяется по шаблону (случайное имя, которое выдал сервер), путь собирается только из него.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { currentAdmin, currentClient } from "@/lib/server/auth";
import { FILE_RE, uploadsDir } from "@/lib/server/images";
import { photoAccess } from "@/lib/server/reviews";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  if (!FILE_RE.test(file)) return notFound();
  const access = photoAccess(file);
  if (!access) return notFound();
  if (!access.published) {
    const client = await currentClient();
    if (!(client && client.id === access.clientId) && !(await currentAdmin())) return notFound();
  }
  let data: Buffer;
  try {
    data = await readFile(path.join(uploadsDir(), file));
  } catch {
    return notFound();
  }
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(data.length),
      // Опубликованное фото можно кешировать (имя случайное и не меняется); неопубликованное — нет.
      "Cache-Control": access.published ? "public, max-age=86400" : "private, no-store",
      "Content-Disposition": "inline",
    },
  });
}
