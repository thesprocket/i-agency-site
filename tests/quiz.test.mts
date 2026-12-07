/**
 * Тесты квиза: npm test. Брифы в базе хранят номера вариантов, поэтому прежние номера не должны съехать.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { QUIZ, briefRequirements, briefSummary, briefText, optionOrder, validateAnswers, type QuizAnswer } from "../src/lib/quiz";

const type = QUIZ.find((q) => q.id === "type")!;

test("прежние варианты первого вопроса остались на своих номерах", () => {
  assert.deepEqual(type.options!.slice(0, 6), [
    "Лендинг",
    "Корпоративный сайт",
    "Интернет-магазин",
    "3D-промо или интерактив",
    "Редизайн текущего сайта",
    "Пока не знаю — подскажите",
  ]);
});

test("порядок показа — перестановка всех вариантов, «Пока не знаю» последним", () => {
  for (const q of QUIZ) {
    if (q.kind === "text") continue;
    const order = optionOrder(q);
    assert.deepEqual([...order].sort((a, b) => a - b), q.options!.map((_, i) => i), q.id);
  }
  const order = optionOrder(type);
  assert.equal(type.options![order[order.length - 1]], "Пока не знаю — подскажите");
});

const base = (first: number): QuizAnswer[] => QUIZ.map((q, i) => (q.kind === "text" ? "" : i === 0 ? [first] : [0]));

test("старый бриф (Интернет-магазин) читается как раньше", () => {
  const a = validateAnswers(base(2))!;
  assert.ok(a);
  assert.match(briefSummary(a), /^Интернет-магазин · /);
  assert.ok(briefRequirements(a).includes("Задача: Интернет-магазин"));
});

test("новый вариант принимается сервером и попадает в сводку и в Telegram-текст", () => {
  const a = validateAnswers(base(6))!;
  assert.ok(a);
  assert.match(briefSummary(a), /^Telegram-бот или Mini App · /);
  assert.match(briefText(a, "BR-0007"), /Что вам нужно\? Telegram-бот или Mini App/);
  assert.equal(validateAnswers(base(10)), null);
});
