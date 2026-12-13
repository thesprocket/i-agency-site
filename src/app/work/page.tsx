import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import CaseReview, { type CaseReviewData } from "@/components/sections/CaseReview";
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
/*
 * Живые отзывы под кейсами (11 декабря 2026): текст дословно из переписки, имя, юзернейм и скриншот — с разрешения клиента.
 * Без разрешения клиента отзыв сюда не добавляем. Скриншоты — public/work/reviews.
 */
const DASEIN_REVIEW: CaseReviewData = {
  quote: "Команда учла то, что я не мог описать словами. Сайт выглядит элегантно, сдержанно, стильно",
  full: [
    "На самом деле я боялся кого-то просить сделать интернет магазин. Сначала начал пробовать сам через иишку наклепать его по-быстрому, но получилась полная ерунда. Столкнулся с проблемами как ставить сайт на сервер, как сделать так, чтоб его никто не задудосил, да и чтоб визуал выглядел достойно, потому что я в этом вообще не разбираюсь + не понимал как правильно сделать карточки товара. В итоге бросил эту идею и выложил вакансию на коворк, и ребята из ай эдженси откликнулись. Иван предложил лично созвониться, чтоб показать примеры, объяснить что и как работает, сколько времени и денег вообще уйдет на эту работу. Так как я отчаялся самому заниматься этим всем, отдал парням на аутсорс полное создание магазина, дал лишь фотографии одежды, которые я на данный момент продаю. На этом моя работа закончилась:D",
    "В итоге получил достойную работу, команда учла то, что я не мог описать словами. Сайт выглядит элегантно, сдержанно, стильно и нет лишних моментов каких-то, я лишь жду поставки товаров, чтоб добавить новые карточки товара. Мы продолжим наше сотрудничество, поскольку планируется запуск таргета на магазин, и мне нужно будет обслуживание от ребят. Поэтому спасибо айэдженси, мне реально повезло попасться на них!",
  ],
  name: "Даниил",
  role: "интернет-магазин DASEIN",
  telegram: "daseinstoremanager",
  shots: [{ src: "/work/reviews/dasein-chat.webp", width: 1014, height: 1006 }],
};

const CLUTCH_TIME_REVIEW: CaseReviewData = {
  quote: "Сделали все быстро - за 2 недели написали сайт с нуля, что очень удивило",
  full: [
    "Огромное спасибо компании I-agency за проделанную работу! Искал человека который сделает мне сайт для моего игрового проекта, и наткнулся на них, сначала отнесся с опаской тк отзывов было мало, а точнее всего один, но когда начали работу, понял, что для моих нужд это лучший сервис. Сделали все быстро - за 2 недели написали сайт с нуля, что очень удивило, в сайте очень много всего сложного, в чем я не разбираюсь. Так же удивило что они были на связи каждую минуту и ничто не осталось необсужденным со мной. Провели по разработке сайта от а до я, даже сам что то понимать начал, в общем высшее качество работы, а особенно работы с клиентами.",
  ],
  name: "Илья",
  role: "игровой проект Clutch Time",
  phone: "+79152486949",
  shots: [{ src: "/work/reviews/clutch-time-chat.webp", width: 1432, height: 917 }],
};

const CASES: { href: string; img: string; title: string; kind: string; text: string; tags: string[]; review?: CaseReviewData }[] = [
  {
    href: "/cases/clutch-time/index.html",
    img: "/work/clutch-time.webp",
    title: "Clutch Time",
    kind: "Игровой проект · CS2",
    text: "Сайт проекта игровых серверов CS2: живой мониторинг сервера, рейтинг игроков, бан-лист, Battle Pass и магазин привилегий.",
    tags: ["Мониторинг", "Рейтинг", "Battle Pass", "Магазин"],
    review: CLUTCH_TIME_REVIEW,
  },
  {
    href: "/cases/dazein/index.html",
    img: "/work/dazein.webp",
    title: "DASEIN",
    kind: "Интернет-магазин",
    text: "Магазин оригинальных кроссовок и одежды в духе streetwear: чёрно-белое видео на первом экране, лента новинок, каталог с фильтрами, карточки товаров, избранное и корзина.",
    tags: ["Видео на первом экране", "Каталог", "Карточки товаров", "Светлая и тёмная тема"],
    review: DASEIN_REVIEW,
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
        <ul className="case-grid grid gap-4 md:grid-cols-2">
          {CASES.map((c, i) => (
            <li key={c.href} className="case-item reveal" style={{ transitionDelay: `${i * 80}ms` }}>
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
              {c.review && <CaseReview review={c.review} project={c.title} />}
            </li>
          ))}
        </ul>
        <p className="reveal mt-8 text-[13px] text-[var(--muted)]">Демо-копии работают без сервера: оплата, вход и заказы отключены.</p>
      </section>
    </PageShell>
  );
}
