/**
 * Минимальный разбор логотипа из GLB (без three.js): позиции, индексы,
 * контуры лицевой грани каждой части. Используется скриптами brand и verify.
 */
import { readFileSync } from "node:fs";

export const LOGO_GLB = "public/models/logo-silver.glb";

type Accessor = { bufferView: number; componentType: number; count: number; type: string };
type BufferView = { byteOffset?: number; byteLength: number };

export function readGlb(path = LOGO_GLB) {
  const b = readFileSync(path);
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLen).toString("utf8"));
  const bin = b.subarray(20 + jsonLen + 8);
  const prim = json.meshes[0].primitives[0];
  const read = (index: number) => {
    const a: Accessor = json.accessors[index];
    const v: BufferView = json.bufferViews[a.bufferView];
    const n = a.count * (a.type === "VEC3" ? 3 : 1);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const off = (v.byteOffset ?? 0) + i * 4;
      out.push(a.componentType === 5126 ? bin.readFloatLE(off) : bin.readUInt32LE(off));
    }
    return out;
  };
  return { positions: read(prim.attributes.POSITION), indices: read(prim.indices) };
}

export type Pt = [number, number];

/**
 * Контуры лицевой грани (z = max) для каждой связной части, слева направо.
 * Каждый контур — по часовой стрелке в осях Y-вверх, начиная с левого верхнего угла.
 */
export function frontOutlines(path = LOGO_GLB): Pt[][] {
  const { positions: P, indices: I } = readGlb(path);
  const zMax = Math.max(...P.filter((_, i) => i % 3 === 2));
  const pt = (i: number): Pt => [P[i * 3], P[i * 3 + 1]];
  const key = (p: Pt) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`;
  const isFront = (i: number) => Math.abs(P[i * 3 + 2] - zMax) < 1e-6;

  // Рёбра лицевых треугольников; граничные встречаются ровно один раз.
  const count = new Map<string, number>();
  const edges: [Pt, Pt][] = [];
  for (let t = 0; t < I.length; t += 3) {
    const tri = [I[t], I[t + 1], I[t + 2]];
    if (!tri.every(isFront)) continue;
    for (let e = 0; e < 3; e++) {
      const a = pt(tri[e]);
      const b = pt(tri[(e + 1) % 3]);
      const k = [key(a), key(b)].sort().join("|");
      count.set(k, (count.get(k) ?? 0) + 1);
      edges.push([a, b]);
    }
  }
  const boundary = edges.filter(([a, b]) => count.get([key(a), key(b)].sort().join("|")) === 1);

  // Сцепляем граничные рёбра в замкнутые контуры.
  const next = new Map<string, Pt>();
  for (const [a, b] of boundary) next.set(key(a), b);
  const used = new Set<string>();
  const loops: Pt[][] = [];
  for (const [a] of boundary) {
    if (used.has(key(a))) continue;
    const loop: Pt[] = [];
    let p: Pt | undefined = a;
    while (p && !used.has(key(p))) {
      used.add(key(p));
      loop.push(p);
      p = next.get(key(p));
    }
    loops.push(loop);
  }

  return loops
    .map((loop) => {
      // Убираем точки, лежащие на прямой между соседями.
      const clean = loop.filter((p, i) => {
        const a = loop[(i - 1 + loop.length) % loop.length];
        const c = loop[(i + 1) % loop.length];
        return Math.abs((p[0] - a[0]) * (c[1] - a[1]) - (p[1] - a[1]) * (c[0] - a[0])) > 1e-9;
      });
      // По часовой (Y вверх) и от левого верхнего угла.
      const area = clean.reduce((s, p, i) => {
        const q = clean[(i + 1) % clean.length];
        return s + p[0] * q[1] - q[0] * p[1];
      }, 0);
      const cw = area < 0 ? clean : [...clean].reverse();
      const start = cw.reduce((best, p, i) =>
        p[1] > cw[best][1] + 1e-9 || (Math.abs(p[1] - cw[best][1]) < 1e-9 && p[0] < cw[best][0]) ? i : best, 0);
      return [...cw.slice(start), ...cw.slice(0, start)];
    })
    .sort((a, b) => a[0][0] - b[0][0]);
}
