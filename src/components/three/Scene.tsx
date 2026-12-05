"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef } from "react";
import gsap from "gsap";
import * as THREE from "three";
import { LOGO_BOX, LOGO_DEPTH, LOGO_H } from "@/lib/logoGeometry";
import { makeLogoGeometries } from "@/lib/logoMesh";
import { motion } from "@/lib/motion";

export type SceneApi = {
  /** Три слеша «///» слева направо. */
  parts: THREE.Mesh[];
  camera: THREE.PerspectiveCamera;
  glint: THREE.Object3D;
};

const ORIGIN = new THREE.Vector3();
const TMP = new THREE.Vector3();
const LOGO_W = LOGO_BOX.maxX - LOGO_BOX.minX;
const TOP = LOGO_BOX.maxY;
const BOTTOM = LOGO_BOX.minY;
const { damp, lerp } = THREE.MathUtils;

/**
 * Полированное серебро (по просьбе руководителя вместо шлифованного): гладкий металл
 * с зеркальными отражениями студийного света и тонким лаком сверху. Палитра — нейтральные серые.
 */
function makeSilver() {
  return new THREE.MeshPhysicalMaterial({
    color: "#ececee",
    metalness: 1,
    roughness: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0,
    side: THREE.DoubleSide, // во время «прорисовки» срез открыт — видна внутренняя стенка
  });
}

function World({ onReady }: { onReady: (api: SceneApi) => void }) {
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
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  useEffect(() => {
    const list = meshes.current.slice(0, parts.length);
    if (list.length !== parts.length || list.some((m) => !m) || !glint.current) return;
    onReady({ parts: list, camera, glint: glint.current });
  }, [camera, onReady, parts]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      motion.px = (e.clientX / window.innerWidth) * 2 - 1;
      motion.py = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    // Клик рядом со знаком (после интро): слеши разъезжаются по глубине, по очереди делают
    // оборот вокруг своей оси с равным шагом и собираются обратно.
    // Повторный клик, пока идёт вращение, игнорируется: раньше он перезапускал оборот с нуля,
    // и слеши рывком возвращались назад — это и выглядело как «рваные кадры».
    let spinning: gsap.core.Timeline | null = null;
    const onDown = () => {
      if (motion.pointerMix < 0.5 || spinning?.isActive()) return;
      const near = meshes.current.some((m) => m && m.userData.hover > 0.35);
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
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
    };
  }, []);

  useFrame((state, delta) => {
    const vp = state.viewport.getCurrentViewport(state.camera, ORIGIN);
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
    const rawScale = (motion.lockH * vp.height) / LOGO_H;
    const camZ = state.camera.position.z;
    const near = camZ / (camZ - (LOGO_DEPTH / 2) * rawScale);
    const lockScale = motion.lockH > 0 ? rawScale / near : introScale;
    const startX = (((motion.lockX + motion.capShift) * vp.width) / near) * k;
    const startY = ((motion.lockY * vp.height) / near) * k;
    const startScale = lerp(introScale, lockScale, k);
    const m = motion.heroMix;
    hero.current.position.set(
      lerp(startX, wide ? vp.width * 0.25 : 0, m),
      lerp(startY, wide ? 0 : vp.height * 0.27, m),
      0,
    );
    hero.current.scale.setScalar(lerp(startScale, heroScale, m));

    // Свет и «прорисовка»: срез идёт сверху вниз в локальных координатах модели.
    meshes.current.forEach((mesh, i) => {
      if (!mesh) return;
      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      mat.envMapIntensity = motion.env;
      const r = motion.reveal[i] ?? 1;
      const h = r <= 0 ? TOP + 1 : r >= 1 ? BOTTOM - 1 : TOP - r * (TOP - BOTTOM);
      const plane = mesh.userData.clip as THREE.Plane;
      plane.set(new THREE.Vector3(0, 1, 0), -h).applyMatrix4(mesh.matrixWorld);
    });

    // Отклик на курсор (выбор руководителя): каждый слеш сам по себе тянется к курсору —
    // ближайший выезжает вперёд и наклоняется к нему, соседние повторяют слабее и с задержкой.
    const aspect = vp.width / vp.height;
    const SPREAD_X = [-0.75, 0, 0.75];
    const SPREAD_Z = [-0.4, 0.4, 1.2];
    meshes.current.forEach((mesh, i) => {
      if (!mesh) return;
      const c = TMP.set(0, 0, 0).applyMatrix4(mesh.matrixWorld).project(state.camera);
      const dx = (motion.px - c.x) * aspect;
      const dy = motion.py - c.y;
      const pull = Math.exp(-((dx * dx + dy * dy) / (0.42 * 0.42))) * motion.pointerMix;
      mesh.userData.hover = pull;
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
    const p = motion.pointerMix;
    const t = state.clock.elapsedTime;
    const ry = (motion.px * 0.12 + Math.sin(t * 0.35) * 0.08) * p; // общий поворот слабый, главное — отклик каждого слеша
    const rx = -motion.py * 0.08 * p;
    tilt.current.rotation.y = damp(tilt.current.rotation.y, ry, 3.5, delta);
    tilt.current.rotation.x = damp(tilt.current.rotation.x, rx, 3.5, delta);
    tilt.current.position.y = Math.sin(t * 0.9) * 0.05 * p;

    state.camera.lookAt(ORIGIN);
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
            отражается сразу всей гранью и даёт вспышку — это и было «мерцание». Объект оставлен,
            потому что его ждёт SceneApi. */}
        <Lightformer ref={glint} form="rect" intensity={0} position={[-12, 0, 5]} scale={[1, 1, 1]} />
      </Environment>
    </>
  );
}

export default function Scene({ onReady }: { onReady: (api: SceneApi) => void }) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0.5, 0.25, 8], fov: 35, near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", localClippingEnabled: true }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
      }}
    >
      <Suspense fallback={null}>
        <World onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
