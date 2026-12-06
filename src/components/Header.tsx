"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ViewTransition, useEffect, useState } from "react";
import LogoMark from "@/components/LogoMark";
import { useAuthLink } from "@/lib/authHint";
import { NAV } from "@/lib/nav";

/**
 * Шапка сайта. z-30, чтобы её не перекрывали hero и разделы (z-10).
 * На главной её проявляет интро (класс js-fade), на остальных страницах она видна сразу.
 * На мобильных меню открывается кнопкой «Меню» на весь экран. Справа — кнопка «Войти» в кабинет клиента;
 * после входа на ней написано «Кабинет» (или «Панель» у команды) — см. src/lib/authHint.ts.
 */
export default function Header({ intro = false }: { intro?: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const auth = useAuthLink(path);

  // После начала прокрутки у шапки появляется тёмная подложка с размытием,
  // чтобы контент под ней не просвечивал и не наезжал на меню.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      {/* При переходе между страницами шапка стоит на месте и не растворяется вместе с текстом. */}
      <ViewTransition name="site-header" share="header-stay" default="none">
      <header
        className={`${intro ? "js-fade " : ""}site-header fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-4 px-6 md:px-10 ${scrolled && !open ? "is-scrolled py-3 md:py-4" : "py-5 md:py-7"}`}
      >
        <Link href="/" className="flex items-center gap-3" aria-label="I-agency, на главную" onClick={() => setOpen(false)}>
          <LogoMark className="h-7 w-auto" />
          <span className="font-display whitespace-nowrap text-[15px] font-medium tracking-[-0.01em]">I-agency</span>
        </Link>
        <nav className="hidden items-center gap-9 text-sm text-[var(--muted)] md:flex" aria-label="Основное меню">
          {NAV.map((n) => {
            const active = path === n.href;
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`link-u transition-colors hover:text-white ${active ? "text-white" : ""}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-2">
          {/* Вход в кабинет клиента (и в админку для команды — по ссылке /admin). */}
          <Link
            href={auth.href}
            onClick={() => setOpen(false)}
            aria-current={path === auth.href ? "page" : undefined}
            className="btn-ghost"
          >
            {auth.label}
          </Link>
          <span className="md:hidden">
            <button
              type="button"
              className="btn-ghost"
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? "Закрыть" : "Меню"}
            </button>
          </span>
        </div>
      </header>
      </ViewTransition>

      <div
        id="mobile-menu"
        className={`mobile-menu fixed inset-0 z-20 flex flex-col justify-end bg-black px-6 pb-12 pt-28 md:hidden ${open ? "is-open" : ""}`}
        aria-hidden={!open}
        inert={!open}
      >
        <nav className="flex flex-col" aria-label="Меню">
          {NAV.map((n, i) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              aria-current={path === n.href ? "page" : undefined}
              className="mobile-link font-display flex items-baseline justify-between border-b border-[var(--line)] py-5 text-[34px] font-medium tracking-[-0.03em]"
              style={{ transitionDelay: open ? `${80 + i * 50}ms` : "0ms" }}
            >
              {n.label}
              <span className="font-mono text-[12px] tracking-[0.12em] text-[var(--label)]">0{i + 1}</span>
            </Link>
          ))}
        </nav>
        <Link
          href={auth.href}
          onClick={() => setOpen(false)}
          className="mobile-link btn-primary mt-8 justify-center"
          style={{ transitionDelay: open ? `${80 + NAV.length * 50}ms` : "0ms" }}
        >
          {auth.menuLabel} <span aria-hidden>&nbsp;→</span>
        </Link>
      </div>
    </>
  );
}
