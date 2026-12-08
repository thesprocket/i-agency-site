"use client";

import { useState } from "react";
import { api } from "@/lib/portal";

type Props = {
  endpoint: string;
  eyebrow: string;
  title: React.ReactNode;
  hint: React.ReactNode;
  onDone: () => void;
};

type Err = Error & { status?: number; data?: { retryAfter?: number; error?: string; triesLeft?: number } };

/**
 * Форма входа. Лимиты попыток проверяет сервер; здесь только понятные сообщения.
 * У админов второй шаг: сервер отвечает { step: "code", ticket } — просим код из приложения или резервный код.
 */
export default function LoginForm({ endpoint, eyebrow, title, hint, onDone }: Props) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const tooMany = (e: Err) => `Слишком много попыток. Попробуйте снова через ${Math.max(1, Math.ceil((e.data?.retryAfter ?? 900) / 60))} мин.`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ step?: string; ticket?: string }>(endpoint, { login, password });
      setPassword("");
      if (r.step === "code" && r.ticket) {
        setTicket(r.ticket);
        setCode("");
      } else onDone();
    } catch (err) {
      const e2 = err as Err;
      if (e2.status === 429) setError(tooMany(e2));
      else if (e2.status === 401) setError("Неверный логин или пароль.");
      else setError("Не получилось войти. Проверьте соединение и попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(endpoint, { ticket, code });
      setTicket(null);
      onDone();
    } catch (err) {
      const e2 = err as Err;
      if (e2.status === 410) {
        setTicket(null);
        setError("Время на ввод кода вышло или было много ошибок. Войдите заново.");
      } else if (e2.status === 429) setError(tooMany(e2));
      else if (e2.status === 401)
        setError(`Код не подошёл. Осталось попыток: ${e2.data?.triesLeft ?? "—"}. Проверьте, что время на телефоне точное.`);
      else setError("Не получилось войти. Проверьте соединение и попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[460px]">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="portal-h1 mt-5">{title}</h1>
      <p className="muted mt-5 text-[15px] leading-relaxed">
        {ticket ? "Откройте приложение-аутентификатор и введите шестизначный код для I-agency. Если телефона нет под рукой — введите один из резервных кодов." : hint}
      </p>
      {ticket ? (
        <form className="card mt-10 flex flex-col gap-4" onSubmit={submitCode}>
          <label className="flex flex-col gap-2">
            <span className="eyebrow">Код из приложения</span>
            <input
              className="input text-center text-[22px] tracking-[0.3em]"
              name="one-time-code"
              autoComplete="one-time-code"
              inputMode="text"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={11}
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn-primary mt-2 justify-center" disabled={busy}>
            {busy ? "Проверяем…" : "Войти"} <span aria-hidden>&nbsp;→</span>
          </button>
          <button
            type="button"
            className="btn-sm self-center"
            onClick={() => {
              setTicket(null);
              setError(null);
            }}
          >
            ← Ввести логин заново
          </button>
        </form>
      ) : (
        <form className="card mt-10 flex flex-col gap-4" onSubmit={submit}>
          <label className="flex flex-col gap-2">
            <span className="eyebrow">Логин</span>
            <input
              className="input"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="eyebrow">Пароль</span>
            <input
              className="input"
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn-primary mt-2 justify-center" disabled={busy}>
            {busy ? "Входим…" : "Войти"} <span aria-hidden>&nbsp;→</span>
          </button>
        </form>
      )}
    </div>
  );
}
