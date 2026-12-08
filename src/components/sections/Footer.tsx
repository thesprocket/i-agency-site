import Link from "next/link";
import LogoMark from "@/components/LogoMark";
import ConsentLink from "@/components/ConsentLink";
import { CONTACTS } from "@/lib/content";
import { NAV } from "@/lib/nav";

const linkCls = "link-u transition-colors hover:text-white";

/** Футер «минимализм по центру» (выбор руководителя, 5 декабря 2026): знак, слоган, разделы сайта (с 8 декабря 2026 — с телефона без них было не попасть в «Кейсы» и «Процесс»), контакты и ссылка на политику конфиденциальности (нижняя полоса убрана по просьбе руководителя). */
export default function Footer() {
  return (
    <footer className="border-t border-[var(--line)] px-6 py-20 text-center md:px-10">
      <div className="reveal">
        <LogoMark className="mx-auto h-14 w-auto" />
        <p className="font-display mx-auto mt-8 max-w-[18ch] text-[clamp(28px,3.6vw,48px)] font-medium leading-[1.05] tracking-[-0.04em]">
          Сайты, которыми хочется хвастаться
        </p>
        <nav className="font-display mt-8 flex flex-wrap justify-center gap-x-7 gap-y-3 text-[17px] font-medium" aria-label="Разделы сайта">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={linkCls}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-6 flex flex-wrap justify-center gap-x-8 gap-y-2 text-[15px]">
          {CONTACTS.map((c) => (
            <a key={c.label} href={c.href} className={linkCls}>
              {c.value}
            </a>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[13px] text-[var(--muted)]">
          <Link href="/privacy" className={linkCls}>
            Политика конфиденциальности
          </Link>
          <ConsentLink className={linkCls} />
        </div>
      </div>
    </footer>
  );
}
