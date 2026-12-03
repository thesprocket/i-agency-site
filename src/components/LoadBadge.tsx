"use client";

import { useState } from "react";

function measure(): string | null {
  if (typeof performance === "undefined") return null;
  const nav = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  if (!nav || nav.domContentLoadedEventEnd <= 0) return null;
  const sec = (nav.domContentLoadedEventEnd / 1000).toFixed(2).replace(".", ",");
  return `Загружено за ${sec} с`;
}

/**
 * Честный замер: за сколько браузер реально загрузил страницу.
 * Рендерится только на клиенте, после интро.
 */
export default function LoadBadge() {
  const [text] = useState(measure);
  if (!text) return null;
  return (
    <span className="flex items-center gap-2">
      <span className="live-dot" aria-hidden />
      {text}
    </span>
  );
}
