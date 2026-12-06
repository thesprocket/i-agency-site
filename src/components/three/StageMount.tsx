"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import WebGLGuard from "@/components/three/WebGLGuard";
import { STAGE_ROUTES, setStageFailed, stageNav } from "@/lib/stage";

const Stage = dynamic(() => import("@/components/three/Stage"), { ssr: false });

/**
 * Подключает общий 3D-холст (см. Stage.tsx). three.js тяжёлый, поэтому холст грузится,
 * только когда человек попал на страницу с 3D (главная, «Контакты»). После этого он остаётся
 * на всех страницах: знак и сфера превращаются друг в друга и рассыпаются при уходе.
 * Без WebGL холста нет вовсе: на главной тогда стоит плоский знак (Experience.tsx).
 */
export default function StageMount() {
  const path = usePathname();
  const [loaded, setLoaded] = useState(false);
  if (!loaded && STAGE_ROUTES.includes(path)) setLoaded(true);

  // Запоминаем, что по сайту уже ходили: по возвращении на главную интро не повторяется.
  useEffect(() => {
    if (path !== stageNav.initialPath) stageNav.moved = true;
  }, [path]);

  if (!loaded) return null;
  return (
    <WebGLGuard onFail={setStageFailed}>
      <Stage />
    </WebGLGuard>
  );
}
