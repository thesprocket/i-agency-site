"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEMES, THEME_KEY, applyTheme, currentTheme, type ThemeId } from "@/lib/themes";

/** Подписка на смену темы: следим за атрибутом data-theme у <html>. */
function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}

/** Текущая тема для React-компонентов (в том числе для 3D). */
export function useTheme(): ThemeId {
  return useSyncExternalStore(subscribe, currentTheme, () => DEFAULT_THEME);
}

/** Сменить тему с плавным перетеканием цветов и запомнить выбор (переключатель и мобильное меню). */
export function chooseTheme(id: ThemeId) {
  const root = document.documentElement;
  root.classList.add("theme-anim");
  applyTheme(id);
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {}
  window.setTimeout(() => root.classList.remove("theme-anim"), 600);
}

/**
 * Переключатель тем: круглая кнопка справа по центру экрана (на телефоне — справа внизу).
 * По нажатию раскрываются три кружка; выбор запоминается в браузере.
 */
export default function ThemeSwitcher() {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  // Цвет строки браузера — по текущей теме (саму тему не трогаем: её уже включил скрипт в <head>).
  useEffect(() => {
    const bg = THEMES.find((t) => t.id === theme)?.bg;
    if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
  }, [theme]);

  // Закрываем по клику мимо и по Esc.
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as Element).closest(".theme-switch")) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);

  const choose = chooseTheme;

  return (
    <div className={`theme-switch ${open ? "is-open" : ""}`}>
      <button
        type="button"
        className="theme-toggle"
        aria-expanded={open}
        aria-label="Тема сайта"
        title="Тема"
        onClick={() => setOpen((o) => !o)}
      >
        {/* Половинка круга — значок «тема». */}
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
          <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M7 1a6 6 0 0 1 0 12z" fill="currentColor" />
        </svg>
      </button>
      <div className="theme-dots" role="group" aria-label="Выбор темы">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            className="theme-dot"
            aria-pressed={theme === t.id}
            aria-label={t.label}
            title={t.label}
            tabIndex={open ? 0 : -1}
            onClick={() => choose(t.id)}
            style={{ "--dot-bg": t.bg, "--dot-fg": t.fg } as React.CSSProperties}
          >
            <span />
          </button>
        ))}
      </div>
    </div>
  );
}
