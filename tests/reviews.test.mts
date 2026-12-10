/**
 * Тесты отзывов: npm test. Временная база и временная папка фото, в Telegram ничего не шлют.
 * Проверяют: отзыв с фото, стирание EXIF/геоданных, подмену типа файла, права клиента, модерацию
 * и то, что на сайте видны только одобренные отзывы. Права админа и CSRF на уровне API — в npm run security.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import sharp from "sharp";

const dir = mkdtempSync(path.join(os.tmpdir(), "ia-reviews-test-"));
process.env.DATABASE_PATH = path.join(dir, "test.db");
delete process.env.UPLOADS_DIR;
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.TELEGRAM_CHAT_ID;

const { db } = await import("../src/lib/server/db");
const reviews = await import("../src/lib/server/reviews");
const images = await import("../src/lib/server/images");
const { cleanText, reviewProblem } = await import("../src/lib/reviews");

after(() => {
  db().close();
  rmSync(dir, { recursive: true, force: true });
});

let n = 0;
/** Проект с клиентом. delivered — сайт сдан. */
function client(title: string, delivered = true) {
  n++;
  const d = db();
  const b = Number(d.prepare("INSERT INTO briefs (code, answers, created_at) VALUES (?, '[]', ?)").run(`BR-${2000 + n}`, Date.now()).lastInsertRowid);
  const p = Number(
    d.prepare("INSERT INTO projects (brief_id, title, status, created_at) VALUES (?, ?, ?, ?)").run(b, title, delivered ? "delivered" : "active", Date.now()).lastInsertRowid,
  );
  const c = Number(d.prepare("INSERT INTO clients (project_id, login, pass_hash, created_at) VALUES (?, ?, 'x', ?)").run(p, `rclient${n}`, Date.now()).lastInsertRowid);
  return { id: c, projectId: p };
}

/** JPEG 800×600 с EXIF: камера, дата и GPS-координаты. */
async function jpegWithGps(): Promise<Buffer> {
  return sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 200, g: 80, b: 40 } } })
    .jpeg()
    .withExif({
      IFD0: { Make: "TestCam", Model: "Secret Model" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "55/1 45/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "37/1 37/1 0/1" },
    })
    .toBuffer();
}
const png = () => sharp({ create: { width: 300, height: 200, channels: 4, background: "#fff" } }).png().toBuffer();
const files = () => readdirSync(images.uploadsDir()).sort();
const fileOf = (url: string) => path.join(images.uploadsDir(), url.split("/").pop()!);
const body = (rating: number, text: string, photos: number[] = []) => ({ rating, text, photos });
const TEXT = "Сделали сайт быстро и красиво, всё как договаривались.";

test("до сдачи сайта отзыв и фото не принимаются", async () => {
  const c = client("Проект в работе", false);
  await assert.rejects(reviews.uploadPhoto(c, await png()), (e: Error & { status?: number }) => e.status === 403);
  await assert.rejects(reviews.saveReview(c, body(5, TEXT), "create"), (e: Error & { status?: number }) => e.status === 403);
});

test("проверка текста и оценки", () => {
  assert.equal(reviewProblem(0, TEXT), "Поставьте оценку от 1 до 5 звёзд");
  assert.equal(reviewProblem(6, TEXT), "Поставьте оценку от 1 до 5 звёзд");
  assert.equal(reviewProblem(4.5, TEXT), "Поставьте оценку от 1 до 5 звёзд");
  assert.match(reviewProblem(5, "коротко") ?? "", /не короче 20/);
  assert.match(reviewProblem(5, "а".repeat(2001)) ?? "", /не длиннее 2000/);
  assert.equal(reviewProblem(5, "а".repeat(2000)), null);
  // Управляющие символы и «переворот текста» вырезаются, лишние пустые строки схлопываются.
  assert.equal(cleanText("  Привет‮\u0000 мир\r\n\r\n\r\n\r\nещё  ", 100), "Привет мир\n\nещё");
});

test("фото: тип по содержимому, EXIF и геоданные стираются, имена случайные", async () => {
  const c = client("Сайт кофейни");
  const src = await jpegWithGps();
  const before = await sharp(src).metadata();
  assert.ok(before.exif?.includes(Buffer.from("Secret Model")), "у исходника есть EXIF с камерой");
  assert.ok(before.exif && before.exif.length > 100, "и с блоком GPS");

  const photo = await reviews.uploadPhoto(c, src);
  assert.match(photo.src, /^\/api\/reviews\/photo\/[a-f0-9]{32}\.webp$/);
  assert.match(photo.thumb, /^\/api\/reviews\/photo\/[a-f0-9]{32}-t\.webp$/);
  for (const f of [photo.src, photo.thumb]) {
    const meta = await sharp(fileOf(f)).metadata();
    assert.equal(meta.format, "webp");
    assert.equal(meta.exif, undefined, "EXIF удалён");
    assert.equal(meta.xmp, undefined, "XMP удалён");
  }
  assert.deepEqual([photo.width, photo.height], [800, 600]);
  const thumbMeta = await sharp(fileOf(photo.thumb)).metadata();
  assert.deepEqual([thumbMeta.width, thumbMeta.height], [480, 480]);

  // Текст с расширением .jpg — не картинка.
  await assert.rejects(reviews.uploadPhoto(c, Buffer.from("<script>alert(1)</script>".repeat(10))), (e: Error & { status?: number }) => e.status === 415);
  // HTML, замаскированный под PNG только первыми байтами, sharp не откроет.
  const fakePng = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("<html>".repeat(20))]);
  await assert.rejects(reviews.uploadPhoto(c, fakePng), /повреждён|не открывается/);
  // HEIC с iPhone — понятная ошибка.
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypheic"), Buffer.alloc(32)]);
  await assert.rejects(reviews.uploadPhoto(c, heic), /HEIC/);

  reviews.deletePhoto(c, photo.id);
  assert.ok(!existsSync(fileOf(photo.src)) && !existsSync(fileOf(photo.thumb)), "файлы удалены");
});

test("не больше 10 фото", async () => {
  const c = client("Много фото");
  const img = await png();
  for (let i = 0; i < 10; i++) await reviews.uploadPhoto(c, img);
  await assert.rejects(reviews.uploadPhoto(c, img), /Не больше 10/);
  const ids = reviews.pendingPhotos(c.id).map((p) => p.id);
  await assert.rejects(reviews.saveReview(c, body(5, TEXT, [...ids, ids[0]]), "create"), /повторяется/);
  for (const id of ids) reviews.deletePhoto(c, id);
});

test("отзыв с фото: модерация, публикация, правка и удаление", async () => {
  const c = client("Интернет-магазин DASEIN");
  const other = client("Чужой проект");
  const p1 = await reviews.uploadPhoto(c, await png());
  const p2 = await reviews.uploadPhoto(c, await jpegWithGps());
  const foreign = await reviews.uploadPhoto(other, await png());

  // Чужое фото прикрепить нельзя.
  await assert.rejects(reviews.saveReview(c, body(5, TEXT, [p1.id, foreign.id]), "create"), (e: Error & { status?: number }) => e.status === 404);

  const r = await reviews.saveReview(c, body(5, TEXT, [p2.id, p1.id]), "create");
  assert.equal(r.status, "pending");
  assert.equal(r.author, "Интернет-магазин DASEIN", "подпись — название проекта");
  assert.deepEqual(r.photos.map((p) => p.id), [p2.id, p1.id], "порядок фото сохранён");
  assert.equal(reviews.pendingPhotos(c.id).length, 0);

  // Один отзыв на проект.
  await assert.rejects(reviews.saveReview(c, body(4, TEXT), "create"), (e: Error & { status?: number }) => e.status === 409);
  // На модерации: на сайте не виден, фото закрыты.
  assert.equal(reviews.publicReviews().summary.count, 0);
  assert.equal(reviews.photoAccess(p1.src.split("/").pop()!)?.published, false);
  assert.equal(reviews.photoAccess(p1.src.split("/").pop()!)?.clientId, c.id);

  // Чужой клиент не видит и не удаляет этот отзыв.
  assert.equal(reviews.myReview(other), null);
  assert.throws(() => reviews.deleteMyReview(other), /не найден/);
  await assert.rejects(reviews.saveReview(other, body(1, TEXT), "update"), (e: Error & { status?: number }) => e.status === 404);

  // Одобрили — опубликован, клиент видит отметку один раз.
  reviews.moderate({ action: "approve", id: r.id });
  const pub = reviews.publicReviews();
  assert.equal(pub.summary.count, 1);
  assert.equal(pub.summary.average, 5);
  assert.deepEqual(pub.summary.dist, [0, 0, 0, 0, 1]);
  assert.equal(pub.items[0].author, "Интернет-магазин DASEIN");
  assert.equal(pub.items[0].photos.length, 2);
  assert.ok(!("clientLogin" in pub.items[0]) && !("status" in pub.items[0]), "в публичном ответе нет лишнего");
  assert.equal(reviews.photoAccess(p1.thumb.split("/").pop()!)?.published, true);
  assert.equal(reviews.myReview(c, true)?.statusChanged, true);
  assert.equal(reviews.myReview(c)?.statusChanged, false);

  // Ответ компании.
  reviews.moderate({ action: "reply", id: r.id, reply: "Спасибо!" });
  assert.equal(reviews.publicReviews().items[0].reply, "Спасибо!");

  // Правка: снова на модерации и пропадает с сайта; убранное фото удаляется с диска.
  const edited = await reviews.saveReview(c, body(4, TEXT + " Дополню отзыв.", [p1.id]), "update");
  assert.equal(edited.status, "pending");
  assert.equal(edited.rating, 4);
  assert.equal(reviews.publicReviews().summary.count, 0);
  assert.ok(!existsSync(fileOf(p2.src)), "убранное фото удалено");
  assert.ok(existsSync(fileOf(p1.src)));

  // Отказ — только с причиной; причину видит клиент.
  assert.throws(() => reviews.moderate({ action: "reject", id: r.id, reason: "" }), /причину/);
  reviews.moderate({ action: "reject", id: r.id, reason: "Уберите, пожалуйста, телефон из текста" });
  const rejected = reviews.myReview(c, true)!;
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.rejectReason, "Уберите, пожалуйста, телефон из текста");
  assert.equal(reviews.publicReviews().summary.count, 0);

  // Удаление клиентом: отзыв и файлы пропадают.
  reviews.deleteMyReview(c);
  assert.equal(reviews.myReview(c), null);
  assert.ok(!existsSync(fileOf(p1.src)) && !existsSync(fileOf(p1.thumb)));
  reviews.deletePhoto(other, foreign.id);
});

test("публичный список: только одобренные, сортировка, фильтр «с фото», страницы", async () => {
  const made: { id: number; rating: number }[] = [];
  for (const [rating, withPhoto, approve] of [
    [5, false, true],
    [2, true, true],
    [4, false, true],
    [1, false, false], // на модерации
    [3, false, true],
  ] as const) {
    const c = client(`Проект ${rating}`);
    const ids = withPhoto ? [(await reviews.uploadPhoto(c, await png())).id] : [];
    const r = await reviews.saveReview(c, body(rating, TEXT, ids), "create");
    if (approve) reviews.moderate({ action: "approve", id: r.id });
    made.push({ id: r.id, rating });
  }
  const all = reviews.publicReviews();
  assert.equal(all.summary.count, 4, "отзыв на модерации не считается");
  assert.equal(all.summary.average, (5 + 2 + 4 + 3) / 4);
  assert.ok(!all.items.some((i) => i.rating === 1));
  assert.deepEqual(reviews.publicReviews({ sort: "high" }).items.map((i) => i.rating), [5, 4, 3, 2]);
  assert.deepEqual(reviews.publicReviews({ sort: "low" }).items.map((i) => i.rating), [2, 3, 4, 5]);
  assert.deepEqual(reviews.publicReviews({ withPhotos: true }).items.map((i) => i.rating), [2]);
  const p1 = reviews.publicReviews({ sort: "high", limit: 3 });
  const p2 = reviews.publicReviews({ sort: "high", limit: 3, page: 2 });
  assert.equal(p1.hasMore, true);
  assert.equal(p2.hasMore, false);
  assert.deepEqual(p2.items.map((i) => i.rating), [2]);

  // Подпись правит админ; удаление админом.
  reviews.moderate({ action: "author", id: made[0].id, author: "Кофейня на Садовой" });
  assert.equal(reviews.publicReviews({ sort: "high" }).items[0].author, "Кофейня на Садовой");
  reviews.moderate({ action: "delete", id: made[0].id });
  assert.equal(reviews.publicReviews().summary.count, 3);
  assert.throws(() => reviews.moderate({ action: "approve", id: 999999 }), /не найден/);
  assert.throws(() => reviews.moderate({ action: "hack", id: made[1].id }), /Неизвестное действие/);
});

test("незакреплённые фото удаляются через сутки", async () => {
  const c = client("Брошенная форма");
  const p = await reviews.uploadPhoto(c, await png());
  assert.equal(reviews.purgeOrphanPhotos(Date.now()), 0);
  assert.equal(reviews.purgeOrphanPhotos(Date.now() + 25 * 3600_000), 1);
  assert.ok(!existsSync(fileOf(p.src)));
  assert.equal(reviews.pendingPhotos(c.id).length, 0);
  assert.ok(files().every((f) => images.FILE_RE.test(f)), "в папке только наши файлы");
});
