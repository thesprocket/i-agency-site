/**
 * Подсказка для шапки: вошёл ли посетитель в кабинет или в панель администратора.
 * Это только подпись кнопки («Войти» → «Кабинет»), а не проверка прав: права проверяет сервер по cookie входа.
 * Хранится в localStorage (ключ `ia-auth`), чтобы шапка не опрашивала сервер на каждой странице.
 */
import { useSyncExternalStore } from "react";

export type AuthKind = "client" | "admin";
const KEY = "ia-auth";
const EVENT = "ia-auth";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

/** Отметить вход или выход. Кабинет и панель вызывают это после ответа сервера. */
export function setAuthHint(kind: AuthKind, on: boolean) {
  const set = new Set(read().split(",").filter((k) => k === "client" || k === "admin"));
  if (on === set.has(kind)) return;
  if (on) set.add(kind);
  else set.delete(kind);
  try {
    if (set.size) localStorage.setItem(KEY, [...set].sort().join(","));
    else localStorage.removeItem(KEY);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

/** Куда ведёт кнопка в шапке и что на ней написано. */
export function useAuthLink(path: string): { href: string; label: string; menuLabel: string; signedIn: boolean } {
  const hint = useSyncExternalStore(subscribe, read, () => "");
  const admin = hint.includes("admin");
  const client = hint.includes("client");
  if (admin && (!client || path === "/admin")) return { href: "/admin", label: "Панель", menuLabel: "Панель администратора", signedIn: true };
  if (client) return { href: "/cabinet", label: "Кабинет", menuLabel: "Открыть кабинет", signedIn: true };
  return { href: "/cabinet", label: "Войти", menuLabel: "Войти в кабинет", signedIn: false };
}
