import { useMemo, type CSSProperties } from "react";

interface PixelCell {
  x: number;
  y: number;
  size: number;
  fill: string;
  opacity: number;
  className?: string;
  style?: CSSProperties;
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

const COLS = 31;
const ROWS = 27;
const STEP = 10;

export function PixelTaskPanelMark({ className = "w-full max-w-[330px] h-auto" }: { className?: string }) {
  const cells = useMemo<PixelCell[]>(() => {
    const out: PixelCell[] = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const isCorner = (c === 5 || c === 25) && (r === 4 || r === 24);
        const inCard = c >= 5 && c <= 25 && r >= 4 && r <= 24 && !isCorner;
        const inClip = c >= 11 && c <= 19 && r >= 1 && r <= 4;
        const d1 = distToSegment(c, r, 10, 14.5, 14, 18.5);
        const d2 = distToSegment(c, r, 14, 18.5, 22.5, 9.5);
        const onCheck = Math.min(d1, d2) < 1.5;
        const onEdge = inCard && (c === 5 || c === 25 || r === 4 || r === 24);
        const isHalo = !inCard && !inClip && c >= 1 && c <= 29 && r >= 2 && r <= 25 && (c * 3 + r * 5) % 4 === 0;

        if (onCheck) {
          const delay = -(((c - r * 0.4) * 0.22) % 8).toFixed(2);
          out.push({
            x: c * STEP,
            y: r * STEP,
            size: 7.8,
            fill: "#FFFFFF",
            opacity: 0.98,
            className: "pixel-cell-check",
            style: { animationDelay: `${delay}s` },
          });
        } else if (inClip) {
          out.push({
            x: c * STEP,
            y: r * STEP,
            size: 7.4,
            fill: "#3B82F6",
            opacity: 0.9,
            className: "pixel-cell-edge",
            style: {
              animationDelay: `${-(c * 0.25).toFixed(2)}s`,
              "--p-min": 0.72,
              "--p-max": 0.96,
            } as CSSProperties,
          });
        } else if (onEdge) {
          out.push({
            x: c * STEP,
            y: r * STEP,
            size: 6.8,
            fill: "#60A5FA",
            opacity: 0.72,
            className: "pixel-cell-edge",
            style: {
              animationDelay: `${-((c * 0.16 + r * 0.14) % 7.4).toFixed(2)}s`,
              "--p-min": 0.52,
              "--p-max": 0.84,
            } as CSSProperties,
          });
        } else if (inCard) {
          const wave = Math.sin(c * 0.36 + r * 0.25);
          const baseOp = wave > 0.35 ? 0.58 : wave > -0.2 ? 0.32 : 0.15;
          out.push({
            x: c * STEP,
            y: r * STEP,
            size: 6.4,
            fill: "#2563EB",
            opacity: baseOp,
            className: "pixel-cell-card",
            style: {
              animationDelay: `${-((c * 0.21 + r * 0.18) % 6.8).toFixed(2)}s`,
              "--p-min": Math.max(0.1, baseOp - 0.12),
              "--p-max": Math.min(0.72, baseOp + 0.14),
            } as CSSProperties,
          });
        } else if (isHalo) {
          out.push({
            x: c * STEP,
            y: r * STEP,
            size: 4.6,
            fill: "#3B82F6",
            opacity: 0.22,
            className: "pixel-cell-halo",
            style: {
              animationDelay: `${-(((c * 3 + r * 7) % 90) / 10).toFixed(2)}s`,
            },
          });
        }
      }
    }
    return out;
  }, []);

  return (
    <svg viewBox={`0 0 ${COLS * STEP} ${ROWS * STEP}`} className={`${className} pixel-mark-float`} fill="none" aria-hidden="true">
      {cells.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.x}
          y={cell.y}
          width={cell.size}
          height={cell.size}
          rx={1.6}
          fill={cell.fill}
          fillOpacity={cell.opacity}
          className={cell.className}
          style={cell.style}
        />
      ))}
    </svg>
  );
}
