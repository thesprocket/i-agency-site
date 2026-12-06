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

/** Форма входа. Лимиты попыток проверяет сервер; здесь только понятные сообщения. */
export default function LoginForm({ endpoint, eyebrow, title, hint, onDone }: Props) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(endpoint, { login, password });
      setPassword("");
      onDone();
    } catch (err) {
      const e2 = err as Error & { status?: number; data?: { retryAfter?: number } };
      if (e2.status === 429) {
        const min = Math.max(1, Math.ceil((e2.data?.retryAfter ?? 900) / 60));
        setError(`Слишком много попыток. Попробуйте снова через ${min} мин.`);
      } else if (e2.status === 401) setError("Неверный логин или пароль.");
      else setError("Не получилось войти. Проверьте соединение и попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[460px]">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="portal-h1 mt-5">{title}</h1>
      <p className="muted mt-5 text-[15px] leading-relaxed">{hint}</p>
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
    </div>
  );
}
