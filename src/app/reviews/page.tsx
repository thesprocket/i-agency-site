import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import PageShell from "@/components/PageShell";
import SectionHead from "@/components/sections/SectionHead";
import ReviewsList from "@/components/reviews/ReviewsList";
import { publicReviews } from "@/lib/server/reviews";
import { SITE_URL } from "@/lib/site";
import type { PublicReviewsPage } from "@/lib/reviews";

export const metadata: Metadata = {
  title: "Отзывы клиентов — I-agency",
  description: "Отзывы клиентов студии I-agency о сайтах, Telegram-ботах и интеграциях: оценки, фото и ответы команды. Публикуем после модерации.",
  alternates: { canonical: "/reviews" },
  openGraph: { title: "Отзывы клиентов — I-agency", url: "/reviews" },
};

/**
 * Разметка schema.org: организация со средней оценкой (AggregateRating) и отзывами (Review).
 * JSON экранируется от «</script>»: текст отзыва пишет клиент.
 */
function JsonLd({ data }: { data: PublicReviewsPage }) {
  if (data.summary.count === 0) return null;
  const ld = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "I-agency",
    url: SITE_URL,
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: Number(data.summary.average.toFixed(2)),
      reviewCount: data.summary.count,
      bestRating: 5,
      worstRating: 1,
    },
    review: data.items.map((r) => ({
      "@type": "Review",
      author: { "@type": "Organization", name: r.author },
      datePublished: new Date(r.date).toISOString().slice(0, 10),
      reviewBody: r.text,
      reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
    })),
  };
  const json = JSON.stringify(ld).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

/** Данные читаются на каждый запрос (база меняется после модерации), остальная страница — статическая оболочка. */
async function Reviews() {
  await connection();
  const data = publicReviews();
  return (
    <>
      <JsonLd data={data} />
      <ReviewsList initial={data} />
    </>
  );
}

function Skeleton() {
  return (
    <div className="reviews-layout" aria-busy="true" aria-label="Загрузка отзывов">
      <div className="card skeleton h-[220px]" />
      <div className="grid gap-4">
        <div className="card skeleton h-[180px]" />
        <div className="card skeleton h-[180px]" />
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <PageShell>
      <section id="reviews" className="section">
        <SectionHead
          index="03"
          label="Отзывы"
          title={
            <>
              Что говорят
              <br />
              наши клиенты
            </>
          }
          aside="Отзывы оставляют клиенты в личном кабинете после сдачи сайта. Публикуем после модерации — без правок текста."
        />
        <Suspense fallback={<Skeleton />}>
          <Reviews />
        </Suspense>
      </section>
    </PageShell>
  );
}
