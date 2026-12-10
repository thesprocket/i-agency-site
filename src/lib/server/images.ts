/**
 * Фото к отзывам: проверка, обработка и хранение (10 декабря 2026, docs/portal.md).
 *
 *  - Тип файла определяется по содержимому (сигнатура), а не по расширению и не по Content-Type.
 *    Принимаем JPEG, PNG и WEBP. HEIC с iPhone sharp из npm не читает: Safari перекодирует его в JPEG ещё в браузере
 *    (PhotoPicker); если HEIC всё же дошёл до сервера — понятная ошибка.
 *  - sharp поворачивает кадр по EXIF и сохраняет WEBP без метаданных: EXIF, геоданные, XMP, ICC не переносятся
 *    (sharp не копирует метаданные, пока не попросить keepMetadata/withMetadata).
 *  - Две копии: до 1600 px по длинной стороне и квадратная миниатюра 480 px. Имена случайные.
 *  - Одновременно обрабатывается одно фото: на сервере 2 ГБ памяти. Картинки больше 40 Мп не открываются.
 *  - Хранятся в data/uploads/reviews рядом с базой (UPLOADS_DIR меняет путь), в git не попадают, отдаются через
 *    /api/reviews/photo/<имя> с проверкой прав.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Metadata, type OutputInfo } from "sharp";

sharp.concurrency(1);
sharp.cache(false);

export const MAX_PIXELS = 40_000_000;
const FULL = 1600;
const THUMB = 480;

export class ImageError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Папка с фото отзывов. По умолчанию рядом с базой — так и тесты на временной базе не трогают настоящие файлы. */
export function uploadsDir(): string {
  const base = process.env.UPLOADS_DIR || path.join(path.dirname(process.env.DATABASE_PATH || path.join(process.cwd(), "data", "iagency.db")), "uploads");
  const dir = path.join(base, "reviews");
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Имя файла, которое мы сами выдали: 32 шестнадцатеричных символа, «-t» у миниатюры, .webp. */
export const FILE_RE = /^[a-f0-9]{32}(-t)?\.webp$/;

export type Sniffed = "jpeg" | "png" | "webp" | "heic" | null;

/** Тип по первым байтам файла. */
export function sniff(buf: Buffer): Sniffed {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (buf.toString("latin1", 4, 8) === "ftyp" && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(buf.toString("latin1", 8, 12))) return "heic";
  return null;
}

let busy: Promise<unknown> = Promise.resolve();
/** Очередь: фото обрабатываются по одному. */
function queued<T>(fn: () => Promise<T>): Promise<T> {
  const run = busy.then(fn, fn);
  busy = run.catch(() => {});
  return run;
}

export type SavedImage = { file: string; thumb: string; width: number; height: number };

/** Проверить, обработать и сохранить фото. Бросает ImageError с понятным сообщением. */
export function saveReviewPhoto(buf: Buffer): Promise<SavedImage> {
  const kind = sniff(buf);
  if (kind === "heic") throw new ImageError("Фото в формате HEIC не удалось перевести в JPEG. Сохраните его как JPEG или сделайте скриншот и загрузите снова", 415);
  if (!kind) throw new ImageError("Это не изображение JPEG, PNG или WEBP", 415);

  return queued(async () => {
    let meta: Metadata;
    try {
      meta = await sharp(buf, { limitInputPixels: MAX_PIXELS }).metadata();
    } catch {
      throw new ImageError("Файл повреждён или не открывается как изображение");
    }
    if (meta.format !== kind) throw new ImageError("Содержимое файла не совпадает с его типом");
    if (!meta.width || !meta.height) throw new ImageError("Не удалось определить размер изображения");
    if (meta.width * meta.height > MAX_PIXELS) throw new ImageError("Слишком большое изображение: не больше 40 мегапикселей");
    if (Math.min(meta.width, meta.height) < 64) throw new ImageError("Слишком маленькое изображение: нужно хотя бы 64 px по каждой стороне");

    const opts = { limitInputPixels: MAX_PIXELS, failOn: "error" as const, pages: 1 };
    let full: { data: Buffer; info: OutputInfo };
    let thumb: Buffer;
    try {
      full = await sharp(buf, opts)
        .rotate()
        .resize({ width: FULL, height: FULL, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      thumb = await sharp(buf, opts)
        .rotate()
        .resize({ width: THUMB, height: THUMB, fit: "cover", position: "attention" })
        .webp({ quality: 74, effort: 4 })
        .toBuffer();
    } catch {
      throw new ImageError("Не удалось обработать изображение");
    }

    const name = randomBytes(16).toString("hex");
    const dir = uploadsDir();
    const file = `${name}.webp`;
    const thumbFile = `${name}-t.webp`;
    await writeFile(path.join(dir, file), full.data, { flag: "wx" });
    await writeFile(path.join(dir, thumbFile), thumb, { flag: "wx" });
    return { file, thumb: thumbFile, width: full.info.width, height: full.info.height };
  });
}

/** Удалить файлы фото (уже удалённые из базы). */
export function removeFiles(names: string[]) {
  const dir = uploadsDir();
  for (const n of names) if (FILE_RE.test(n)) rmSync(path.join(dir, n), { force: true });
}
