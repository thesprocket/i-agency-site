import Link from "next/link";
import LogoMark from "@/components/LogoMark";
import { NAV } from "@/lib/nav";


export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-[var(--line)] px-6 pt-16 pb-8 md:px-10 md:pt-24">
      <div className="flex flex-col justify-between gap-10 md:flex-row md:items-start">
        <p className="max-w-[30ch] text-[15px] leading-relaxed text-[var(--muted)]">
          Дизайн, 3D и разработка в одной команде. Делаем сайты, которыми хочется хвастаться.
        </p>
        <nav className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-[var(--muted)]">
          {NAV.map((l) => (
            <Link key={l.href} href={l.href} className="link-u transition-colors hover:text-white">
              {l.label}
            </Link>
          ))}
          <a href="#" className="link-u transition-colors hover:text-white">
            Наверх ↑
          </a>
        </nav>
      </div>

      <div className="reveal mt-16 flex items-end gap-[3vw] md:mt-24">
        <LogoMark className="h-[clamp(40px,11vw,200px)] w-auto shrink-0" />
        <span className="font-display whitespace-nowrap text-[clamp(40px,13.5vw,240px)] font-medium leading-[0.9] tracking-[-0.05em]">
          I-agency
        </span>
      </div>

      <div className="font-mono mt-12 flex flex-wrap justify-between gap-4 text-[11px] uppercase tracking-[0.2em] text-[var(--muted)]">
        <span>© 2026 I-agency</span>
        <span>Дизайн · 3D · Разработка</span>
      </div>
    </footer>
  );
}
