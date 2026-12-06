import { CONTACTS } from "@/lib/content";
import Quiz from "@/components/sections/Quiz";

export default function Contact() {
  return (
    <section id="contact" className="section relative overflow-hidden">
      {/* Сфера из частиц на заднем плане. На десктопе — по центру экрана, закреплена при прокрутке и гаснет к тексту;
          на планшете и телефоне — полупрозрачным фоном сверху справа (globals.css). */}
      <div className="contact-orb" aria-hidden>
        <div className="contact-orb-pin">
          {/* Рамка сферы. Саму сферу рисует общий 3D-холст (Stage.tsx) точно в этой рамке.
              Без WebGL сферы просто нет: страница остаётся рабочей. */}
          <div data-stage-anchor="sphere" />
        </div>
      </div>
      <div className="contact-text relative z-10 flex max-w-[680px] flex-col items-start text-left">
        <p className="reveal font-mono mb-6 text-[12px] uppercase tracking-[0.14em] text-[var(--label)]">
          04 / Контакты
        </p>
        <h1 className="reveal font-display text-[clamp(36px,6vw,96px)] font-medium leading-[0.98] tracking-[-0.04em]">
          Обсудим
          <br />
          ваш проект?
        </h1>
        <p className="reveal mt-8 max-w-[40ch] text-[15px] leading-relaxed text-[var(--muted)] md:text-base">
          Ответьте на восемь коротких вопросов — получится бриф. Цену и сроки обсудим лично, а сайт сделаем
          такой, который захочется забрать себе.
        </p>
        <div className="reveal mt-12 w-full">
          <Quiz />
        </div>
        <p className="reveal font-mono mt-14 text-[12px] uppercase tracking-[0.14em] text-[var(--label)]">
          Или напишите напрямую
        </p>
        <ul className="reveal mt-6 w-full border-t border-[var(--line)] text-left">
          {CONTACTS.map((c) => (
            <li key={c.label} className="border-b border-[var(--line)]">
              <a
                href={c.href}
                target={c.href.startsWith("http") ? "_blank" : undefined}
                rel="noreferrer"
                className="contact-row group"
              >
                <span className="font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--label)]">{c.label}</span>
                <span className="font-display text-[17px] font-medium tracking-[-0.01em] md:text-[20px]">{c.value}</span>
                <span className="service-arrow" aria-hidden>
                  ↗
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
