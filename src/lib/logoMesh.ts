import * as THREE from "three";
import { LOGO_BEVEL, LOGO_DEPTH, LOGO_OUTLINES, type Pt } from "@/lib/logoGeometry";

/**
 * 3D-слеш из плоского контура: выдавливание на глубину LOGO_DEPTH с фаской.
 * Фаска срезается внутрь контура (bevelOffset = −bevelSize), поэтому внешний силуэт
 * совпадает с LOGO_OUTLINES точно — это проверяет scripts/verify-logo.ts.
 * Геометрия отцентрована по глубине: z от −LOGO_DEPTH/2 до +LOGO_DEPTH/2.
 */
export function makeSlashGeometry(outline: Pt[]): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Shape ждёт обход против часовой стрелки — идём по контуру в обратном порядке.
  const ccw = [...outline].reverse();
  shape.moveTo(ccw[0][0], ccw[0][1]);
  for (const [x, y] of ccw.slice(1)) shape.lineTo(x, y);
  shape.closePath();

  const core = LOGO_DEPTH - 2 * LOGO_BEVEL;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: core,
    bevelEnabled: true,
    bevelThickness: LOGO_BEVEL,
    bevelSize: LOGO_BEVEL,
    bevelOffset: -LOGO_BEVEL,
    bevelSegments: 4,
    curveSegments: 1,
  });
  geo.translate(0, 0, -core / 2);
  geo.computeBoundingBox();
  return geo;
}

/** Все три слеша слева направо. */
export function makeLogoGeometries(): THREE.BufferGeometry[] {
  return LOGO_OUTLINES.map(makeSlashGeometry);
}
