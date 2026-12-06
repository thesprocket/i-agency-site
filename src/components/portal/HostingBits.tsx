"use client";

import { useEffect, useState } from "react";
import { STATUS_LABELS, type HostingStatus } from "@/lib/hosting-core.mjs";

/** Статус хостинга: цветная точка и подпись (цвета — `.badge.is-*` в globals.css, свои для каждой темы). */
export function StatusBadge({ status }: { status: HostingStatus }) {
  const tone = status === "active" ? "is-ok" : status === "soon" ? "is-warn" : status === "overdue" ? "is-bad" : "";
  return <span className={`badge ${tone}`}>{STATUS_LABELS[status]}</span>;
}

/** Кнопка «Скопировать»: кладёт текст в буфер и на 2 секунды показывает «Скопировано». */
export function CopyButton({ text, label, className = "btn-sm" }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = window.setTimeout(() => setState("idle"), 2000);
    return () => window.clearTimeout(t);
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("fail");
    }
  };
  return (
    <button type="button" className={className} onClick={copy}>
      <span aria-live="polite">{state === "done" ? "Скопировано" : state === "fail" ? "Не удалось — выделите вручную" : label}</span>
    </button>
  );
}
