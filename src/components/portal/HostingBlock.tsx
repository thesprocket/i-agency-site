"use client";

import { useCallback, useEffect, useState } from "react";
import { fmtDMY } from "@/lib/hosting-core.mjs";
import { api } from "@/lib/portal";
import type { HostingSite } from "@/lib/server/hosting";
import { CopyButton, StatusBadge } from "./HostingBits";

type Data = { paymentUrl: string; connectUrl: string; sites: HostingSite[] };
type ApiError = Error & { status?: number; data?: { retryAfter?: number } };

/**
 * Блок «Хостинг» в кабинете клиента. Клиент платит за хостинг сам, на сайте Timeweb: мы денег не принимаем.
 * Данные и права проверяет сервер (/api/cabinet/hosting): здесь видны только сайты своего проекта.
 */
export default function HostingBlock() {
  const [data, setData] = useState<Data | null>(null);

  const load = useCallback(() => {
    api<Data>("/api/cabinet/hosting")
      .then(setData)
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = window.setTimeout(load, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  if (!data) return null;
  return (
    <section className="mt-12" aria-labelledby="hosting-title">
      <h2 id="hosting-title" className="portal-h2">
        Хостинг
      </h2>
      <div className="mt-5">
        {data.sites.length === 0 ? (
          <SiteCard site={null} data={data} onData={setData} />
        ) : (
          data.sites.map((s) => <SiteCard key={s.id} site={s} data={data} onData={setData} />)
        )}
      </div>
    </section>
  );
}

function SiteCard({ site, data, onData }: { site: HostingSite | null; data: Data; onData: (d: Data) => void }) {
  return (
    <div className="card">
      {site?.timewebLogin ? <Connected site={site} data={data} onData={onData} /> : <NotConnected site={site} data={data} onData={onData} />}
    </div>
  );
}

function Connected({ site, data, onData }: { site: HostingSite; data: Data; onData: (d: Data) => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const paid = async () => {
    setBusy(true);
    setNote(null);
    try {
      onData(await api<Data>("/api/cabinet/hosting", { action: "paid", siteId: site.id }));
      setNote({ ok: true, text: "Спасибо! Менеджер проверит оплату и обновит дату." });
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 429) {
        const min = Math.max(1, Math.ceil((err.data?.retryAfter ?? 3600) / 60));
        setNote({ ok: true, text: `Уведомление уже отправлено — менеджер проверит оплату. Повторить можно через ${min} мин.` });
      } else setNote({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Сайт</p>
          <p className="portal-h2 mt-2 break-all">{site.domain || "Домен уточняется"}</p>
        </div>
        <StatusBadge status={site.status} />
      </div>

      <dl className="hosting-facts mt-6">
        <div>
          <dt>Оплачено до</dt>
          <dd>
            {fmtDMY(site.paidUntil) || "уточняется"}
            {site.daysLeft != null && site.daysLeft >= 0 && site.daysLeft <= 14 && (
              <span className="muted"> · {site.daysLeft === 0 ? "заканчивается сегодня" : `осталось ${site.daysLeft} дн.`}</span>
            )}
          </dd>
        </div>
        {site.tariff && (
          <div>
            <dt>Тариф</dt>
            <dd>{site.tariff}</dd>
          </div>
        )}
        <div>
          <dt>Логин Timeweb</dt>
          <dd className="flex flex-wrap items-center gap-3">
            <span className="break-all font-mono">{site.timewebLogin}</span>
            <CopyButton text={site.timewebLogin} label="Скопировать логин" />
          </dd>
        </div>
      </dl>

      <div className="mt-6 flex flex-wrap gap-3">
        <a className="btn-primary !px-6 !py-3" href={data.paymentUrl} target="_blank" rel="noopener noreferrer">
          Оплатить хостинг <span aria-hidden>&nbsp;↗</span>
        </a>
        <button type="button" className="btn-ghost !px-6 !py-3" disabled={busy} onClick={paid}>
          {busy ? "Отправляем…" : "Я оплатил"}
        </button>
      </div>
      <p className="muted mt-4 max-w-[64ch] text-[14px] leading-relaxed">
        На сайте Timeweb нажмите «Оплата услуг» вверху страницы, вставьте ваш логин (или домен) и выберите способ оплаты: карта, СБП
        или ЮMoney.
      </p>
      {note && (
        <p className={`mt-3 text-[14px] ${note.ok ? "" : "form-error"}`} role="status">
          {note.text}
        </p>
      )}
    </>
  );
}

function NotConnected({ site, data, onData }: { site: HostingSite | null; data: Data; onData: (d: Data) => void }) {
  const [login, setLogin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const pending = site?.pendingLogin ?? "";

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onData(await api<Data>("/api/cabinet/hosting", { action: "connect", siteId: site?.id ?? null, login }));
      setLogin("");
      setEdit(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {site?.domain && (
            <>
              <p className="eyebrow">Сайт</p>
              <p className="portal-h2 mt-2 break-all">{site.domain}</p>
            </>
          )}
          <p className={`text-[15px] leading-relaxed ${site?.domain ? "muted mt-3" : ""}`}>Хостинг для вашего сайта ещё не подключён.</p>
        </div>
        {site && <StatusBadge status={site.status} />}
      </div>

      {pending && !edit ? (
        <>
          <p className="mt-5 max-w-[64ch] text-[15px] leading-relaxed">
            Логин <span className="break-all font-mono">{pending}</span> отправлен менеджеру и ждёт проверки. Когда его подтвердят, здесь
            появятся дата оплаты и кнопка «Оплатить хостинг».
          </p>
          <button type="button" className="btn-sm mt-4" onClick={() => setEdit(true)}>
            Указать другой логин
          </button>
        </>
      ) : (
        <>
          <div className="mt-6">
            <a className="btn-primary !px-6 !py-3" href={data.connectUrl} target="_blank" rel="noopener noreferrer">
              Подключить хостинг <span aria-hidden>&nbsp;↗</span>
            </a>
          </div>
          <p className="muted mt-4 max-w-[64ch] text-[14px] leading-relaxed">
            Зарегистрируйтесь в Timeweb, выберите тариф и сообщите нам логин аккаунта. Пароль от Timeweb присылать не нужно.
          </p>
          <form className="mt-5 flex max-w-[520px] flex-col gap-3 sm:flex-row" onSubmit={send}>
            <input
              className="input"
              placeholder="Логин аккаунта Timeweb"
              aria-label="Логин аккаунта Timeweb"
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              maxLength={64}
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              required
            />
            <button type="submit" className="btn-ghost shrink-0 justify-center !px-6 !py-3" disabled={busy}>
              {busy ? "Отправляем…" : "Отправить менеджеру"}
            </button>
          </form>
          {error && (
            <p className="form-error mt-3" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </>
  );
}
