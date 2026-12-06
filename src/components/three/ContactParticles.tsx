"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PointMaterial } from "@react-three/drei";
import { useCallback, useEffect, useRef } from "react";
import * as THREE from "three";
import { useTheme } from "@/components/ThemeSwitcher";

/**
 * 3D для страницы «Контакты» — вариант «Частицы» (выбор руководителя, 5 декабря 2026):
 * сфера из 3200 точек. Точки разлетаются от курсора и собираются обратно.
 * Цвет точек = цвет текста темы, поэтому сфера читается и на светлом, и на тёмном фоне.
 *
 * Интерактив: сфера поворачивается и смещается за курсором, камера даёт лёгкий параллакс;
 * прокрутка доворачивает сферу; клик по пустому месту страницы раскручивает её с пружинкой
 * (клики по ссылкам, кнопкам и полям не считаются).
 */
export const PARTICLE_COUNT = 3200;
const RADIUS = 1;
const PUSH_RADIUS = 0.42; // в единицах сцены: насколько далеко от курсора разлетаются точки
const PUSH = 0.32; // максимальный отлёт точки
/**
 * Холст в SCALE раз больше «рамки» сферы (блок справа на странице) и стоит по её центру:
 * сфера может свободно уезжать за курсором и разлетаться, не упираясь в край холста.
 * Угол обзора увеличен так, что внутри рамки картинка та же, что раньше (fov 35° при z = 4,4).
 */
const SCALE = 2;
const FRAME_FOV = 35;
const FOV = (2 * Math.atan(SCALE * Math.tan(THREE.MathUtils.degToRad(FRAME_FOV / 2))) * 180) / Math.PI;
const INTERACTIVE = "a, button, input, textarea, select, label, [role='button'], [role='radio'], [role='checkbox']";

type Data = { geom: THREE.BufferGeometry; rest: Float32Array; pos: Float32Array; vel: Float32Array };

/** Точки равномерно по сфере (спираль Фибоначчи) с небольшим разбросом по радиусу — для объёма. */
function makeSphere(): Data {
  const rest = new Float32Array(PARTICLE_COUNT * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const y = 1 - (i / (PARTICLE_COUNT - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * golden;
    // Детерминированный «шум» вместо Math.random: сфера одинаковая при каждом заходе.
    const jitter = 1 + Math.sin(i * 12.9898) * 0.035;
    rest[i * 3] = Math.cos(a) * r * RADIUS * jitter;
    rest[i * 3 + 1] = y * RADIUS * jitter;
    rest[i * 3 + 2] = Math.sin(a) * r * RADIUS * jitter;
  }
  const pos = rest.slice();
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return { geom, rest, pos, vel: new Float32Array(PARTICLE_COUNT * 3) };
}

function Sphere({ reduce }: { reduce: boolean }) {
  const data = useRef<Data | null>(null);
  const group = useRef<THREE.Group>(null!);
  const material = useRef<THREE.PointsMaterial>(null!);
  const pointer = useRef({ x: 0, y: 0, mix: 0, inside: false });
  const spin = useRef({ angle: 0, target: 0, vel: 0 });
  const scroll = useRef(0);
  const theme = useTheme();
  const { gl, invalidate } = useThree();

  const attach = useCallback((pts: THREE.Points | null) => {
    if (!pts) return;
    data.current = makeSphere();
    pts.geometry = data.current.geom;
  }, []);

  // Цвет точек = цвет текста текущей темы.
  useEffect(() => {
    const fg = getComputedStyle(document.documentElement).getPropertyValue("--white").trim();
    if (fg && material.current) material.current.color.set(fg);
    invalidate();
  }, [theme, invalidate]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      // Координаты курсора — относительно «рамки» сферы (холст в SCALE раз больше и стоит по её центру),
      // поэтому движение сферы такое же, как было с холстом размером с рамку.
      pointer.current.x = (((e.clientX - r.left) / r.width) * 2 - 1) * SCALE;
      pointer.current.y = -(((e.clientY - r.top) / r.height) * 2 - 1) * SCALE;
      pointer.current.inside = true;
    };
    const onLeave = () => (pointer.current.inside = false);
    const onScroll = () => (scroll.current = window.scrollY);
    // Клик по пустому месту страницы: ещё один оборот, пружина даёт лёгкий перелёт.
    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest?.(INTERACTIVE)) return;
      spin.current.target += Math.PI * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [gl]);

  const ray = useRef(new THREE.Raycaster());
  const hit = useRef(new THREE.Vector3());
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0));
  const inv = useRef(new THREE.Matrix4());

  useFrame((state, rawDelta) => {
    const d = data.current;
    if (!d || reduce) return;
    const delta = Math.min(rawDelta, 1 / 30);
    const p = pointer.current;
    const g = group.current;
    const k = 1 - Math.exp(-3 * delta);

    // Пружина вращения от клика (недодемпфированная: чуть перелетает и возвращается).
    const s = spin.current;
    const stiff = 26;
    s.vel += ((s.target - s.angle) * stiff - s.vel * 2 * Math.sqrt(stiff) * 0.55) * delta;
    s.angle += s.vel * delta;

    // Поворот и смещение за курсором, доворот от прокрутки, медленное собственное вращение.
    const t = state.clock.elapsedTime;
    const camera = state.camera;
    const ry = p.x * 0.5 + t * 0.08 + scroll.current * 0.0012 + s.angle;
    g.rotation.y += (ry - g.rotation.y) * Math.min(1, k * 2);
    g.rotation.x += (-p.y * 0.3 - g.rotation.x) * k;
    g.position.x += (p.x * 0.12 - g.position.x) * k;
    g.position.y += (p.y * 0.08 - g.position.y) * k;
    camera.position.x += (p.x * 0.25 - camera.position.x) * k;
    camera.position.y += (p.y * 0.18 - camera.position.y) * k;
    camera.lookAt(0, 0, 0);

    // Курсор → точка на плоскости через центр сферы → в координаты сферы.
    p.mix += ((p.inside ? 1 : 0) - p.mix) * k;
    ray.current.setFromCamera(new THREE.Vector2(p.x / SCALE, p.y / SCALE), camera);
    const ok = ray.current.ray.intersectPlane(plane.current, hit.current);
    g.updateMatrixWorld();
    inv.current.copy(g.matrixWorld).invert();
    const h = ok ? hit.current.applyMatrix4(inv.current) : null;

    // Точки отталкиваются от курсора и пружиной возвращаются на место.
    const { rest, pos, vel } = d;
    const spring = 38;
    const damp = 2 * Math.sqrt(spring) * 0.8;
    for (let i = 0; i < PARTICLE_COUNT * 3; i += 3) {
      let tx = rest[i];
      let ty = rest[i + 1];
      let tz = rest[i + 2];
      if (h) {
        const dx = rest[i] - h.x;
        const dy = rest[i + 1] - h.y;
        const dist = Math.hypot(dx, dy);
        if (dist < PUSH_RADIUS * 2.5) {
          const f = Math.exp(-((dist / PUSH_RADIUS) ** 2)) * PUSH * p.mix;
          const n = dist || 1;
          tx += (dx / n) * f;
          ty += (dy / n) * f;
          tz += f * 0.6 * Math.sign(rest[i + 2] || 1);
        }
      }
      for (let a = 0; a < 3; a++) {
        const target = a === 0 ? tx : a === 1 ? ty : tz;
        vel[i + a] += ((target - pos[i + a]) * spring - vel[i + a] * damp) * delta;
        pos[i + a] += vel[i + a] * delta;
      }
    }
    d.geom.attributes.position.needsUpdate = true;
  });

  return (
    <group ref={group}>
      <points ref={attach}>
        <PointMaterial ref={material} size={0.018} sizeAttenuation transparent depthWrite={false} opacity={0.9} />
      </points>
    </group>
  );
}

export default function ContactParticles() {
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="orb-canvas">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 4.4], fov: FOV }}
        gl={{ antialias: true, alpha: true }}
        frameloop={reduce ? "demand" : "always"}
        // Холст заходит под текст и квиз: клики должны проходить сквозь него (курсор слушаем на window).
        style={{ pointerEvents: "none" }}
      >
        <Sphere reduce={reduce} />
      </Canvas>
    </div>
  );
}
