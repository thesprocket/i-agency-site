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
            Делаем сайты,
            <br />
            которые работают на вас
          </>
        }
        aside="От лендинга за пару недель до магазина с 3D-витриной. Дизайн, анимация и код в одних руках."
      />
      <ul className="grid border-t border-[var(--line)] sm:grid-cols-2 lg:grid-cols-3">
        {SERVICES.map((s, i) => (
          <li
            key={s.n}
            className="service reveal group"
            style={{ transitionDelay: `${(i % 3) * 80}ms` }}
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
