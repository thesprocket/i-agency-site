import type * as THREE from "three";

/**
 * Связь страниц с общим 3D-холстом (src/components/three/Stage.tsx).
 * Холст один на весь сайт и живёт в layout; страницы только отмечают в разметке, что на них стоит:
 *   data-stage-anchor="logo"   — серебряный знак (главная; место знака считает сам холст);
 *   data-stage-anchor="sphere" — рамка сферы из точек («Контакты»; сфера встаёт точно в рамку).
 * Этот модуль не тянет за собой three.js: его можно подключать на любых страницах.
 */

/** То, чем управляет таймлайн интро: три слеша «///» слева направо, камера и блик. */
export type SceneApi = {
  parts: THREE.Mesh[];
  camera: THREE.PerspectiveCamera;
  glint: THREE.Object3D;
};

/** Страницы, на которых есть 3D. Только на них (при прямом заходе) грузится three.js. */
export const STAGE_ROUTES = ["/", "/contact"];

type Snapshot = {
  /** Объекты сцены для интро; null, пока холст не загрузился. */
  api: SceneApi | null;
  /** Холст упал при создании (например, видеокарта не отдала контекст). */
  failed: boolean;
  /** На экране ничего не осталось — холст можно поставить на паузу. */
  idle: boolean;
};

const SERVER: Snapshot = { api: null, failed: false, idle: false };
let snapshot: Snapshot = SERVER;
const listeners = new Set<() => void>();

function update(patch: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((fn) => fn());
}

export function subscribeStage(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const stageSnapshot = () => snapshot;
export const stageServerSnapshot = () => SERVER;

export function setStageApi(api: SceneApi) {
  if (snapshot.api !== api) update({ api });
}
export function setStageFailed() {
  if (!snapshot.failed) update({ failed: true, api: null });
}
export function setStageIdle(idle: boolean) {
  if (snapshot.idle !== idle) update({ idle });
}

/** Сигналы, которые читает кадр 3D и интро (без перерисовки React). */
export const stageNav = {
  /** Адрес, с которого открыли сайт. */
  initialPath: typeof window === "undefined" ? "" : window.location.pathname,
  /** Был ли хоть один переход по сайту без перезагрузки. */
  moved: false,
  /**
   * Главная просит показать знак сразу целым (идёт интро или первый показ hero):
   * то, что было на экране, рассыпается на месте, превращения в знак нет.
   */
  logoIntro: false,
};

/**
 * Прямоугольник общего 3D-холста на экране. Считать доли и координаты для 3D — только от него, не от window.innerHeight:
 * в Safari на iPhone холст (fixed, inset 0) уходит под полупрозрачную нижнюю панель и выше видимой части окна,
 * и знак в подписи интро съезжал вниз на половину этой разницы (8 декабря 2026).
 */
export function stageRect(): { left: number; top: number; width: number; height: number } {
  const el = typeof document === "undefined" ? null : (document.querySelector<HTMLElement>(".stage-canvas canvas") ?? document.querySelector<HTMLElement>(".stage-canvas"));
  const r = el?.getBoundingClientRect();
  if (r && r.width > 0 && r.height > 0) return { left: r.left, top: r.top, width: r.width, height: r.height };
  return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
}

/** Пришли на страницу переходом по сайту (а не открыли её первой). */
export function arrivedInApp() {
  return stageNav.moved || (typeof window !== "undefined" && window.location.pathname !== stageNav.initialPath);
}
