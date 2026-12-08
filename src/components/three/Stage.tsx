"use client";

/**
 * Общий 3D-холст сайта («одно 3D-пространство», вариант «превращение на месте»).
 * Живёт в layout и не пересоздаётся при смене страницы. В нём три вещи:
 *   1. Серебряный знак «///» главной: интро, отклик слешей на курсор, клик-оборот.
 *   2. Сфера из точек «Контактов»: разлёт от курсора, поворот, пружина от клика.
 *   3. Облако точек, которое связывает их: знак рассыпается в точки и перетекает в сферу (и обратно),
 *      а на страницах без 3D рассыпается в пыль на месте и гаснет.
 * Что показывать, холст узнаёт по меткам data-stage-anchor в разметке страницы (см. src/lib/stage.ts).
 */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PointMaterial } from "@react-three/drei";
import { Suspense, useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import * as THREE from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { LOGO_BOX, LOGO_DEPTH, LOGO_H } from "@/lib/logoGeometry";
import { makeLogoGeometries } from "@/lib/logoMesh";
import { motion } from "@/lib/motion";
import { STAGE_ROUTES, setStageApi, setStageIdle, stageNav, stageRect, stageSnapshot, subscribeStage } from "@/lib/stage";
import { useTheme } from "@/components/ThemeSwitcher";

const { damp, lerp, clamp, smoothstep, degToRad } = THREE.MathUtils;
const ORIGIN = new THREE.Vector3();
const TMP = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const LOGO_W = LOGO_BOX.maxX - LOGO_BOX.minX;
const TOP = LOGO_BOX.maxY;
const BOTTOM = LOGO_BOX.minY;

/**
 * Число точек сферы и облака. На телефоне то же: замер на «среднем телефоне» (CPU ×4) дал кадр 6,9 мс,
 * как на десктопе, так что уменьшать не понадобилось.
 */
export const PARTICLE_COUNT = 3200;

/* ---------- Сфера: те же числа, что были в ContactParticles ---------- */
const PUSH_RADIUS = 0.42; // насколько далеко от курсора разлетаются точки (в единицах сферы)
const PUSH = 0.32; // максимальный отлёт точки
const POINT_SIZE = 0.018; // размер точки в единицах сферы
const POINT_ALPHA = 0.9;
const DUST_SIZE = 0.55; // размер точки у знака в долях размера точки сферы
/** Сфера радиуса 1 снята «своей» камерой: угол 35° на высоту рамки, расстояние 4,4. */
const FRAME_FOV = 35;
const FRAME_DIST = 4.4;
const TAN_FRAME = Math.tan(degToRad(FRAME_FOV / 2));
const INTERACTIVE = "a, button, input, textarea, select, label, [role='button'], [role='radio'], [role='checkbox']";

type Kind = "logo" | "sphere" | "none";

/**
 * Состояние холста между кадрами. Одно на сайт (холст один), React его не видит.
 * m: 0 — знак, 1 — сфера. d: 0 — объект собран, 1 — рассыпан в пыль и погас.
 */
const rig = {
  kind: "none" as Kind,
  m: 0,
  d: 1,
  placed: false,
  /** Идёт интро: знак показан целым, а прежние точки рассыпаются на месте. */
  force: false,
  /** Сколько кадров подряд на экране пусто (для паузы холста). */
  empty: 0,
  /** Текущая обрезка холста (clip-path) и сам блок холста. */
  clip: "",
  wrap: null as HTMLElement | null,
  /** Место знака в подписи интро (.cap-logo) в долях <canvas>, замер последнего кадра до перехода в hero. */
  capEl: null as HTMLElement | null,
  lockLive: null as { x: number; y: number; h: number } | null,
  /** Рамка сферы на экране: центр и высота в CSS-пикселях; прозрачность из CSS (--orb-alpha). */
  fcx: 0,
  fcy: 0,
  fh: 0,
  alpha: 1,
  alphaStale: true,
  /** Затухание сферы к левому краю (--orb-fade из CSS: 1 — нет, 0 — гаснет полностью) и то, что стоит на холсте. */
  fade: 1,
  fadeNow: 1,
  /** Закреплённая сфера гаснет, когда в экран въезжает подвал: 1 — видна, 0 — погасла. */
  foot: 1,
  footEl: null as HTMLElement | null,
  /** Где указатель был в последний раз (CSS-пиксели); NaN — ещё не двигался. */
  cx: NaN,
  cy: NaN,
  /** Сфера только что появилась: указатель надо заново пересчитать относительно её рамки. */
  resync: true,
  /** Указатель относительно рамки сферы и «сила» разлёта точек. */
  sx: 0,
  sy: 0,
  inside: false,
  push: 0,
  /** Пружина вращения сферы от клика. */
  spin: 0,
  spinTarget: 0,
  spinVel: 0,
  /** Чем нажали в последний раз и держат ли палец на экране. */
  downType: "mouse",
  touching: false,
  /** Отклик на указатель: у мыши всегда 1, у пальца — только пока он на экране. */
  hover: 1,
};

/** Невидимые помощники для расчёта сферы: её группа и «своя» камера (в сцену не входят). */
const sphereGroup = new THREE.Object3D();
const sphereCam = new THREE.PerspectiveCamera(FRAME_FOV, 1, 0.1, 100);
sphereCam.position.set(0, 0, FRAME_DIST);
sphereCam.updateMatrixWorld();
const SPHERE_MATRIX = new THREE.Matrix4(); // точки сферы → мир общей камеры
const LENS = new THREE.Matrix4();
const INV = new THREE.Matrix4();
const RAY = new THREE.Raycaster();
const NDC = new THREE.Vector2();
const HIT = new THREE.Vector3();
const PLANE = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

type Cloud = {
  count: number;
  geom: THREE.BufferGeometry;
  pos: Float32Array; // то, что рисуется (мировые координаты)
  rest: Float32Array; // точки сферы в покое
  sim: Float32Array; // точки сферы с учётом разлёта от курсора
  vel: Float32Array;
  logo: Float32Array; // точки на поверхности слешей (в координатах своего слеша)
  slash: Uint8Array; // к какому слешу относится точка
  delay: Float32Array; // задержка точки: знак «сдувает» слева направо
  swirl: Float32Array; // куда точку относит по дороге
};

function makeCloud(parts: { geometry: THREE.BufferGeometry; cx: number }[]): Cloud {
  const count = PARTICLE_COUNT;
  const rest = new Float32Array(count * 3);
  const logo = new Float32Array(count * 3);
  const slash = new Uint8Array(count);
  const delay = new Float32Array(count);
  const swirl = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  // Детерминированный «шум» вместо Math.random: картинка одинаковая при каждом заходе.
  const rnd = (i: number, s: number) => {
    const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  let seed = 1;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const samplers = parts.map(({ geometry }) => {
    const sampler = new MeshSurfaceSampler(new THREE.Mesh(geometry));
    // В типах three этого метода нет, в коде он есть: свой генератор даёт одинаковые точки при каждом заходе.
    (sampler as unknown as { setRandomGenerator(fn: () => number): void }).setRandomGenerator(random);
    return sampler.build();
  });
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // Сфера: спираль Фибоначчи с небольшим разбросом по радиусу — для объёма.
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * golden;
    const jitter = 1 + Math.sin(i * 12.9898) * 0.035;
    rest.set([Math.cos(a) * r * jitter, y * jitter, Math.sin(a) * r * jitter], i * 3);
    // Знак: точки поровну на трёх слешах.
    const j = i % parts.length;
    samplers[j].sample(v);
    logo.set([v.x, v.y, v.z], i * 3);
    slash[i] = j;
    delay[i] = clamp((parts[j].cx + v.x - LOGO_BOX.minX) / LOGO_W, 0, 1) * 0.6 + rnd(i, 1) * 0.4;
    swirl.set([rnd(i, 2) - 0.5, rnd(i, 3) - 0.5, rnd(i, 4) - 0.2], i * 3);
  }
  const pos = new Float32Array(count * 3);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return { count, geom, pos, rest, sim: rest.slice(), vel: new Float32Array(count * 3), logo, slash, delay, swirl };
}

/** Высота рамки сферы, пока «Контакты» ещё не открывали (те же правила, что у .contact-orb в globals.css). */
const guessFrame = (w: number) => (w < 768 ? w * 0.85 : w < 1180 ? w * 0.5 : clamp(w * 0.44, 320, 680));

/** Какая метка сейчас на экране. Next держит прошлые страницы скрытыми (display: none) — их пропускаем. */
/**
 * Свободная полоса для знака на узком экране, в CSS-пикселях от верха холста: от низа шапки до подписи над заголовком hero.
 * Берётся положение в начале страницы (прокрутка вычитается): знак стоит на месте, текст едет поверх него.
 * Запас — сверху 16 px, снизу 28 px (знак «дышит» и тянется к пальцу). Пересчёт — не чаще раза в 250 мс.
 */
let fitCache: { at: number; h: number; head: number; v: { top: number; bottom: number } | null } = { at: -1e9, h: 0, head: 0, v: null };
function heroFit(h: number) {
  const now = performance.now();
  if (now - fitCache.at < 250 && fitCache.h === h) return fitCache.v;
  const mark = document.querySelector<HTMLElement>("[data-hero-top]");
  const head = document.querySelector<HTMLElement>(".site-header");
  let v: { top: number; bottom: number } | null = null;
  if (mark?.offsetParent && head) {
    // Высоту шапки берём, пока страница не прокручена: при прокрутке шапка становится ниже, а знак прыгать не должен.
    const headH = window.scrollY <= 8 || !fitCache.head ? head.offsetHeight : fitCache.head;
    fitCache.head = headH;
    const top = headH + 16;
    const bottom = mark.getBoundingClientRect().top + window.scrollY - 28;
    // На совсем низком экране полосы может не хватить — тогда знак прячется (bottom ≤ top), а не лезет на текст.
    v = { top, bottom: Math.max(top, bottom) };
  }
  fitCache = { ...fitCache, at: now, h, v };
  return v;
}

function readAnchor(): { kind: Kind; el: HTMLElement | null; rect: DOMRect | null } {
  let logo = false;
  for (const el of document.querySelectorAll<HTMLElement>("[data-stage-anchor]")) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (el.dataset.stageAnchor === "sphere") return { kind: "sphere", el, rect };
    if (el.dataset.stageAnchor === "logo") logo = true;
  }
  return { kind: logo ? "logo" : "none", el: null, rect: null };
}

/**
 * Полированное серебро: гладкий металл с зеркальными отражениями студийного света и тонким лаком.
 * transparent нужен, чтобы знак мог таять при превращении; при непрозрачности 1 картинка та же.
 */
function makeSilver() {
  return new THREE.MeshPhysicalMaterial({
    color: "#ececee",
    metalness: 1,
    roughness: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0,
    transparent: true,
    side: THREE.DoubleSide, // во время «прорисовки» срез открыт — видна внутренняя стенка
  });
}

function World({ reduce }: { reduce: boolean }) {
  const theme = useTheme();
  // Каждый слеш отцентрован по своей оси x, чтобы поворачиваться вокруг себя (отклик на курсор).
  const parts = useMemo(
    () =>
      makeLogoGeometries().map((g) => {
        const cx = (g.boundingBox!.min.x + g.boundingBox!.max.x) / 2;
        g.translate(-cx, 0, 0);
        return { geometry: g, cx };
      }),
    [],
  );
  // Клик по знаку: s — насколько слеши разъехались по глубине, spin — оборот каждого слеша.
  const burst = useRef({ s: 0, spin: [0, 0, 0] });
  const meshes = useRef<THREE.Mesh[]>([]);
  const hero = useRef<THREE.Group>(null!);
  const tilt = useRef<THREE.Group>(null!);
  const glint = useRef<THREE.Mesh>(null!);
  const cloud = useRef<Cloud | null>(null);
  const points = useRef<THREE.Points | null>(null);
  const pointsMat = useRef<THREE.PointsMaterial>(null!);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  const attachPoints = useCallback(
    (pts: THREE.Points | null) => {
      points.current = pts;
      if (!pts) return;
      cloud.current ??= makeCloud(parts);
      pts.geometry = cloud.current.geom;
      pts.frustumCulled = false; // точки считаются сразу в мировых координатах
    },
    [parts],
  );

  // Отдаём объекты сцены таймлайну интро (src/components/Experience.tsx).
  useEffect(() => {
    const list = meshes.current.slice(0, parts.length);
    if (list.length !== parts.length || list.some((m) => !m) || !glint.current) return;
    setStageApi({ parts: list, camera, glint: glint.current });
  }, [camera, parts]);

  // Цвет точек = цвет текста текущей темы.
  useEffect(() => {
    const fg = getComputedStyle(document.documentElement).getPropertyValue("--white").trim();
    if (fg && pointsMat.current) pointsMat.current.color.set(fg);
    rig.alphaStale = true;
  }, [theme]);

  useEffect(() => {
    const track = (e: PointerEvent) => {
      // От холста, а не от окна: на iPhone холст выше видимой части (stageRect)
      const s = stageRect();
      motion.px = ((e.clientX - s.left) / s.width) * 2 - 1;
      motion.py = -(((e.clientY - s.top) / s.height) * 2 - 1);
      // Для сферы курсор считается относительно её рамки.
      rig.cx = e.clientX;
      rig.cy = e.clientY;
      if (rig.kind === "sphere" && rig.fh > 0) {
        rig.sx = (e.clientX - rig.fcx) / (rig.fh / 2);
        rig.sy = -(e.clientY - rig.fcy) / (rig.fh / 2);
      }
      rig.inside = true;
    };
    const onLeave = () => (rig.inside = false);

    // Клик рядом со знаком (после интро): слеши разъезжаются по глубине, по очереди делают
    // оборот вокруг своей оси с равным шагом и собираются обратно.
    // Повторный клик, пока идёт вращение, игнорируется: иначе оборот перезапускался бы с нуля рывком.
    let spinning: gsap.core.Timeline | null = null;
    const burstLogo = () => {
      if (motion.pointerMix < 0.5 || spinning?.isActive()) return;
      const s = stageRect();
      const aspect = s.width / s.height;
      const near = meshes.current.some((mesh) => {
        if (!mesh) return false;
        const c = TMP.set(0, 0, 0).applyMatrix4(mesh.matrixWorld).project(camera);
        const dx = (motion.px - c.x) * aspect;
        const dy = motion.py - c.y;
        return Math.exp(-((dx * dx + dy * dy) / (0.42 * 0.42))) * motion.pointerMix > 0.35;
      });
      if (!near) return;
      const b = burst.current;
      // Медленно и мягко: разъезд 0,7 с, оборот каждого слеша 1,6 с с равным шагом 0,12 с, сборка 0,9 с.
      spinning = gsap.timeline();
      spinning.to(b, { s: 1, duration: 0.7, ease: "power2.out" }, 0);
      [0, 1, 2].forEach((i) =>
        spinning!.fromTo(b.spin, { [i]: 0 }, { [i]: Math.PI * 2, duration: 1.6, ease: "sine.inOut" }, 0.15 + i * 0.12),
      );
      spinning.to(b, { s: 0, duration: 0.9, ease: "power2.inOut" }, 1.5);
    };
    // Клик по пустому месту «Контактов»: ещё один оборот сферы, пружина даёт лёгкий перелёт.
    const spinSphere = (e: Event) => {
      if (rig.kind !== "sphere" || (e.target as Element).closest?.(INTERACTIVE)) return;
      rig.spinTarget += Math.PI * 2;
    };

    const onDown = (e: PointerEvent) => {
      rig.downType = e.pointerType || "mouse";
      track(e);
      if (rig.downType !== "mouse") rig.touching = true;
      // Нажатие на кнопку, ссылку или открытое меню знак не трогает: кнопка «Меню» на телефоне стоит рядом со знаком.
      if (rig.kind === "logo") {
        if (!(e.target as Element).closest?.(`${INTERACTIVE}, #mobile-menu`)) burstLogo();
      }
      // Мышь крутит сферу сразу по нажатию. Палец — по тапу (событие click), чтобы прокрутка её не крутила.
      else if (rig.downType === "mouse") spinSphere(e);
    };
    const onUp = () => {
      rig.touching = false;
      if (rig.downType !== "mouse") rig.inside = false;
    };
    const onClick = (e: MouseEvent) => {
      if (rig.downType !== "mouse") spinSphere(e);
    };
    const onResize = () => (rig.alphaStale = true);

    window.addEventListener("pointermove", track, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("click", onClick);
    window.addEventListener("resize", onResize);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", track);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [camera]);

  useFrame((state, delta) => {
    const cam = state.camera as THREE.PerspectiveCamera;
    const c = cloud.current;
    const dt = Math.min(delta, 1 / 30);
    const t = state.clock.elapsedTime;
    const W = state.size.width;
    const H = state.size.height;

    /* ---------- 1. Что сейчас на странице ---------- */
    const anchor = readAnchor();
    const kind = anchor.kind;
    if (kind === "sphere" && rig.kind !== "sphere") rig.resync = true;
    rig.kind = kind;
    const mTarget = kind === "sphere" ? 1 : kind === "logo" ? 0 : rig.m;
    const dTarget = kind === "none" ? 1 : 0;

    if (!rig.placed) {
      // Первый кадр: объект сразу на месте, без превращения.
      rig.m = mTarget;
      rig.d = dTarget;
      rig.placed = true;
    }
    if (stageNav.logoIntro) {
      // Главная показывает знак сама (интро). Если на экране были точки, они рассыпаются на месте.
      stageNav.logoIntro = false;
      rig.force = rig.d < 0.98 && rig.m > 0.02;
      if (!rig.force) {
        rig.m = 0;
        rig.d = 0;
      }
    }
    if (reduce) {
      // «Уменьшить движение»: без превращения, объект сразу на новом месте.
      rig.m = mTarget;
      rig.d = dTarget;
      rig.force = false;
    } else if (rig.force) {
      rig.d = damp(rig.d, 1, 2.4, dt);
      if (rig.d > 0.98 || kind !== "logo") {
        rig.force = false;
        if (kind === "logo") {
          rig.m = 0;
          rig.d = 0;
        }
      }
    } else {
      // Пока объект рассыпан и невиден, он молча принимает новую форму и собирается уже ею.
      if (rig.d > 0.98 && kind !== "none") rig.m = mTarget;
      rig.m = damp(rig.m, mTarget, 1.9, dt);
      if (Math.abs(rig.m - mTarget) < 0.002) rig.m = mTarget;
      rig.d = damp(rig.d, dTarget, dTarget ? 1.6 : 2.2, dt);
      if (Math.abs(rig.d - dTarget) < 0.002) rig.d = dTarget;
    }
    const { m, d } = rig;

    /* ---------- 2. Знак: место, «прорисовка», отклик на курсор ---------- */
    // Вне главной знак замирает там, где стоял: интро уже свернуло свои значения, а точкам нужно его место.
    if (kind === "logo") {
      const vp = state.viewport.getCurrentViewport(cam, ORIGIN);
      const wide = vp.width / vp.height >= 0.9;

      // Интро: знак по центру. Hero: справа на десктопе, сверху на мобильном.
      const introScale = Math.min(0.75, (vp.width * 0.55) / LOGO_W);
      const heroScale = wide
        ? Math.min(0.7, (vp.width * 0.34) / LOGO_W)
        : Math.min(0.32, (vp.width * 0.62) / LOGO_W);
      // Сборка с подписью: знак уменьшается и встаёт на место, отмеченное в DOM.
      const k = motion.lock;
      // Лицевая грань знака ближе к камере, чем плоскость z = 0, по которой считается viewport,
      // поэтому на экране она чуть крупнее. Делим масштаб и смещение на это увеличение,
      // чтобы лицевая грань встала точно в размеченное место подписи.
      //
      // Место берётся из DOM в каждом кадре (пока не начался переход в hero) и считается от прямоугольника
      // самого <canvas> на экране. На iPhone размеры окна, рамки холста и холста расходятся из-за панелей Safari,
      // и доли, посчитанные один раз от окна, уводили знак с подписи (8 декабря 2026).
      const box = state.gl.domElement.getBoundingClientRect();
      if (k === 0) rig.lockLive = null;
      else if (motion.heroMix < 0.001) {
        rig.capEl = rig.capEl?.isConnected ? rig.capEl : document.querySelector<HTMLElement>(".cap-logo");
        const r = rig.capEl?.getBoundingClientRect();
        if (r && r.height > 0 && box.height > 0) {
          rig.lockLive = {
            x: (r.left + r.width / 2 - (box.left + box.width / 2)) / box.width,
            y: -(r.top + r.height / 2 - (box.top + box.height / 2)) / box.height,
            h: r.height / box.height,
          };
        }
      }
      // Живой замер уже включает сдвиг подписи при печати, поэтому capShift к нему не добавляется.
      const lk = rig.lockLive ?? { x: motion.lockX + motion.capShift, y: motion.lockY, h: motion.lockH };
      const rawScale = (lk.h * vp.height) / LOGO_H;
      const camZ = cam.position.z;
      const near = camZ / (camZ - (LOGO_DEPTH / 2) * rawScale);
      const lockScale = lk.h > 0 ? rawScale / near : introScale;
      const startX = ((lk.x * vp.width) / near) * k;
      const startY = ((lk.y * vp.height) / near) * k;
      const startScale = lerp(introScale, lockScale, k);
      const hm = motion.heroMix;
      // Телефон и планшет стоя: знак сверху, текст hero прижат к низу. На айфоне видимая высота страницы
      // меньше высоты холста (панель Safari), текст стоит выше — и знак перечёркивал подпись над заголовком.
      // Поэтому знак вписывается в полосу между шапкой и подписью hero (data-hero-top), с запасом.
      let heroY = wide ? 0 : vp.height * 0.27;
      let heroS = heroScale;
      if (!wide) {
        const fit = heroFit(box.height);
        if (fit && box.height > 0) {
          // Координаты экрана → холст: от фактического прямоугольника <canvas>, а не от 0 и state.size
          const mid = box.top + box.height / 2;
          const w = vp.height / box.height; // единиц сцены на CSS-пиксель
          const half = (LOGO_H * heroS) / 2 / w; // половина высоты знака в пикселях
          const cy = mid - heroY / w;
          if (cy - half < fit.top || cy + half > fit.bottom) {
            // Знак ниже 40 px уже не читается — убираем его совсем
            const room = fit.bottom - fit.top;
            heroS = room < 40 ? 0.0001 : Math.min(heroS, (room * w) / LOGO_H);
            heroY = (mid - (fit.top + fit.bottom) / 2) * w;
          }
        }
      }
      hero.current.position.set(
        lerp(startX, wide ? vp.width * 0.25 : 0, hm),
        lerp(startY, heroY, hm),
        0,
      );
      hero.current.scale.setScalar(lerp(startScale, heroS, hm));

      // Свет и «прорисовка»: срез идёт сверху вниз в локальных координатах модели.
      meshes.current.forEach((mesh, i) => {
        if (!mesh) return;
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        mat.envMapIntensity = motion.env;
        const r = motion.reveal[i] ?? 1;
        const h = r <= 0 ? TOP + 1 : r >= 1 ? BOTTOM - 1 : TOP - r * (TOP - BOTTOM);
        const plane = mesh.userData.clip as THREE.Plane;
        plane.set(UP, -h).applyMatrix4(mesh.matrixWorld);
      });

      // Отклик на курсор: каждый слеш сам по себе тянется к курсору —
      // ближайший выезжает вперёд и наклоняется к нему, соседние повторяют слабее и с задержкой.
      rig.hover = damp(rig.hover, rig.downType === "mouse" || rig.touching ? 1 : 0, 6, delta);
      const aspect = vp.width / vp.height;
      const SPREAD_X = [-0.75, 0, 0.75];
      const SPREAD_Z = [-0.4, 0.4, 1.2];
      meshes.current.forEach((mesh, i) => {
        if (!mesh) return;
        const p = TMP.set(0, 0, 0).applyMatrix4(mesh.matrixWorld).project(cam);
        const dx = (motion.px - p.x) * aspect;
        const dy = motion.py - p.y;
        const pull = Math.exp(-((dx * dx + dy * dy) / (0.42 * 0.42))) * motion.pointerMix * rig.hover;
        const lag = 7 - i * 1.5; // каждый следующий слеш чуть ленивее — получается волна
        const b = burst.current;
        mesh.position.x = parts[i].cx + SPREAD_X[i] * b.s;
        const u = mesh.userData as { ry?: number; rx?: number; hz?: number };
        u.hz = damp(u.hz ?? 0, 1.1 * pull, lag, delta);
        mesh.position.z = u.hz + SPREAD_Z[i] * b.s;
        u.ry = damp(u.ry ?? 0, dx * 1.3 * pull, lag, delta);
        u.rx = damp(u.rx ?? 0, -dy * 0.9 * pull, lag, delta);
        mesh.rotation.set(u.rx, u.ry + b.spin[i], 0);
      });

      // После интро знак следит за курсором и слегка «дышит».
      const pm = motion.pointerMix;
      const ry = (motion.px * 0.12 * rig.hover + Math.sin(t * 0.35) * 0.08) * pm;
      const rx = -motion.py * 0.08 * pm * rig.hover;
      tilt.current.rotation.y = damp(tilt.current.rotation.y, ry, 3.5, delta);
      tilt.current.rotation.x = damp(tilt.current.rotation.x, rx, 3.5, delta);
      tilt.current.position.y = Math.sin(t * 0.9) * 0.05 * pm;
    }
    cam.lookAt(ORIGIN);

    // Сплошной знак виден, только когда он собран; во время интро — всегда.
    const solid = rig.force ? 1 : (1 - smoothstep(m, 0.02, 0.22)) * (1 - smoothstep(d, 0, 0.15));
    hero.current.visible = solid > 0.003;
    meshes.current.forEach((mesh) => {
      if (mesh) (mesh.material as THREE.MeshPhysicalMaterial).opacity = solid;
    });

    /* ---------- 3. Сфера: место в рамке, вращение, разлёт от курсора ---------- */
    const mainTan = Math.tan(degToRad(cam.fov / 2));
    if (kind === "sphere" && anchor.rect && anchor.el && c) {
      const { rect } = anchor;
      rig.fcx = rect.left + rect.width / 2;
      rig.fcy = rect.top + rect.height / 2;
      rig.fh = rect.height;
      if (rig.resync) {
        // Сфера появилась на странице: она сразу смотрит туда, где стоит курсор мыши.
        // После касания пальцем указателя «нет» — сфера стоит прямо.
        const mouse = rig.downType === "mouse" && Number.isFinite(rig.cx);
        rig.sx = mouse ? (rig.cx - rig.fcx) / (rig.fh / 2) : 0;
        rig.sy = mouse ? -(rig.cy - rig.fcy) / (rig.fh / 2) : 0;
        rig.resync = false;
      }
      if (rig.alphaStale) {
        const a = parseFloat(getComputedStyle(anchor.el).getPropertyValue("--orb-alpha"));
        rig.alpha = Number.isFinite(a) ? a : 1;
        const f = parseFloat(getComputedStyle(anchor.el).getPropertyValue("--orb-fade"));
        rig.fade = Number.isFinite(f) ? f : 1;
        rig.alphaStale = false;
      }
      // Закреплённая сфера (десктоп) не ложится на подвал: пока он поднимается от низа экрана к середине, она гаснет.
      if (rig.fade < 1) {
        if (!rig.footEl?.isConnected || !rig.footEl.offsetParent) {
          rig.footEl = Array.from(document.querySelectorAll<HTMLElement>("footer")).find((el) => el.offsetParent) ?? null;
        }
        const vh = window.innerHeight;
        rig.foot = rig.footEl ? smoothstep(rig.footEl.getBoundingClientRect().top, vh * 0.5, vh) : 1;
      } else rig.foot = 1;

      if (!reduce) {
        const k = 1 - Math.exp(-3 * dt);
        // Пружина вращения от клика (недодемпфированная: чуть перелетает и возвращается).
        const stiff = 26;
        rig.spinVel += ((rig.spinTarget - rig.spin) * stiff - rig.spinVel * 2 * Math.sqrt(stiff) * 0.55) * dt;
        rig.spin += rig.spinVel * dt;

        // Поворот и смещение за курсором, доворот от прокрутки, медленное собственное вращение.
        const g = sphereGroup;
        const ry = rig.sx * 0.5 + t * 0.08 + window.scrollY * 0.0012 + rig.spin;
        g.rotation.y += (ry - g.rotation.y) * Math.min(1, k * 2);
        g.rotation.x += (-rig.sy * 0.3 - g.rotation.x) * k;
        g.position.x += (rig.sx * 0.12 - g.position.x) * k;
        g.position.y += (rig.sy * 0.08 - g.position.y) * k;
        sphereCam.position.x += (rig.sx * 0.25 - sphereCam.position.x) * k;
        sphereCam.position.y += (rig.sy * 0.18 - sphereCam.position.y) * k;
        sphereCam.lookAt(ORIGIN);
        g.updateMatrixWorld();
        sphereCam.updateMatrixWorld();

        // Курсор → точка на плоскости через центр сферы → в координаты сферы.
        rig.push += ((rig.inside ? 1 : 0) - rig.push) * k;
        RAY.setFromCamera(NDC.set(rig.sx, rig.sy), sphereCam);
        const ok = RAY.ray.intersectPlane(PLANE, HIT);
        const h = ok ? HIT.applyMatrix4(INV.copy(g.matrixWorld).invert()) : null;

        // Точки отталкиваются от курсора и пружиной возвращаются на место.
        const { rest, sim, vel } = c;
        const spring = 38;
        const friction = 2 * Math.sqrt(spring) * 0.8;
        for (let i = 0; i < c.count * 3; i += 3) {
          let tx = rest[i];
          let ty = rest[i + 1];
          let tz = rest[i + 2];
          if (h) {
            const dx = rest[i] - h.x;
            const dy = rest[i + 1] - h.y;
            const dist = Math.hypot(dx, dy);
            if (dist < PUSH_RADIUS * 2.5) {
              const f = Math.exp(-((dist / PUSH_RADIUS) ** 2)) * PUSH * rig.push;
              const n = dist || 1;
              tx += (dx / n) * f;
              ty += (dy / n) * f;
              tz += f * 0.6 * Math.sign(rest[i + 2] || 1);
            }
          }
          vel[i] += ((tx - sim[i]) * spring - vel[i] * friction) * dt;
          sim[i] += vel[i] * dt;
          vel[i + 1] += ((ty - sim[i + 1]) * spring - vel[i + 1] * friction) * dt;
          sim[i + 1] += vel[i + 1] * dt;
          vel[i + 2] += ((tz - sim[i + 2]) * spring - vel[i + 2] * friction) * dt;
          sim[i + 2] += vel[i + 2] * dt;
        }
      }

      // Сфера снята «своей» камерой (35° на высоту рамки, расстояние 4,4), как раньше в отдельном холсте.
      // LENS переносит её картинку в общую камеру: масштаб по размеру рамки и сдвиг оптической оси
      // в центр рамки. На экране сфера получается той же, что была, и стоит точно в рамке.
      cam.updateMatrixWorld();
      const depth = cam.position.length() / FRAME_DIST;
      const fit = ((rig.fh / H) * mainTan) / TAN_FRAME;
      const ox = ((rig.fcx - W / 2) * 2 * mainTan) / H;
      const oy = (-(rig.fcy - H / 2) * 2 * mainTan) / H;
      LENS.set(depth * fit, 0, -depth * ox, 0, 0, depth * fit, -depth * oy, 0, 0, 0, depth, 0, 0, 0, 0, 1);
      SPHERE_MATRIX.copy(cam.matrixWorld).multiply(LENS).multiply(sphereCam.matrixWorldInverse).multiply(sphereGroup.matrixWorld);
    }

    /* ---------- 4. Облако точек: сфера, превращение, пыль ---------- */
    const dust = Math.max(smoothstep(m, 0, 0.18), smoothstep(d, 0, 0.12));
    const fade = 1 - smoothstep(d, 0.45, 0.95);
    const alpha = dust * fade * POINT_ALPHA * lerp(1, rig.alpha * rig.foot, m);
    const pts = points.current;
    if (pts && c && pointsMat.current) {
      pts.visible = alpha > 0.003;
      pointsMat.current.opacity = alpha;
      // Размер точки в мире подобран так, чтобы на экране он был тем же, что в прежней сфере.
      const depth = cam.position.length() / FRAME_DIST;
      const frameH = rig.fh > 0 ? rig.fh : guessFrame(W);
      // У знака точки мельче («серебряная пыль»), к сфере вырастают до её обычного размера.
      pointsMat.current.size = POINT_SIZE * 2 * depth * (frameH / H) * lerp(DUST_SIZE, 1, m);

      if (pts.visible) {
        const { pos, sim, logo, slash, delay, swirl, count } = c;
        const s = SPHERE_MATRIX.elements;
        if (m === 1 && d === 0) {
          // Обычная сфера «Контактов».
          for (let i = 0; i < count * 3; i += 3) {
            const x = sim[i];
            const y = sim[i + 1];
            const z = sim[i + 2];
            pos[i] = s[0] * x + s[4] * y + s[8] * z + s[12];
            pos[i + 1] = s[1] * x + s[5] * y + s[9] * z + s[13];
            pos[i + 2] = s[2] * x + s[6] * y + s[10] * z + s[14];
          }
        } else {
          hero.current.updateWorldMatrix(true, true);
          const L = meshes.current.map((mesh) => mesh.matrixWorld.elements);
          // Размах дуги и разлёта пыли — в долях размера объекта (знака или сферы).
          const size = lerp((hero.current.scale.x * LOGO_H) / 2, (depth * (frameH / H) * mainTan) / TAN_FRAME, m);
          for (let n = 0; n < count; n++) {
            const i = n * 3;
            // Превращение знак ↔ сфера: каждая точка со своей задержкой, по короткой дуге.
            const k = smoothstep(clamp(m * 1.7 - delay[n] * 0.7, 0, 1), 0, 1);
            // Рассыпание в пыль: точку относит недалеко в сторону и вверх.
            const kd = smoothstep(clamp(d * 1.6 - delay[n] * 0.6, 0, 1), 0, 1);
            const off = (Math.sin(Math.PI * k) * 0.28 + kd * 0.9) * size;
            let ax = 0;
            let ay = 0;
            let az = 0;
            let bx = 0;
            let by = 0;
            let bz = 0;
            if (k < 1) {
              const l = L[slash[n]];
              const x = logo[i];
              const y = logo[i + 1];
              const z = logo[i + 2];
              ax = l[0] * x + l[4] * y + l[8] * z + l[12];
              ay = l[1] * x + l[5] * y + l[9] * z + l[13];
              az = l[2] * x + l[6] * y + l[10] * z + l[14];
            }
            if (k > 0) {
              const x = sim[i];
              const y = sim[i + 1];
              const z = sim[i + 2];
              bx = s[0] * x + s[4] * y + s[8] * z + s[12];
              by = s[1] * x + s[5] * y + s[9] * z + s[13];
              bz = s[2] * x + s[6] * y + s[10] * z + s[14];
            }
            pos[i] = ax + (bx - ax) * k + swirl[i] * off;
            pos[i + 1] = ay + (by - ay) * k + swirl[i + 1] * off + kd * 0.35 * size;
            pos[i + 2] = az + (bz - az) * k + swirl[i + 2] * off;
          }
        }
        c.geom.attributes.position.needsUpdate = true;
      }
    }

    /* ---------- 5. Холст занимает на экране только то место, где есть 3D ---------- */
    // Текст над холстом браузер сглаживает проще (без субпиксельного сглаживания), поэтому на «Контактах»
    // холст обрезан до области сферы — вдвое больше рамки, как прежний отдельный холст. На главной и
    // во время превращения он во весь экран; когда на экране пусто — скрыт целиком (globals.css).
    let clip = "";
    if (kind === "sphere" && m === 1 && d === 0 && rig.fh > 0) {
      const half = rig.fh; // половина стороны области: рамка плюс по полрамки с каждой стороны
      const px = (v: number) => `${Math.max(0, Math.floor(v))}px`;
      clip = `inset(${px(rig.fcy - half)} ${px(W - rig.fcx - half)} ${px(H - rig.fcy - half)} ${px(rig.fcx - half)})`;
    }
    if (clip !== rig.clip) {
      rig.wrap ??= state.gl.domElement.closest<HTMLElement>(".stage-canvas");
      if (rig.wrap) rig.wrap.style.clipPath = clip;
      rig.clip = clip;
    }

    // Затухание к тексту: чем ближе облако к сфере, тем сильнее точки гаснут к левому краю (маска в globals.css).
    // У знака на главной (m = 0) маски нет вовсе.
    const maskFade = Math.round((1 + (rig.fade - 1) * m) * 50) / 50;
    if (maskFade !== rig.fadeNow) {
      rig.wrap ??= state.gl.domElement.closest<HTMLElement>(".stage-canvas");
      if (rig.wrap) {
        if (maskFade < 1) {
          rig.wrap.style.setProperty("--stage-fade", String(maskFade));
          rig.wrap.dataset.fade = "";
        } else delete rig.wrap.dataset.fade;
      }
      rig.fadeNow = maskFade;
    }

    /* ---------- 6. Пауза, когда на экране пусто ---------- */
    rig.empty = kind === "none" && d === 1 ? rig.empty + 1 : 0;
    setStageIdle(rig.empty > 2);
  });

  return (
    <>
      <group ref={hero}>
        <group ref={tilt}>
          {parts.map(({ geometry }, i) => (
            <mesh
              key={i}
              geometry={geometry}
              ref={(mesh) => {
                if (!mesh) return;
                if (!mesh.userData.clip) {
                  const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TOP + 1));
                  const mat = makeSilver();
                  mat.clippingPlanes = [clip];
                  mesh.material = mat;
                  mesh.userData.clip = clip;
                }
                meshes.current[i] = mesh;
              }}
            />
          ))}
        </group>
      </group>

      <points ref={attachPoints}>
        <PointMaterial ref={pointsMat} size={POINT_SIZE} sizeAttenuation transparent depthWrite={false} opacity={0} />
      </points>

      {/* Студийный свет: только отражения, никаких источников-ламп. */}
      {/* Свет студии неподвижен, поэтому карта отражений считается один раз, а не каждый кадр. */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={1.6} position={[0, 6, 1]} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={3} position={[-6, 0.5, 1.5]} scale={[0.8, 14, 1]} />
        <Lightformer form="rect" intensity={2} position={[6, -0.5, -1]} scale={[0.6, 14, 1]} />
        {/* Фронтальный софтбокс сдвинут вверх: по лицевым граням идёт градиент «хрома». */}
        <Lightformer form="rect" intensity={2} position={[0, 3.2, 8]} scale={[14, 4, 1]} />
        <Lightformer form="rect" intensity={0.5} position={[0, -2, 9]} scale={[14, 3, 1]} />
        <Lightformer form="rect" intensity={2.5} position={[0, -3, -6]} scale={[10, 0.6, 1]} />
        {/* Блик интро выключен (intensity 0): на плоских зеркальных гранях любой бегущий блик
            отражается сразу всей гранью и даёт вспышку. Объект оставлен, потому что его ждёт SceneApi. */}
        <Lightformer ref={glint} form="rect" intensity={0} position={[-12, 0, 5]} scale={[1, 1, 1]} />
      </Environment>
    </>
  );
}

function subscribeHidden(fn: () => void) {
  document.addEventListener("visibilitychange", fn);
  return () => document.removeEventListener("visibilitychange", fn);
}

export default function Stage() {
  const path = usePathname();
  const idle = useSyncExternalStore(subscribeStage, () => stageSnapshot().idle, () => false);
  const hidden = useSyncExternalStore(subscribeHidden, () => document.hidden, () => false);
  const reduce = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  // Холст стоит на паузе, когда вкладка скрыта или когда на странице нет 3D и пыль уже погасла.
  const run = !hidden && (STAGE_ROUTES.includes(path) || !idle);
  return (
    <div className="stage-canvas" data-running={run} aria-hidden>
      <Canvas
        dpr={[1, 2]}
        frameloop={run ? "always" : "never"}
        camera={{ position: [0.5, 0.25, 8], fov: 35, near: 0.1, far: 60 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance", localClippingEnabled: true }}
        onCreated={({ gl }) => {
          gl.localClippingEnabled = true;
        }}
        // Холст лежит под текстом: клики проходят сквозь него, указатель слушаем на window.
        style={{ pointerEvents: "none" }}
      >
        <Suspense fallback={null}>
          <World reduce={reduce} />
        </Suspense>
      </Canvas>
    </div>
  );
}
