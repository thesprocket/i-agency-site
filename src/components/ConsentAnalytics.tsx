"use client";

import Script from "next/script";
import { useEffect, useSyncExternalStore } from "react";
import { consentSnapshot, parseConsent, subscribeConsent } from "@/lib/consent";

/**
 * Собственная аналитика I-agency (public/t.js): подключается только после «Принять».
 * Ключ проекта — NEXT_PUBLIC_ANALYTICS_KEY (выдаётся в админке при сдаче сайта).
 * Если посетитель передумал, ставим выключатель window.__iaOff, который читает трекер, — без перезагрузки страницы.
 */
export default function ConsentAnalytics() {
  const choice = parseConsent(useSyncExternalStore(subscribeConsent, consentSnapshot, () => null));
  useEffect(() => {
    (window as unknown as { __iaOff?: boolean }).__iaOff = choice !== "all";
  }, [choice]);
  const key = process.env.NEXT_PUBLIC_ANALYTICS_KEY;
  if (!key || choice !== "all") return null;
  return <Script src="/t.js" data-key={key} strategy="afterInteractive" />;
}
