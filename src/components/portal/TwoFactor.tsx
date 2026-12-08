"use client";

import { useState } from "react";
import { api } from "@/lib/portal";

/*
 * Двухфакторный вход админов (8 декабря 2026, docs/security-plan-2026-12-08.md).
 * TwoFactorSetup — обязательный экран после пароля, пока 2FA не подключена: без неё панель не открывается.
 * RecoveryModal — новые резервные коды взамен старых (по текущему коду из приложения).
 */

type Err = Error & { status?: number; data?: { retryAfter?: number } };
const errText = (e: Err) =>
  e.status === 401
    ? "Код не подошёл. Проверьте, что время на телефоне выставлено автоматически, и введите новый код."
    : e.status === 429
      ? `Слишком много попыток. Подождите ${Math.max(1, Math.ceil((e.data?.retryAfter ?? 900) / 60))} мин.`
      : "Не получилось. Проверьте соединение и попробуйте ещё раз.";

/** Ключ группами по 4 символа — так его легче перепечатать вручную. */
const groups = (s: string) => s.match(/.{1,4}/g)?.join(" ") ?? s;

export function TwoFactorSetup({ login, onDone, onLogout }: { login: string; onDone: () => void; onLogout: () => void }) {
  const [key, setKey] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      setKey(await api<{ secret: string; uri: string }>("/api/admin/2fa", { action: "start" }));
    } catch (e) {
      setError(errText(e as Err));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ codes: string[] }>("/api/admin/2fa", { action: "confirm", code });
      setCodes(r.codes);
    } catch (err) {
      setError(errText(err as Err));
    } finally {
      setBusy(false);
    }
  };

  if (codes) return <RecoveryCodes codes={codes} onClose={onDone} />;

  return (
    <div className="mx-auto max-w-[560px]">
      <p className="eyebrow">I-agency / Панель администратора / {login}</p>
      <h1 className="portal-h1 mt-5">Подключите вход по коду</h1>
      <p className="muted mt-5 text-[15px] leading-relaxed">
        Теперь в панель входят в два шага: пароль и шестизначный код из приложения на телефоне. Так даже украденный
        пароль не откроет панель. Подключается один раз, займёт минуту.
      </p>

      <ol className="card mt-10 flex flex-col gap-6 text-[15px] leading-relaxed">
        <li>
          <span className="eyebrow">Шаг 1</span>
          <p className="mt-2">
            Установите на телефон приложение-аутентификатор: <b>Яндекс Ключ</b>, <b>Google Authenticator</b> или любое другое с
            одноразовыми кодами.
          </p>
        </li>
        <li>
          <span className="eyebrow">Шаг 2</span>
          {!key ? (
            <div className="mt-2">
              <p>Получите личный ключ и добавьте его в приложение.</p>
              <button type="button" className="btn-primary mt-4 !px-6 !py-3" onClick={start} disabled={busy}>
                {busy ? "Секунду…" : "Получить ключ"}
              </button>
            </div>
          ) : (
            <div className="mt-2">
              <p>
                В приложении: «Добавить» → «Ввести ключ вручную». Название — <b>I-agency</b>, ключ — ниже. Если открыли панель с
                телефона, можно просто нажать «Добавить в приложение».
              </p>
              <code className="code-block mt-4 select-all text-center text-[17px] tracking-[0.08em]">{groups(key.secret)}</code>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-sm" onClick={() => navigator.clipboard?.writeText(key.secret)}>
                  Скопировать ключ
                </button>
                <a className="btn-sm" href={key.uri}>
                  Добавить в приложение
                </a>
              </div>
              <p className="muted mt-3 text-[13px]">Ключ никому не пересылайте: с ним можно получать ваши коды.</p>
            </div>
          )}
        </li>
        {key && (
          <li>
            <span className="eyebrow">Шаг 3</span>
            <form className="mt-2 flex flex-col gap-3" onSubmit={confirm}>
              <p>Введите код, который показывает приложение.</p>
              <input
                className="input text-center text-[22px] tracking-[0.3em]"
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                required
              />
              <button type="submit" className="btn-primary justify-center" disabled={busy || code.length !== 6}>
                {busy ? "Проверяем…" : "Подключить"} <span aria-hidden>&nbsp;→</span>
              </button>
            </form>
          </li>
        )}
      </ol>
      {error && (
        <p className="form-error mt-4" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn-sm mt-6" onClick={onLogout}>
        Выйти
      </button>
    </div>
  );
}

/** Резервные коды: показываются один раз. */
function RecoveryCodes({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `I-agency — резервные коды входа (каждый работает один раз):\n${codes.join("\n")}`;
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="rc-title">
      <div className="modal">
        <p className="eyebrow">Показывается один раз</p>
        <h2 id="rc-title" className="portal-h2 mt-3">
          Резервные коды
        </h2>
        <p className="muted mt-3 text-[14px] leading-relaxed">
          Если телефона не будет под рукой, войти можно одним из этих кодов вместо кода из приложения. Каждый код — один раз.
          Сохраните их в менеджер паролей или запишите и держите отдельно от телефона.
        </p>
        <div className="code-block mt-5">
          <ol className="grid grid-cols-2 gap-x-6 gap-y-2 text-[16px]">
            {codes.map((c) => (
              <li key={c} className="whitespace-nowrap">
                {c}
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="btn-primary !px-6 !py-3" onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true))}>
            {copied ? "Скопировано" : "Скопировать"}
          </button>
          <button type="button" className="btn-ghost" onClick={() => (copied || confirm("Вы точно сохранили коды? Больше их не показать.")) && onClose()}>
            Готово
          </button>
        </div>
      </div>
    </div>
  );
}

/** Новые резервные коды по текущему коду из приложения (старые перестают действовать). */
export function RecoveryModal({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (codes) return <RecoveryCodes codes={codes} onClose={onClose} />;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setCodes((await api<{ codes: string[] }>("/api/admin/2fa", { action: "recovery", code })).codes);
    } catch (err) {
      setError(errText(err as Err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="rm-title">
      <form className="modal" onSubmit={submit}>
        <h2 id="rm-title" className="portal-h2">
          Новые резервные коды
        </h2>
        <p className="muted mt-3 text-[14px] leading-relaxed">Введите код из приложения. Старые резервные коды перестанут работать.</p>
        <input
          className="input mt-5 text-center text-[22px] tracking-[0.3em]"
          autoComplete="one-time-code"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          required
        />
        {error && (
          <p className="form-error mt-3" role="alert">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="submit" className="btn-primary !px-6 !py-3" disabled={busy || code.length !== 6}>
            {busy ? "Проверяем…" : "Получить коды"}
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Отмена
          </button>
        </div>
      </form>
    </div>
  );
}
