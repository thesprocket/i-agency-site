/**
 * Темы сайта (решение руководителя, 5 декабря 2026): светлая — основная, тёмная и зелёная — на выбор.
 * Цвета самих тем — в src/app/globals.css (`:root` и `html[data-theme=…]`).
 */
export type ThemeId = "light" | "dark" | "green";

export const THEMES: { id: ThemeId; label: string; bg: string; fg: string }[] = [
  { id: "light", label: "Светлая", bg: "#e9ecef", fg: "#0f1419" },
  { id: "dark", label: "Тёмная", bg: "#000000", fg: "#ffffff" },
  { id: "green", label: "Зелёная", bg: "#0e1a16", fg: "#e8f0ea" },
];

export const DEFAULT_THEME: ThemeId = "light";
export const THEME_KEY = "ia-theme";

/** Прежние названия из хендоффа по палитре тоже понимаем: ?theme=mono / ?theme=emerald. */
export const THEME_ALIASES: Record<string, ThemeId> = { mono: "dark", emerald: "green" };

/** Применить тему к странице: атрибут на <html> и цвет строки браузера на телефонах. */
export function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  if (id === DEFAULT_THEME) root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", id);
  const bg = THEMES.find((t) => t.id === id)?.bg;
  if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
}

/** Текущая тема страницы. */
export function currentTheme(): ThemeId {
  const v = document.documentElement.getAttribute("data-theme");
  return THEMES.some((t) => t.id === v) ? (v as ThemeId) : DEFAULT_THEME;
}

/**
 * Скрипт в <head>: включает сохранённую тему (или ?theme= из ссылки) до первой отрисовки,
 * чтобы не мелькнул другой цвет. Самодостаточный: функции выше в него не попадают.
 */
export const THEME_INIT_SCRIPT = `(function(){try{
var ids=${JSON.stringify(THEMES.map((t) => t.id))},al=${JSON.stringify(THEME_ALIASES)},bg=${JSON.stringify(Object.fromEntries(THEMES.map((t) => [t.id, t.bg])))};
var q=new URLSearchParams(location.search).get("theme");q=al[q]||q;
if(ids.indexOf(q)>=0)localStorage.setItem("${THEME_KEY}",q);
var t=localStorage.getItem("${THEME_KEY}");t=al[t]||t;
if(ids.indexOf(t)<0)t="${DEFAULT_THEME}";
if(t!=="${DEFAULT_THEME}")document.documentElement.setAttribute("data-theme",t);
var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",bg[t]);
}catch(e){}})();`;
