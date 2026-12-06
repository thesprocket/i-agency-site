"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CONSENT_OPEN, consentSnapshot, parseConsent, saveConsent, subscribeConsent, type Choice } from "@/lib/consent";

/**
 * Плашка согласия с политикой конфиденциальности. Не блокирует сайт: пока выбора нет, страница работает,
 * статистика не собирается. На главной ждёт конец вступления, чтобы не перекрывать его.
 */
export default function ConsentBanner() {
  const choice = parseConsent(useSyncExternalStore(subscribeConsent, consentSnapshot, () => null));
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem("ia-intro-seen") === "1";
    } catch {}
    const id = window.setTimeout(() => setReady(true), pathname === "/" && !seen ? 5200 : 900);
    return () => window.clearTimeout(id);
  }, [pathname]);

  useEffect(() => {
    const open = () => setReopened(true);
    window.addEventListener(CONSENT_OPEN, open);
    return () => window.removeEventListener(CONSENT_OPEN, open);
  }, []);

  const decide = (c: Choice) => {
    saveConsent(c);
    setReopened(false);
  };

  if (!reopened && (choice !== null || !ready)) return null;

  return (
    <div className="consent" role="region" aria-label="Согласие с политикой конфиденциальности">
      <p>
        Нажимая «Принять», вы соглашаетесь с{" "}
        <Link href="/privacy" className="link-u">
          политикой конфиденциальности
        </Link>{" "}
        и с тем, что мы считаем посещения собственной статистикой: без cookie, сторонних сервисов и IP-адресов. «Только
        необходимое» — статистика не собирается, сайт работает полностью.
      </p>
      <div className="consent-actions">
        <button type="button" className="btn-primary" onClick={() => decide("all")}>
          Принять
        </button>
        <button type="button" className="btn-ghost" onClick={() => decide("necessary")}>
          Только необходимое
        </button>
      </div>
    </div>
  );
}
