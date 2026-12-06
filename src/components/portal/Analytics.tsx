"use client";

import { useEffect, useMemo, useState } from "react";
import Chart from "./Chart";
import { GOAL_NAMES, api, fmtDuration, fmtNum, fmtPct, type AnalyticsStats, type Breakdown } from "@/lib/portal";

const PRESETS = [
  { days: 1, label: "Сутки" },
  { days: 7, label: "7 дней" },
  { days: 30, label: "30 дней" },
  { days: 90, label: "90 дней" },
  { days: 365, label: "Год" },
];

const dayStart = (s: string) => new Date(`${s}T00:00:00`).getTime();
const toInput = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * Отчёт собственной аналитики: показатели, графики за период, источники и UTM, устройства, браузеры, ОС,
 * география, популярные страницы, цели. endpoint — /api/cabinet/analytics или /api/admin/analytics?project=ID.
 */
export default function Analytics({ endpoint }: { endpoint: string }) {
  const [days, setDays] = useState<number | null>(30);
  const [custom, setCustom] = useState(() => ({ from: toInput(Date.now() - 29 * 86400_000), to: toInput(Date.now()) }));
  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const query = useMemo(() => {
    const p = new URLSearchParams({ tz: String(-new Date().getTimezoneOffset()) });
    if (days) p.set("days", String(days));
    else {
      p.set("from", String(dayStart(custom.from)));
      p.set("to", String(dayStart(custom.to) + 86400_000));
    }
    return `${endpoint}${endpoint.includes("?") ? "&" : "?"}${p}`;
  }, [endpoint, days, custom]);

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(() => {
      setLoading(true);
      api<{ stats: AnalyticsStats }>(query)
        .then((r) => alive && (setStats(r.stats), setError(null)))
        .catch((e: Error) => alive && setError(e.message))
        .finally(() => alive && setLoading(false));
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [query]);

  const labels = useMemo(
    () =>
      stats?.series.map((p) =>
        new Date(p.t).toLocaleString("ru-RU", stats.bucket === "hour" ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" }),
      ) ?? [],
    [stats],
  );

  const t = stats?.totals;
  const empty = stats && t!.pageviews === 0 && t!.goals === 0;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((p) => (
          <button key={p.days} type="button" className={`btn-sm ${days === p.days ? "is-on" : ""}`} onClick={() => setDays(p.days)}>
            {p.label}
          </button>
        ))}
        <button type="button" className={`btn-sm ${days === null ? "is-on" : ""}`} onClick={() => setDays(null)}>
          Свой период
        </button>
        {days === null && (
          <span className="flex flex-wrap items-center gap-2">
            <input type="date" className="input !w-auto !py-1.5 !text-[13px]" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="С даты" />
            <span className="muted">—</span>
            <input type="date" className="input !w-auto !py-1.5 !text-[13px]" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="По дату" />
          </span>
        )}
        {loading && <span className="muted text-[13px]">Обновляем…</span>}
      </div>

      {error && <p className="form-error mt-6">{error}</p>}

      {stats && t && (
        <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          {empty && (
            <p className="card mt-6 text-[14px] leading-relaxed">
              За этот период посещений нет. Если сайт только что подключён, первые данные появятся после первых визитов.
            </p>
          )}

          <div className="kpis mt-6">
            <Kpi label="Посетители" value={fmtNum(t.visitors)} />
            <Kpi label="Визиты (сессии)" value={fmtNum(t.sessions)} />
            <Kpi label="Просмотры" value={fmtNum(t.pageviews)} />
            <Kpi label="Цели" value={fmtNum(t.goals)} />
            <Kpi label="Отказы" value={fmtPct(t.bounceRate)} hint="Визит с одной страницей короче 15 секунд" />
            <Kpi label="Время на сайте" value={fmtDuration(t.avgSessionSec)} hint="Среднее за визит" />
            <Kpi label="Глубина" value={t.pagesPerSession.toFixed(1).replace(".", ",")} hint="Страниц за визит" />
            <Kpi label="Конверсия" value={t.sessions ? fmtPct(t.conversion) : "—"} hint="Визиты с целью" />
          </div>

          <section className="card mt-4">
            <p className="eyebrow">Посещаемость</p>
            <div className="mt-5">
              <Chart
                labels={labels}
                series={[
                  { key: "v", label: "Посетители", values: stats.series.map((p) => p.visitors) },
                  { key: "s", label: "Визиты", values: stats.series.map((p) => p.sessions), dashed: true },
                  { key: "pv", label: "Просмотры", values: stats.series.map((p) => p.pageviews) },
                ]}
              />
            </div>
          </section>

          <div className="grid-2 mt-4">
            <Bars title="Источники трафика" data={stats.sources} />
            <section className="card">
              <p className="eyebrow">Цели</p>
              {stats.goals.length ? (
                <>
                  <BarList data={stats.goals.map((g) => ({ label: GOAL_NAMES[g.label] ?? g.label, value: g.value }))} />
                  <div className="mt-6">
                    <Chart height={140} labels={labels} series={[{ key: "g", label: "Цели", values: stats.goalSeries.map((p) => p.goals) }]} />
                  </div>
                </>
              ) : (
                <p className="muted mt-4 text-[14px]">Целей за период нет. Считаются отправки форм и клики по телефону, почте и мессенджерам.</p>
              )}
            </section>
          </div>

          <section className="card mt-4">
            <p className="eyebrow">Популярные страницы</p>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Страница</th>
                    <th className="num">Просмотры</th>
                    <th className="num">Посетители</th>
                    <th className="num">Время</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.pages.map((p) => (
                    <tr key={p.path}>
                      <td className="max-w-[340px] break-all">{p.path}</td>
                      <td className="num">{fmtNum(p.views)}</td>
                      <td className="num">{fmtNum(p.visitors)}</td>
                      <td className="num">{p.avgSec ? fmtDuration(p.avgSec) : "—"}</td>
                    </tr>
                  ))}
                  {stats.pages.length === 0 && (
                    <tr>
                      <td colSpan={4} className="muted">
                        Нет данных
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid-2 mt-4">
            <Bars title="Сайты-источники" data={stats.referrers} emptyText="Переходов с других сайтов нет" />
            <section className="card">
              <p className="eyebrow">UTM-метки</p>
              {stats.utm.length ? (
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>source</th>
                        <th>medium</th>
                        <th>campaign</th>
                        <th className="num">Визиты</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.utm.map((u, i) => (
                        <tr key={i}>
                          <td>{u.source || "—"}</td>
                          <td>{u.medium || "—"}</td>
                          <td className="break-all">{u.campaign || "—"}</td>
                          <td className="num">{fmtNum(u.sessions)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="muted mt-4 text-[14px]">Визитов с UTM-метками нет.</p>
              )}
            </section>
          </div>

          <div className="grid-2 mt-4">
            <Bars title="Устройства" data={stats.devices} />
            <Bars title="Браузеры" data={stats.browsers} />
            <Bars title="Операционные системы" data={stats.os} />
            <Bars title="Страны" data={stats.countries} />
          </div>
          <div className="grid-2 mt-4">
            <Bars title="Регионы (по часовому поясу)" data={stats.regions} />
          </div>
          <p className="muted mt-6 text-[12px] leading-relaxed">
            Данные собирает аналитика I-agency на наших серверах, без сторонних сервисов. Посетители, источники, устройства и
            география считаются по визитам; IP-адреса не хранятся.
          </p>
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="kpi" title={hint}>
      <p className="eyebrow !text-[10px]">{label}</p>
      <p className="kpi-value">{value}</p>
      {hint && <p className="muted mt-1 text-[11px]">{hint}</p>}
    </div>
  );
}

function BarList({ data }: { data: Breakdown }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars">
      {data.map((d) => (
        <div key={d.label} className="bar-row">
          <span className="bar-label" title={d.label}>
            {d.label}
          </span>
          <span className="muted whitespace-nowrap">
            {fmtNum(d.value)} · {fmtPct(d.value / total)}
          </span>
          <span className="bar" aria-hidden>
            <span style={{ width: `${(d.value / max) * 100}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
}

function Bars({ title, data, emptyText = "Нет данных" }: { title: string; data: Breakdown; emptyText?: string }) {
  return (
    <section className="card">
      <p className="eyebrow">{title}</p>
      {data.length ? <BarList data={data} /> : <p className="muted mt-4 text-[14px]">{emptyText}</p>}
    </section>
  );
}
