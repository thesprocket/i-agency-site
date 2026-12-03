import { LOGO_BOX, LOGO_OUTLINES } from "@/lib/logoShape";

const S = 100; // масштаб: единицы модели → пиксели viewBox
const PAD = 4;
const VIEWBOX = [
  LOGO_BOX.minX * S - PAD,
  -LOGO_BOX.maxY * S - PAD,
  (LOGO_BOX.maxX - LOGO_BOX.minX) * S + PAD * 2,
  (LOGO_BOX.maxY - LOGO_BOX.minY) * S + PAD * 2,
].join(" ");

type Props = { className?: string; title?: string };

/** Плоский знак I-agency — контур лицевой грани 3D-модели logo-silver.glb. Цвет — currentColor. */
export default function LogoMark({ className, title = "I-agency" }: Props) {
  return (
    <svg viewBox={VIEWBOX} className={className} fill="currentColor" role="img" aria-label={title}>
      {LOGO_OUTLINES.map((outline, i) => (
        <polygon key={i} points={outline.map(([x, y]) => `${x * S},${-y * S}`).join(" ")} />
      ))}
    </svg>
  );
}
