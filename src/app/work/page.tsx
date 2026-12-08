import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import PromoReel from "@/components/sections/PromoReel";
import SectionHead from "@/components/sections/SectionHead";

export const metadata: Metadata = {
  title: "Кейсы — I-agency",
  description: "Промо-ролик студии в 3D и живые демо наших проектов: игровой проект Clutch Time и интернет-магазин DASEIN.",
  alternates: { canonical: "/work" },
};

/*
 * Демо лежат в public/cases (собранные статические копии, руками не правим). Ссылки — обычные <a>, а не next/link:
 * это статические файлы, не страницы приложения. Превью — скриншоты демо в public/work. Как пересобрать — tools/cases/README.md.
 */
const CASES = [
  {
    href: "/cases/clutch-time/index.html",
    img: "/work/clutch-time.webp",
    title: "Clutch Time",
    kind: "Игровой проект · CS2",
    text: "Сайт проекта игровых серверов CS2: живой мониторинг сервера, рейтинг игроков, бан-лист, Battle Pass и магазин привилегий.",
    tags: ["Мониторинг", "Рейтинг", "Battle Pass", "Магазин"],
  },
  {
    href: "/cases/dazein/index.html",
    img: "/work/dazein.webp",
    title: "DASEIN",
    kind: "Интернет-магазин",
    text: "Магазин оригинальных кроссовок и одежды в монохроме: светящийся цветок на главной, каталог с фильтрами, карточки товаров, избранное и корзина.",
    tags: ["Каталог", "Карточки товаров", "Корзина", "Светлая и тёмная тема"],
  },
];

export default function Page() {
  return (
    <PageShell>
      <section id="work" className="section">
        <SectionHead
          index="02"
          label="Кейсы"
          title={
            <>
              Проекты, которые
              <br />
              можно потрогать
            </>
          }
          aside="Это не скриншоты, а рабочие копии сайтов: открывайте, листайте, нажимайте."
        />
        {/* Во главе кейсов — промо-ролик студии во всю ширину (решение руководителя, 8 декабря 2026) */}
        <div className="reveal">
          <PromoReel />
        </div>
        <ul className="grid gap-4 md:grid-cols-2">
          {CASES.map((c, i) => (
            <li key={c.href} className="reveal" style={{ transitionDelay: `${i * 80}ms` }}>
              <a href={c.href} className="case-card group">
                <span className="case-shot">
                  {/* eslint-disable-next-line @next/next/no-img-element -- статичное превью из public, оптимизация не нужна */}
                  <img src={c.img} alt={`${c.title} — главная страница`} width={1200} height={750} loading="lazy" decoding="async" />
                </span>
                <span className="mt-6 flex items-start justify-between gap-4">
                  <span>
                    <span className="font-mono block text-[12px] uppercase tracking-[0.12em] text-[var(--label)]">
                      {String(i + 1).padStart(2, "0")} · {c.kind}
                    </span>
                    <span className="font-display mt-3 block text-[26px] font-medium tracking-[-0.03em] md:text-[32px]">{c.title}</span>
                  </span>
                  <span className="case-open">
                    Открыть демо <span aria-hidden>→</span>
                  </span>
                </span>
                <span className="mt-3 block max-w-[48ch] text-[15px] leading-relaxed text-[var(--muted)]">{c.text}</span>
                <span className="mt-5 flex flex-wrap gap-2">
                  {c.tags.map((t) => (
                    <span key={t} className="chip">
                      {t}
                    </span>
                  ))}
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="reveal mt-8 text-[13px] text-[var(--muted)]">Демо-копии работают без сервера: оплата, вход и заказы отключены.</p>
      </section>
    </PageShell>
  );
}
