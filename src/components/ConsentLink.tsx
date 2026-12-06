"use client";

import { openConsent } from "@/lib/consent";

/** Ссылка в футере: открыть плашку согласия и изменить выбор. */
export default function ConsentLink({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={openConsent}>
      Настройки согласия
    </button>
  );
}
