import { ImageResponse } from "next/og";
import { LOGO_BOX, LOGO_OUTLINES } from "@/lib/logoGeometry";

export const alt = "I-agency — digital-студия: дизайн, 3D, разработка";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Превью для соцсетей и мессенджеров в основной светлой теме: знак из той же геометрии, что и 3D-модель. */
export default function Image() {
  const S = 100;
  const w = (LOGO_BOX.maxX - LOGO_BOX.minX) * S;
  const h = (LOGO_BOX.maxY - LOGO_BOX.minY) * S;
  const viewBox = `${LOGO_BOX.minX * S} ${-LOGO_BOX.maxY * S} ${w} ${h}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 56,
          background: "radial-gradient(120% 90% at 50% 40%, #f8f9fa 0%, #eef1f3 48%, #e9ecef 100%)",
          color: "#0f1419",
        }}
      >
        <svg width={(260 * w) / h} height={260} viewBox={viewBox} fill="#0f1419">
          {LOGO_OUTLINES.map((o, i) => (
            <polygon key={i} points={o.map(([x, y]) => `${x * S},${-y * S}`).join(" ")} />
          ))}
        </svg>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: -6, lineHeight: 1 }}>I-agency</div>
          <div style={{ fontSize: 30, color: "#5e6670", marginTop: 24, letterSpacing: 4 }}>DESIGN · 3D · DEVELOPMENT</div>
        </div>
      </div>
    ),
    size,
  );
}
