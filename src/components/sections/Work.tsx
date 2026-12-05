import { CASES, type CaseVariant } from "@/lib/content";
import SectionHead from "./SectionHead";

/** Абстрактное превью кейса (пока нет настоящих скриншотов). */
function Preview({ variant }: { variant: CaseVariant }) {
  return (
    <div className={`preview preview-${variant}`} aria-hidden>
      <div className="preview-bar">
        <i />
        <i />
        <i />
      </div>
      <div className="preview-body">
        {variant === "shop" && (
          <div className="grid h-full grid-cols-3 gap-[6%]">
            {[0, 1, 2].map((k) => (
              <div key={k} className="flex flex-col gap-[8%]">
                <div className="pv-block flex-1" />
                <div className="pv-line w-3/4" />
                <div className="pv-line w-1/3" />
              </div>
            ))}
          </div>
        )}
        {variant === "grid" && (
          <div className="grid h-full grid-cols-4 grid-rows-3 gap-[4%]">
            <div className="pv-block col-span-2 row-span-2" />
            <div className="pv-block col-span-2" />
            <div className="pv-block" />
            <div className="pv-block" />
            <div className="pv-line col-span-3 self-center" />
          </div>
        )}
        {variant === "orb" && (
          <div className="relative h-full">
            <div className="pv-orb" />
            <div className="pv-line absolute bottom-[8%] left-0 w-2/5" />
          </div>
        )}
        {variant === "type" && (
          <div className="flex h-full flex-col justify-center gap-[7%]">
            <div className="pv-type w-[85%]" />
            <div className="pv-type w-[60%]" />
            <div className="pv-pill mt-[4%]" />
          </div>
        )}
      </div>
    </div>
  );
}

export default function Work() {
  return (
    <section id="work" className="section">
      <SectionHead
        index="02"
        label="Кейсы"
        title={
          <>
            Работы, которые
            <br />
            хочется листать
          </>
        }
        aside="Скоро здесь появятся наши проекты с историей, цифрами и живыми превью."
      />
      <ul className="grid gap-x-6 gap-y-14 md:grid-cols-2 md:gap-y-20">
        {CASES.map((c, i) => (
          <li key={c.n} className={`reveal ${i % 2 ? "md:mt-24" : ""}`}>
            <a href="/contact" className="case group block" aria-label={`${c.title}: скоро`}>
              <div className="case-frame">
                <Preview variant={c.variant} />
                <span className="case-soon font-mono">Скоро</span>
              </div>
              <div className="mt-5 flex items-baseline justify-between gap-6">
                <h3 className="font-display text-[19px] font-medium tracking-[-0.02em] md:text-[22px]">
                  {c.title}
                </h3>
                <span className="font-mono shrink-0 text-[11px] tracking-[0.2em] text-[var(--muted)]">{c.n}</span>
              </div>
              <p className="font-mono mt-2 text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">
                {c.kind} · {c.year}
              </p>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
