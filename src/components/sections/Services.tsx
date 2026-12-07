import { SERVICES } from "@/lib/content";
import SectionHead from "./SectionHead";

export default function Services() {
  return (
    <section id="services" className="section">
      <SectionHead
        index="01"
        label="Услуги"
        title={
          <>
            Сайты и сервисы,
            <br />
            которые работают на вас
          </>
        }
        aside="Делаем сайт, связываем его с Telegram и маркетплейсами, ставим ИИ на заявки и остаёмся рядом после запуска."
      />
      {/* Сетка «2 + 3»: на компьютере 6 колонок, первые две карточки по 3, остальные по 2; на планшете первая на всю ширину. */}
      <ul className="grid border-t border-[var(--line)] sm:grid-cols-2 lg:grid-cols-6">
        {SERVICES.map((s, i) => (
          <li
            key={s.n}
            className={`service reveal group ${i === 0 ? "sm:col-span-2 lg:col-span-3" : i === 1 ? "lg:col-span-3" : "lg:col-span-2"}`}
            style={{ transitionDelay: `${(i < 2 ? i : i - 2) * 80}ms` }}
          >
            <div className="flex items-start justify-between">
              <span className="font-mono text-[12px] tracking-[0.12em] text-[var(--label)]">{s.n}</span>
              <span className="service-arrow" aria-hidden>
                →
              </span>
            </div>
            <h3 className="font-display mt-8 text-[22px] font-medium tracking-[-0.02em] md:mt-20 md:text-[26px]">
              {s.title}
            </h3>
            <p className="mt-4 max-w-[36ch] text-[15px] leading-relaxed text-[var(--muted)]">{s.text}</p>
            <ul className="mt-6 flex flex-wrap gap-2">
              {s.tags.map((t) => (
                <li key={t} className="chip">
                  {t}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
