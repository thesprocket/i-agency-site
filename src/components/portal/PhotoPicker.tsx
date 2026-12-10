"use client";

import { useEffect, useRef, useState } from "react";
import { REVIEW_PHOTOS_MAX, REVIEW_PHOTO_ACCEPT, REVIEW_PHOTO_MAX_BYTES, type ReviewPhoto } from "@/lib/reviews";

/**
 * Фото к отзыву: перетаскивание или выбор (на телефоне — галерея или камера), превью, прогресс, удаление до отправки.
 * Каждый файл уходит отдельным запросом (тело = байты файла), поэтому прогресс честный. Сервер сам проверяет тип,
 * стирает EXIF и геоданные и сжимает. HEIC (iPhone): Safari умеет его открыть — перекодируем в JPEG прямо в браузере;
 * если браузер не умеет — понятная ошибка. Обычно iPhone сам отдаёт JPEG при выборе из галереи.
 */
export type PickedPhoto = {
  key: string;
  /** Уже прикреплено к сохранённому отзыву (при правке): удаляется при сохранении, а не сразу. */
  attached: boolean;
  status: "queued" | "uploading" | "done" | "error";
  progress: number;
  preview: string;
  photo?: ReviewPhoto;
  error?: string;
  file?: File;
};

const ENDPOINT = "/api/cabinet/reviews/photo";
const MB = 1024 * 1024;
const isHeic = (f: File) => /heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);
const OK_TYPES = /^image\/(jpeg|png|webp)$/;

/** Больше этого размера фото уменьшается в браузере перед отправкой: загрузка с телефона быстрее, сервер всё равно сжимает до 1600 px. */
const SHRINK_BYTES = 1.5 * MB;
const MAX_SIDE = 2560;

/**
 * Перекодировать в JPEG средствами браузера: HEIC (умеет Safari) и большие фото (до 2560 px по длинной стороне).
 * Поворот по EXIF учитывается, сами метаданные в новый файл не попадают. null — браузер не смог открыть файл.
 */
async function toJpeg(file: File): Promise<File | null> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff"; // прозрачный PNG в JPEG — на белом, а не на чёрном
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.88));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : null;
  } catch {
    return null;
  }
}

function upload(file: File, onProgress: (p: number) => void): Promise<ReviewPhoto> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", ENDPOINT);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data: { photo?: ReviewPhoto; message?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status === 200 && data.photo) resolve(data.photo);
      else if (xhr.status === 413) reject(new Error("Файл больше 10 МБ"));
      else if (xhr.status === 401) reject(new Error("Сессия истекла — войдите снова"));
      else reject(new Error(data.message || `Не удалось загрузить (ошибка ${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Нет соединения. Попробуйте ещё раз"));
    xhr.send(file);
  });
}

export default function PhotoPicker({ items, setItems }: { items: PickedPhoto[]; setItems: React.Dispatch<React.SetStateAction<PickedPhoto[]>> }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const busy = useRef(false);

  const patch = (key: string, p: Partial<PickedPhoto>) => setItems((list) => list.map((it) => (it.key === key ? { ...it, ...p } : it)));

  // Очередь: файлы загружаются по одному (сервер тоже обрабатывает по одному).
  useEffect(() => {
    if (busy.current) return;
    const next = items.find((it) => it.status === "queued");
    if (!next?.file) return;
    busy.current = true;
    const run = async () => {
      setItems((list) => list.map((it) => (it.key === next.key ? { ...it, status: "uploading", progress: 0 } : it)));
      try {
        let file = next.file!;
        if (isHeic(file)) {
          const jpeg = await toJpeg(file);
          if (!jpeg) throw new Error("Браузер не смог открыть HEIC. Сохраните фото как JPEG или сделайте скриншот");
          file = jpeg;
        } else if (file.size > SHRINK_BYTES) {
          // Не получилось уменьшить — отправляем как есть (до 10 МБ сервер примет).
          const jpeg = await toJpeg(file);
          if (jpeg && jpeg.size < file.size) file = jpeg;
        }
        const photo = await upload(file, (p) => patch(next.key, { progress: p }));
        patch(next.key, { status: "done", progress: 1, photo, file: undefined });
      } catch (e) {
        patch(next.key, { status: "error", error: (e as Error).message, file: undefined });
      } finally {
        busy.current = false;
      }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- очередь двигается от изменения списка
  }, [items]);

  // Превью из blob: освобождаем, когда файл убран из списка.
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const live = new Set(items.map((it) => it.preview));
    for (const u of urls.current) {
      if (live.has(u)) continue;
      URL.revokeObjectURL(u);
      urls.current.delete(u);
    }
  }, [items]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const add = (files: FileList | File[]) => {
    const list = Array.from(files);
    const free = REVIEW_PHOTOS_MAX - items.filter((it) => it.status !== "error").length;
    const problems: string[] = [];
    const accepted: PickedPhoto[] = [];
    for (const f of list) {
      if (accepted.length >= free) {
        problems.push(`Не больше ${REVIEW_PHOTOS_MAX} фото — лишние не добавлены`);
        break;
      }
      if (!OK_TYPES.test(f.type) && !isHeic(f)) {
        problems.push(`«${f.name}»: подходят JPG, PNG, WEBP или HEIC`);
        continue;
      }
      if (f.size > REVIEW_PHOTO_MAX_BYTES) {
        problems.push(`«${f.name}»: ${(f.size / MB).toFixed(1).replace(".", ",")} МБ — больше 10 МБ`);
        continue;
      }
      const preview = isHeic(f) ? "" : URL.createObjectURL(f);
      if (preview) urls.current.add(preview);
      accepted.push({ key: `${Date.now()}-${Math.random()}`, attached: false, status: "queued", progress: 0, preview, file: f });
    }
    setNote(problems.length ? problems.join(". ") : null);
    if (accepted.length) setItems((prev) => [...prev, ...accepted]);
  };

  const remove = async (it: PickedPhoto) => {
    setItems((list) => list.filter((x) => x.key !== it.key));
    // Загруженное, но ещё не прикреплённое к отзыву фото удаляем с сервера сразу.
    if (!it.attached && it.photo)
      await fetch("/api/cabinet/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deletePhoto", id: it.photo.id }),
      }).catch(() => {});
  };

  const count = items.filter((it) => it.status !== "error").length;
  return (
    <div>
      <div
        className={`dropzone ${drag ? "is-drag" : ""}`}
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
      >
        <p className="text-[15px]">
          Перетащите фото сюда или{" "}
          <button type="button" className="link-u" onClick={() => input.current?.click()} disabled={count >= REVIEW_PHOTOS_MAX}>
            выберите файлы
          </button>
        </p>
        <p className="muted mt-2 text-[13px] leading-relaxed">
          До {REVIEW_PHOTOS_MAX} фото, JPG, PNG, WEBP или HEIC, до 10 МБ каждое. Лучше всего — скриншоты сайта. Не загружайте фото людей и документов.
          Данные о месте съёмки и камере мы удаляем.
        </p>
        <input
          ref={input}
          type="file"
          accept={REVIEW_PHOTO_ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            if (e.target.files) add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {note && (
        <p className="form-error mt-3" role="alert">
          {note}
        </p>
      )}
      {items.length > 0 && (
        <ul className="photo-tiles mt-4" aria-label="Выбранные фото">
          {items.map((it, i) => (
            <li key={it.key} className={`photo-tile is-${it.status}`}>
              {it.photo || it.preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- превью файла или миниатюра из нашего API
                <img src={it.photo?.thumb ?? it.preview} alt={`Фото ${i + 1}`} />
              ) : (
                <span className="photo-tile-ph font-mono">HEIC</span>
              )}
              {(it.status === "uploading" || it.status === "queued") && (
                <span className="photo-tile-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(it.progress * 100)} aria-label={`Загрузка фото ${i + 1}`}>
                  <span style={{ transform: `scaleX(${it.progress})` }} />
                </span>
              )}
              {it.status === "error" && <span className="photo-tile-err">{it.error}</span>}
              <button type="button" className="photo-tile-del" aria-label={`Удалить фото ${i + 1}`} onClick={() => remove(it)}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
