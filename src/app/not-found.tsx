import Link from "next/link";
import type { Metadata } from "next";
import PageShell from "@/components/PageShell";

export const metadata: Metadata = { title: "Страница не найдена — I-agency" };

export default function NotFound() {
  return (
    <PageShell>
      <section className="section flex min-h-[70svh] flex-col justify-center">
        <p className="font-mono mb-6 text-[12px] uppercase tracking-[0.14em] text-[var(--label)]">
          404 / Страница не найдена
        </p>
        <h1 className="font-display text-[clamp(40px,8vw,140px)] font-medium leading-[0.95] tracking-[-0.045em]">
          Такой страницы
          <br />
          нет<span className="caret" />
        </h1>
        <p className="mt-8 max-w-[38ch] text-[15px] leading-relaxed text-[var(--muted)] md:text-base">
          Возможно, ссылка устарела. Зато главная на месте, и там есть на что посмотреть.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/" className="btn-primary gap-2">
            На главную <span aria-hidden>→</span>
          </Link>
          <Link href="/contact" className="btn-ghost">
            Связаться с нами
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
