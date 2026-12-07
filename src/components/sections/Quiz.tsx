"use client";

import gsap from "gsap";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EMAIL, TELEGRAM } from "@/lib/content";
import { QUIZ, REFS_MAX, briefText, optionOrder, type QuizAnswer } from "@/lib/quiz";

type Result = { code: string | null };

/**
 * Квиз «Что вам нужно?» (раньше «Какой сайт вам нужен»). Персональные данные не собираются:
 * ответы обезличены, в конце клиент получает номер брифа и сам пишет нам удобным способом.
 */
export default function Quiz() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswer[]>(() => QUIZ.map((q) => (q.kind === "text" ? "" : [])));
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const honey = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Первый показ квиза фокус не трогаем: иначе страница сама прокрутится к нему.
  const moved = useRef(false);
  const total = QUIZ.length;
  const atSummary = step === total && !result;

  // Плавная смена вопроса: новый экран выезжает на 24 px и проявляется.
  useEffect(() => {
    if (!panel.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(panel.current, { autoAlpha: 0, x: 24 }, { autoAlpha: 1, x: 0, duration: 0.45, ease: "power3.out" });
  }, [step, result]);

  // Работа с клавиатуры: при смене шага кнопка, на которой стоял фокус, исчезает, и фокус терялся
  // (уходил на начало страницы). Переносим его на заголовок нового шага — оттуда Tab ведёт к ответам,
  // а экранный диктор читает новый вопрос.
  useEffect(() => {
    if (!moved.current) {
      moved.current = true;
      return;
    }
    // Чуть позже смены шага: в первый кадр анимации панель ещё скрыта, а на скрытый элемент фокус не ставится.
    const id = window.setTimeout(
      () => panel.current?.querySelector<HTMLElement>(".quiz-title")?.focus({ preventScroll: true }),
      80,
    );
    return () => window.clearTimeout(id);
  }, [step, result]);

  const pick = (qi: number, oi: number) => {
    const q = QUIZ[qi];
    setAnswers((prev) => {
      const next = [...prev];
      const cur = next[qi] as number[];
      next[qi] = q.kind === "single" ? [oi] : cur.includes(oi) ? cur.filter((n) => n !== oi) : [...cur, oi];
      return next;
    });
    // Один ответ — сразу к следующему вопросу, чтобы не нажимать «Далее».
    if (q.kind === "single") window.setTimeout(() => setStep((s) => (s === qi ? s + 1 : s)), 260);
  };

  const send = async () => {
    setSending(true);
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, company: honey.current?.value ?? "" }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; code?: string };
      // Номер показываем, только если бриф сохранён у нас (BR-0001…).
      setResult({ code: data.ok && data.code ? data.code : null });
    } catch {
      setResult({ code: null });
    } finally {
      setSending(false);
    }
  };

  const restart = () => {
    setAnswers(QUIZ.map((q) => (q.kind === "text" ? "" : [])));
    setResult(null);
    setCopied(false);
    setStep(0);
  };

  const q = QUIZ[step];
  const cur = answers[step];
  const canNext = q && (q.kind === "text" || (cur as number[]).length > 0);
  const progress = result ? 1 : Math.min(step, total) / total;

  const brief = briefText(answers, result?.code ?? undefined);
  const hello = `Здравствуйте! ${result?.code ? `Мой бриф ${result.code}` : "Мой бриф"} с сайта I-agency.\n\n${brief}`;

  return (
    <div className="quiz" id="quiz">
      <div className="quiz-top">
        <span className="font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--label)]">
          {result ? "Готово" : atSummary ? "Проверьте ответы" : `Вопрос ${String(step + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`}
        </span>
        {step > 0 && !result && (
          <button type="button" className="quiz-back" onClick={() => setStep((s) => s - 1)}>
            ← Назад
          </button>
        )}
      </div>
      <div className="quiz-bar" aria-hidden>
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>

      <div ref={panel} className="quiz-panel">
        {q && !result && (
          <fieldset>
            <legend tabIndex={-1} className="font-display quiz-title">{q.title}</legend>
            {q.hint && <p className="quiz-hint">{q.hint}</p>}
            {q.kind === "text" ? (
              <label className="field mt-6">
                <span>Ваш ответ</span>
                <textarea
                  rows={3}
                  maxLength={REFS_MAX}
                  value={cur as string}
                  placeholder="например, apple.com — нравится, как плавно всё появляется"
                  onChange={(e) =>
                    setAnswers((prev) => {
                      const next = [...prev];
                      next[step] = e.target.value;
                      return next;
                    })
                  }
                />
              </label>
            ) : (
              <div className="quiz-options" role={q.kind === "single" ? "radiogroup" : "group"}>
                {optionOrder(q).map((oi) => {
                  const o = q.options![oi];
                  const on = (cur as number[]).includes(oi);
                  return (
                    <button
                      key={o}
                      type="button"
                      role={q.kind === "single" ? "radio" : "checkbox"}
                      aria-checked={on}
                      className={`quiz-option ${on ? "is-on" : ""}`}
                      onClick={() => pick(step, oi)}
                    >
                      {o}
                    </button>
                  );
                })}
              </div>
            )}
            {q.kind !== "single" && (
              <div className="mt-8 flex items-center gap-3">
                <button type="button" className="btn-primary" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
                  {q.kind === "text" && !(cur as string).trim() ? "Пропустить" : "Далее"} <span aria-hidden>→</span>
                </button>
              </div>
            )}
          </fieldset>
        )}

        {atSummary && (
          <div>
            <h3 tabIndex={-1} className="font-display quiz-title">Ваш бриф готов</h3>
            <dl className="quiz-summary">
              {QUIZ.map((qq, i) => {
                const a = answers[i];
                const v = typeof a === "string" ? a || "—" : a.map((n) => qq.options![n]).join(", ");
                return (
                  <div key={qq.id}>
                    <dt>{qq.title}</dt>
                    <dd>{v}</dd>
                  </div>
                );
              })}
            </dl>
            {/* Ловушка для ботов: людям не видна. */}
            <input ref={honey} name="company" tabIndex={-1} autoComplete="off" className="quiz-honey" aria-hidden />
            <p className="quiz-note">
              Мы не собираем на сайте имя, телефон и почту. Бриф получит номер, а связаться с нами вы решите сами.
            </p>
            <button type="button" className="btn-primary mt-6" disabled={sending} onClick={send}>
              {sending ? "Отправляем…" : "Получить номер брифа"} <span aria-hidden>→</span>
            </button>
            <p className="quiz-note !mt-3 !text-[12px]">
              Отправляя бриф, вы соглашаетесь с{" "}
              <Link href="/privacy" className="underline decoration-1 underline-offset-4 hover:text-white">
                политикой конфиденциальности
              </Link>
              .
            </p>
          </div>
        )}

        {result && (
          <div>
            <h3 tabIndex={-1} className="font-display quiz-title">
              {result.code ? (
                <>
                  Бриф <span className="quiz-code">{result.code}</span> у нас
                </>
              ) : (
                "Бриф собран"
              )}
            </h3>
            <p className="quiz-hint">
              Напишите нам удобным способом — текст сообщения уже подставлен. Цену и сроки обсудим лично, обычно
              отвечаем в течение дня.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a className="btn-primary" href={`https://t.me/${TELEGRAM}?text=${encodeURIComponent(hello)}`} target="_blank" rel="noreferrer">
                Написать в Telegram <span aria-hidden>↗</span>
              </a>
              <a
                className="btn-ghost"
                href={`mailto:${EMAIL}?subject=${encodeURIComponent(`Бриф ${result.code ?? ""} с сайта I-agency`)}&body=${encodeURIComponent(hello)}`}
              >
                Написать на почту
              </a>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => navigator.clipboard?.writeText(hello).then(() => setCopied(true))}
              >
                {copied ? "Скопировано" : "Скопировать бриф"}
              </button>
            </div>
            <button type="button" className="quiz-back mt-8" onClick={restart}>
              Пройти заново
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
