import { PROCESS } from "@/lib/content";
import SectionHead from "./SectionHead";

export default function Process() {
  return (
    <section id="process" className="section">
      <SectionHead
        index="03"
        label="Процесс"
        title={
          <>
            Пять шагов
            <br />
            от идеи до запуска
          </>
        }
        aside="Вы всегда знаете, что происходит с проектом: после каждого этапа показываем результат."
      />
      <ol className="relative">
        {PROCESS.map((p) => (
          <li key={p.n} className="step reveal">
            <span className="step-line" aria-hidden />
            <div className="grid gap-4 py-8 md:grid-cols-12 md:gap-6 md:py-11">
              <span className="font-mono text-[12px] tracking-[0.12em] text-[var(--label)] md:col-span-2 md:pt-3">
                {p.n}
              </span>
              <h3 className="font-display text-[clamp(26px,3.4vw,52px)] font-medium leading-none tracking-[-0.03em] md:col-span-4">
                {p.title}
              </h3>
              <p className="max-w-[44ch] text-[15px] leading-relaxed text-[var(--muted)] md:col-span-4 md:pt-2">
                {p.text}
              </p>
              <span className="font-mono text-[12px] uppercase tracking-[0.12em] text-[var(--label)] md:col-span-2 md:pt-3 md:text-right">
                {p.time}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
