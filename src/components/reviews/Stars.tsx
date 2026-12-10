"use client";

import { useId } from "react";

const PATH = "M12 2.6l2.83 6.06 6.57.74-4.88 4.5 1.33 6.5L12 17.1l-5.85 3.3 1.33-6.5-4.88-4.5 6.57-.74z";

/** Оценка звёздами (только показ). Монохром: закрашенные — цвет текста темы, пустые — линия. */
export function Stars({ value, size = 16, className = "" }: { value: number; size?: number; className?: string }) {
  return (
    <span className={`stars ${className}`} role="img" aria-label={`Оценка ${value} из 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden className={i <= Math.round(value) ? "is-on" : ""}>
          <path d={PATH} />
        </svg>
      ))}
    </span>
  );
}

const WORDS = ["Плохо", "Так себе", "Нормально", "Хорошо", "Отлично"];

/** Выбор оценки: группа радиокнопок (стрелки на клавиатуре работают как у обычных radio). */
export function StarsInput({ value, onChange, invalid }: { value: number; onChange: (v: number) => void; invalid?: boolean }) {
  const name = useId();
  return (
    <fieldset className={`star-input ${invalid ? "is-invalid" : ""}`}>
      <legend className="sr-only">Оценка</legend>
      {[1, 2, 3, 4, 5].map((i) => (
        <label key={i} className={i <= value ? "is-on" : ""} title={WORDS[i - 1]}>
          <input type="radio" name={name} value={i} checked={value === i} onChange={() => onChange(i)} className="sr-only" />
          <svg width={30} height={30} viewBox="0 0 24 24" aria-hidden>
            <path d={PATH} />
          </svg>
          <span className="sr-only">
            {i} из 5 — {WORDS[i - 1]}
          </span>
        </label>
      ))}
      <span className="star-input-word muted" aria-hidden>
        {value ? WORDS[value - 1] : "Выберите оценку"}
      </span>
    </fieldset>
  );
}
