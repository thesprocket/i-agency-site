/**
 * Согласие посетителя с политикой конфиденциальности и сбором статистики (плашка внизу экрана).
 * Выбор хранится в localStorage (`ia-consent`) вместе с редакцией политики: при новой редакции плашка покажется снова.
 *  - «all» — «Принять»: согласие с политикой и со сбором обезличенной статистики;
 *  - «necessary» — «Только необходимое»: статистика не собирается, сайт работает полностью.
 */
export const CONSENT_KEY = "ia-consent";
/** Редакция политики (дата). Меняем вместе с текстом на странице /privacy. */
export const POLICY_VERSION = "2026-12-06";
export const CONSENT_CHANGE = "ia-consent-change";
export const CONSENT_OPEN = "ia-consent-open";

export type Choice = "all" | "necessary";

/** Разбор сохранённого значения: чужая редакция политики считается отсутствием выбора. */
export function parseConsent(raw: string | null): Choice | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as { v?: string; choice?: string };
    return c.v === POLICY_VERSION && (c.choice === "all" || c.choice === "necessary") ? c.choice : null;
  } catch {
    return null;
  }
}

/** Подписка для useSyncExternalStore: смена выбора здесь или в соседней вкладке. */
export function subscribeConsent(cb: () => void) {
  window.addEventListener(CONSENT_CHANGE, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CONSENT_CHANGE, cb);
    window.removeEventListener("storage", cb);
  };
}

export const consentSnapshot = () => {
  try {
    return localStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
};

export function saveConsent(choice: Choice) {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: POLICY_VERSION, choice, at: Date.now() }));
    // Отказ: стираем идентификаторы статистики, которые могли остаться от прошлого согласия.
    if (choice === "necessary") {
      localStorage.removeItem("ia_vid");
      localStorage.removeItem("ia_sid");
    }
  } catch {}
  window.dispatchEvent(new Event(CONSENT_CHANGE));
}

/** Открыть плашку снова (ссылка «Настройки согласия» в футере): отозвать согласие так же легко, как дать. */
export const openConsent = () => window.dispatchEvent(new Event(CONSENT_OPEN));
