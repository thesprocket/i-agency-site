/**
 * Квиз «Какой сайт вам нужен» — подробный вариант (выбор руководителя, 5 декабря 2026).
 *
 * Правила:
 *  - стоимость клиенту не считается и не показывается — её обсуждает лично руководитель;
 *  - квиз НЕ собирает персональные данные (имя, телефон, почту): ответы обезличены,
 *    бриф получает номер, и клиент сам пишет нам в Telegram или на почту, назвав этот номер.
 *
 * Общий файл для страницы и сервера: сервер принимает только номера вариантов отсюда.
 *
 * ВАЖНО: в базе брифы хранят НОМЕРА вариантов. Существующие варианты не переставлять, не удалять и не менять по смыслу —
 * новые только дописывать в конец options. Порядок на экране задаёт order (номера вариантов в порядке показа).
 */
export type QuizQuestion = {
  id: string;
  title: string;
  /** Короткое название для требований проекта и краткой сводки брифа. */
  label: string;
  hint?: string;
  /** single — один ответ, multi — несколько, text — свободный ответ (необязательный). */
  kind: "single" | "multi" | "text";
  options?: string[];
  /** Порядок показа вариантов (номера из options). Нет — показываются как в options. */
  order?: number[];
};

export const QUIZ: QuizQuestion[] = [
  {
    id: "type",
    label: "Задача",
    title: "Что вам нужно?",
    kind: "single",
    // 0–5 — прежние варианты «Какой сайт вам нужен?», 6–9 — новые направления (7 декабря 2026).
    options: [
      "Лендинг",
      "Корпоративный сайт",
      "Интернет-магазин",
      "3D-промо или интерактив",
      "Редизайн текущего сайта",
      "Пока не знаю — подскажите",
      "Telegram-бот или Mini App",
      "ИИ-ассистент",
      "Интеграции для магазина",
      "Сопровождение готового сайта",
    ],
    order: [0, 1, 2, 3, 4, 6, 7, 8, 9, 5],
  },
  {
    id: "niche",
    label: "Сфера бизнеса",
    title: "Чем занимается ваш бизнес?",
    kind: "single",
    options: ["Услуги", "Товары и магазин", "Недвижимость и стройка", "IT и стартапы", "Красота и здоровье", "Образование", "Другое"],
  },
  {
    id: "goal",
    label: "Цель",
    title: "Что сайт должен делать в первую очередь?",
    hint: "Можно выбрать несколько.",
    kind: "multi",
    options: ["Продавать", "Собирать заявки", "Работать на имидж бренда", "Запустить новый продукт", "Заменить устаревший сайт"],
  },
  {
    id: "motion",
    label: "3D и анимация",
    title: "Нужны ли 3D и анимация?",
    kind: "single",
    options: ["Да, нужен вау-эффект", "Немного анимации", "Нет, строго и просто", "Посоветуйте"],
  },
  {
    id: "size",
    label: "Объём",
    title: "Сколько примерно страниц?",
    kind: "single",
    options: ["Одна", "2–5", "6–15", "Больше 15", "Не знаю"],
  },
  {
    id: "content",
    label: "Контент",
    title: "Тексты и фото уже есть?",
    kind: "single",
    options: ["Всё готово", "Частично", "Нет, нужна помощь"],
  },
  {
    id: "time",
    label: "Запуск",
    title: "Когда нужен запуск?",
    kind: "single",
    options: ["Как можно скорее", "В течение месяца", "Через 1–3 месяца", "Без спешки"],
  },
  {
    id: "refs",
    label: "Референсы",
    title: "Какие сайты вам нравятся?",
    hint: "Необязательно. Ссылки или пара слов о том, что нравится. Не указывайте здесь имя и контакты.",
    kind: "text",
  },
];

/** Номера вариантов в порядке показа на экране. */
export function optionOrder(q: QuizQuestion): number[] {
  return q.order ?? q.options!.map((_, i) => i);
}

/** Ответ на один вопрос: номера вариантов или текст. */
export type QuizAnswer = number[] | string;
export const REFS_MAX = 400;

/** Проверка ответов на сервере и в браузере: только известные вопросы и варианты. */
export function validateAnswers(raw: unknown): QuizAnswer[] | null {
  if (!Array.isArray(raw) || raw.length !== QUIZ.length) return null;
  const out: QuizAnswer[] = [];
  for (let i = 0; i < QUIZ.length; i++) {
    const q = QUIZ[i];
    const a = raw[i];
    if (q.kind === "text") {
      out.push(typeof a === "string" ? a.trim().slice(0, REFS_MAX) : "");
      continue;
    }
    if (!Array.isArray(a) || a.length === 0) return null;
    const picks = [...new Set(a)].filter((n): n is number => Number.isInteger(n) && n >= 0 && n < q.options!.length);
    if (picks.length !== a.length || (q.kind === "single" && picks.length !== 1)) return null;
    out.push(picks.sort((x, y) => x - y));
  }
  return out;
}

/** Бриф текстом: для сообщения в Telegram, письма и кнопки «Скопировать». */
export function briefText(answers: QuizAnswer[], code?: string): string {
  const lines = QUIZ.map((q, i) => {
    const a = answers[i];
    const value = typeof a === "string" ? a || "—" : a.map((n) => q.options![n]).join(", ");
    return `${q.title} ${value}`;
  });
  return [`Бриф${code ? ` ${code}` : ""} с сайта I-agency`, "", ...lines].join("\n");
}

/** Значение ответа текстом. */
export function answerText(q: QuizQuestion, a: QuizAnswer): string {
  return typeof a === "string" ? a : a.map((n) => q.options![n]).join(", ");
}

/** Краткая сводка брифа в одну-две строки: тип, сфера, цели, сроки. */
export function briefSummary(answers: QuizAnswer[]): string {
  const pick = (id: string) => {
    const i = QUIZ.findIndex((q) => q.id === id);
    return i >= 0 ? answerText(QUIZ[i], answers[i]) : "";
  };
  return [pick("type"), pick("niche"), pick("goal") && `цель: ${pick("goal").toLowerCase()}`, pick("time") && `запуск: ${pick("time").toLowerCase()}`]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Требования клиента из брифа для таск-листа проекта: по одному пункту на каждый вариант ответа
 * (несколько целей — несколько пунктов), пустой текстовый ответ пропускается.
 */
export function briefRequirements(answers: QuizAnswer[]): string[] {
  const out: string[] = [];
  QUIZ.forEach((q, i) => {
    const a = answers[i];
    if (typeof a === "string") {
      if (a.trim()) out.push(`${q.label}: ${a.trim()}`);
    } else {
      for (const n of a) out.push(`${q.label}: ${q.options![n]}`);
    }
  });
  return out;
}
