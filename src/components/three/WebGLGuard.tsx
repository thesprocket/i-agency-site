"use client";

import { Component, type ReactNode, useSyncExternalStore } from "react";
import { hasWebGL } from "@/lib/webgl";

type Props = { children: ReactNode; fallback?: ReactNode; onFail?: () => void };

/** Ловит ошибку 3D-холста (например, видеокарта отдала контекст и потеряла его), чтобы не падала вся страница. */
class Boundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail?.();
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}

const noop = () => () => {};

/** Есть ли WebGL (на сервере считаем, что есть: 3D всё равно грузится только в браузере). */
export function useWebGL(): boolean {
  return useSyncExternalStore(noop, hasWebGL, () => true);
}

/** 3D показывается, только если в браузере есть WebGL; иначе — запасной вид (или ничего). */
export default function WebGLGuard({ children, fallback = null, onFail }: Props) {
  const ok = useWebGL();
  if (!ok) return <>{fallback}</>;
  return (
    <Boundary fallback={fallback} onFail={onFail}>
      {children}
    </Boundary>
  );
}
