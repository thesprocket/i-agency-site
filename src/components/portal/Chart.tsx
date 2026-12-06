"use client";

import { useEffect, useRef, useState } from "react";
import { fmtNum } from "@/lib/portal";

type Series = { key: string; label: string; values: number[]; dashed?: boolean };

/**
 * Линейный график без библиотек: SVG, цвета из темы, подсказка по наведению и касанию.
 * Первая серия — сплошная с заливкой, остальные — линии потоньше.
 */
export default function Chart({ labels, series, height = 220 }: { labels: string[]; series: Series[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  // Ширина графика = ширина блока: подписи остаются читаемыми и на телефоне, и в узкой карточке.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(800);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = height;
  const pad = { l: 36, r: 8, t: 12, b: 26 };
  const n = labels.length;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const nice = niceMax(max);
  const x = (i: number) => pad.l + (n <= 1 ? (W - pad.l - pad.r) / 2 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / nice) * (H - pad.t - pad.b);
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const ticks = Number.isInteger(nice / 2) ? [0, nice / 2, nice] : [0, nice];
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(W / 110))));

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };

  return (
    <div ref={box} className="relative">
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`График: ${series.map((s) => s.label).join(", ")}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">
              {fmtNum(Math.round(t))}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % every === 0 ? (
            <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--muted)">
              {l}
            </text>
          ) : null,
        )}
        {series[0] && n > 0 && (
          <path d={`${path(series[0].values)}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill="var(--white)" opacity="0.07" />
        )}
        {series.map((s, si) => (
          <path
            key={s.key}
            d={path(s.values)}
            fill="none"
            stroke="var(--white)"
            strokeWidth={si === 0 ? 2 : 1.4}
            strokeDasharray={s.dashed ? "5 5" : undefined}
            opacity={si === 0 ? 1 : 0.55}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        ))}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--muted)" strokeWidth="1" />
            {series.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(s.values[hover] ?? 0)} r="4" fill="var(--black)" stroke="var(--white)" strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>
      {hover != null && (
        <div className="chart-tip" style={{ left: `${(x(hover) / W) * 100}%`, top: 0 }}>
          <div className="font-semibold">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.key}>
              <span className="muted">{s.label}: </span>
              {fmtNum(s.values[hover] ?? 0)}
            </div>
          ))}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-4 text-[12px]">
        {series.map((s, si) => (
          <span key={s.key} className="inline-flex items-center gap-2">
            <svg width="22" height="8" aria-hidden>
              <line x1="0" x2="22" y1="4" y2="4" stroke="var(--white)" strokeWidth="2" strokeDasharray={s.dashed ? "4 3" : undefined} opacity={si === 0 ? 1 : 0.55} />
            </svg>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function niceMax(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
