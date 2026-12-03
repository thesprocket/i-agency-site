"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { LOGO_BOX } from "@/lib/logoShape";
import { motion } from "@/lib/motion";

/** Готовая модель знака. Её форма не меняется — только материал и свет наши. */
const MODEL_URL = "/models/logo-silver.glb";
useGLTF.preload(MODEL_URL);

export type SceneApi = {
  /** Части знака слева направо: [палка «I», «Λ»]. */
  parts: THREE.Mesh[];
  camera: THREE.PerspectiveCamera;
  glint: THREE.Object3D;
};

const ORIGIN = new THREE.Vector3();
const LOGO_W = LOGO_BOX.maxX - LOGO_BOX.minX;
const TOP = LOGO_BOX.maxY;
const BOTTOM = LOGO_BOX.minY;
const { damp, lerp } = THREE.MathUtils;

/**
 * Делит геометрию модели на связные части (палка и «Λ»),
 * каждая часть — отдельная геометрия, отсортированы слева направо.
 */
function splitParts(source: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const geo = source.index ? source.toNonIndexed() : source;
  const pos = geo.getAttribute("position");
  const nor = geo.getAttribute("normal");
  const triCount = pos.count / 3;

  const parent = [...Array(triCount).keys()];
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const owner = new Map<string, number>();
  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const v = t * 3 + k;
      const key = `${pos.getX(v).toFixed(5)},${pos.getY(v).toFixed(5)},${pos.getZ(v).toFixed(5)}`;
      const o = owner.get(key);
      if (o === undefined) owner.set(key, t);
      else parent[find(t)] = find(o);
    }
  }

  const groups = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const r = find(t);
    groups.set(r, [...(groups.get(r) ?? []), t]);
  }

  return [...groups.values()]
    .map((tris) => {
      const p: number[] = [];
      const n: number[] = [];
      for (const t of tris) {
        for (let k = 0; k < 3; k++) {
          const v = t * 3 + k;
          p.push(pos.getX(v), pos.getY(v), pos.getZ(v));
          if (nor) n.push(nor.getX(v), nor.getY(v), nor.getZ(v));
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      if (nor) g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
      else g.computeVertexNormals();
      g.setAttribute("uv", new THREE.Float32BufferAttribute(boxUV(p, g.getAttribute("normal")), 2));
      g.computeBoundingBox();
      return g;
    })
    .sort((a, b) => a.boundingBox!.min.x - b.boundingBox!.min.x);
}

/**
 * В модели нет UV — проецируем по доминирующей оси нормали (box mapping),
 * чтобы на каждую грань легла фактура без растяжений.
 */
function boxUV(p: number[], normals: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const UV_SCALE = 0.55;
  const uv: number[] = [];
  for (let v = 0; v < p.length / 3; v++) {
    const t = v - (v % 3); // нормаль первой вершины треугольника — грань плоская
    const nx = Math.abs(normals.getX(t));
    const ny = Math.abs(normals.getY(t));
    const nz = Math.abs(normals.getZ(t));
    const [x, y, z] = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]];
    if (nz >= nx && nz >= ny) uv.push(x * UV_SCALE, y * UV_SCALE);
    else if (nx >= ny) uv.push(z * UV_SCALE, y * UV_SCALE);
    else uv.push(x * UV_SCALE, z * UV_SCALE);
  }
  return uv;
}

/**
 * Фактура шлифованного серебра: тысячи тонких горизонтальных рисок разной длины и яркости.
 * Генерируется в браузере один раз (детерминированный шум — одинаково у всех).
 */
let brushed: THREE.CanvasTexture | null = null;
function brushedTexture(): THREE.CanvasTexture {
  if (brushed) return brushed;
  const size = 1024;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgb(150,150,150)";
  g.fillRect(0, 0, size, size);
  let seed = 1337;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 16000; i++) {
    const y = rnd() * size;
    const x = rnd() * size;
    const len = 60 + rnd() * 520;
    const v = Math.round(95 + rnd() * 120);
    g.strokeStyle = `rgba(${v},${v},${v},${0.12 + rnd() * 0.38})`;
    g.lineWidth = 0.5 + rnd() * 1.3;
    for (const dx of [0, -size]) {
      g.beginPath();
      g.moveTo(x + dx, y);
      g.lineTo(x + dx + len, y + (rnd() - 0.5) * 0.8);
      g.stroke();
    }
  }
  brushed = new THREE.CanvasTexture(c);
  brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping;
  brushed.colorSpace = THREE.NoColorSpace;
  brushed.anisotropy = 8;
  return brushed;
}

/**
 * Серебро с металлической фактурой: шлифовка (риски в roughness и bump),
 * анизотропный блик вдоль рисок, тонкий лак сверху. Палитра — нейтральные серые.
 */
function makeSilver() {
  const tex = brushedTexture();
  return new THREE.MeshPhysicalMaterial({
    color: "#e9e9eb",
    metalness: 1,
    roughness: 0.62,
    roughnessMap: tex,
    bumpMap: tex,
    bumpScale: 0.35,
    anisotropy: 0.65,
    anisotropyRotation: 0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.08,
    envMapIntensity: 0,
    side: THREE.DoubleSide, // во время «прорисовки» срез открыт — видна внутренняя стенка
  });
}

function World({ onReady }: { onReady: (api: SceneApi) => void }) {
  const { scene } = useGLTF(MODEL_URL);
  const parts = useMemo(() => {
    let mesh: THREE.Mesh | undefined;
    scene.traverse((o) => {
      if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
    });
    return mesh ? splitParts(mesh.geometry) : [];
  }, [scene]);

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
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useFrame((state, delta) => {
    const vp = state.viewport.getCurrentViewport(state.camera, ORIGIN);
    const wide = vp.width / vp.height >= 0.9;

    // Интро: знак по центру. Hero: справа на десктопе, сверху на мобильном.
    const introScale = Math.min(0.75, (vp.width * 0.55) / LOGO_W);
    const heroScale = wide
      ? Math.min(0.7, (vp.width * 0.34) / LOGO_W)
      : Math.min(0.32, (vp.width * 0.62) / LOGO_W);
    const m = motion.heroMix;
    hero.current.position.set(
      (wide ? vp.width * 0.25 : 0) * m,
      (wide ? 0 : vp.height * 0.27) * m,
      0,
    );
    hero.current.scale.setScalar(lerp(introScale, heroScale, m));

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

    // После интро знак следит за курсором и слегка «дышит».
    const p = motion.pointerMix;
    const t = state.clock.elapsedTime;
    const ry = (motion.px * 0.45 + Math.sin(t * 0.35) * 0.15) * p;
    const rx = -motion.py * 0.25 * p;
    tilt.current.rotation.y = damp(tilt.current.rotation.y, ry, 3.5, delta);
    tilt.current.rotation.x = damp(tilt.current.rotation.x, rx, 3.5, delta);
    tilt.current.position.y = Math.sin(t * 0.9) * 0.05 * p;

    state.camera.lookAt(ORIGIN);
  });

  return (
    <>
      <group ref={hero}>
        <group ref={tilt}>
          {parts.map((geometry, i) => (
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
      <Environment resolution={256} frames={Infinity}>
        <Lightformer form="rect" intensity={1.6} position={[0, 6, 1]} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={3} position={[-6, 0.5, 1.5]} scale={[0.8, 14, 1]} />
        <Lightformer form="rect" intensity={2} position={[6, -0.5, -1]} scale={[0.6, 14, 1]} />
        {/* Фронтальный софтбокс сдвинут вверх: по лицевым граням идёт градиент «хрома». */}
        <Lightformer form="rect" intensity={1.1} position={[0, 3.2, 8]} scale={[14, 4, 1]} />
        <Lightformer form="rect" intensity={0.15} position={[0, -2, 9]} scale={[14, 3, 1]} />
        <Lightformer form="rect" intensity={2.5} position={[0, -3, -6]} scale={[10, 0.6, 1]} />
        {/* Блик, который пробегает по металлу в интро. */}
        <Lightformer
          ref={glint}
          form="rect"
          intensity={9}
          position={[-12, 0, 5]}
          scale={[0.9, 16, 1]}
        />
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
