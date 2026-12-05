"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Float, Lightformer, MeshDistortMaterial } from "@react-three/drei";
import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * 3D для страницы «Контакты»: капля жидкого полированного серебра.
 * Медленно «дышит», парит и поворачивается за курсором. Палитра — серебро на чёрном.
 */
function Blob() {
  const mesh = useRef<THREE.Mesh>(null!);
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useFrame((state, delta) => {
    const m = mesh.current;
    const t = state.clock.elapsedTime;
    const k = 1 - Math.exp(-3 * delta);
    m.rotation.y += (pointer.current.x * 0.6 + t * 0.15 - m.rotation.y) * k;
    m.rotation.x += (-pointer.current.y * 0.4 - m.rotation.x) * k;
  });

  return (
    <Float speed={1.4} rotationIntensity={0.2} floatIntensity={0.6}>
      <mesh ref={mesh}>
        <icosahedronGeometry args={[1, 64]} />
        <MeshDistortMaterial
          color="#ececee"
          metalness={1}
          roughness={0.16}
          distort={0.38}
          speed={1.6}
          envMapIntensity={1.2}
        />
      </mesh>
    </Float>
  );
}

export default function ContactOrb() {
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0, 4.2], fov: 35 }}
      gl={{ antialias: true, alpha: true }}
      frameloop={reduce ? "demand" : "always"}
    >
      <Blob />
      {/* Студийный свет, как у логотипа: только отражения. */}
      <Environment resolution={256}>
        {/* Серый фон окружения: капля читается как серебро, а не как чёрное стекло. */}
        <color attach="background" args={["#3a3a3c"]} />
        <Lightformer form="ring" intensity={2.4} position={[0, 0, 7]} scale={4} />
        <Lightformer form="rect" intensity={2} position={[0, 4, 2]} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={3} position={[-5, 0.5, 1.5]} scale={[0.8, 12, 1]} />
        <Lightformer form="rect" intensity={2} position={[5, -0.5, -1]} scale={[0.6, 12, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[0, -3, 3]} scale={[10, 1.5, 1]} />
        <Lightformer form="rect" intensity={2.5} position={[0, 0, -6]} scale={[10, 0.6, 1]} />
        {/* Свет со стороны зрителя: зеркальная капля отражает то, что перед ней. */}
        <Lightformer form="rect" intensity={1.6} position={[0, 2.5, 6]} scale={[12, 4, 1]} />
        <Lightformer form="rect" intensity={0.5} position={[0, -2.5, 6]} scale={[12, 3, 1]} />
        <Lightformer form="rect" intensity={2.2} position={[-4.5, 0, 4]} scale={[1, 10, 1]} />
      </Environment>
    </Canvas>
  );
}
