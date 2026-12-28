import { useMemo } from "react";

interface PixelCell {
  x: number;
  y: number;
  size: number;
  fill: string;
  opacity: number;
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
          out.push({ x: c * STEP, y: r * STEP, size: 7.8, fill: "#FFFFFF", opacity: 0.98 });
        } else if (inClip) {
          out.push({ x: c * STEP, y: r * STEP, size: 7.4, fill: "#3B82F6", opacity: 0.95 });
        } else if (onEdge) {
          out.push({ x: c * STEP, y: r * STEP, size: 6.8, fill: "#60A5FA", opacity: 0.72 });
        } else if (inCard) {
          const wave = Math.sin(c * 0.36 + r * 0.25);
          const opacity = wave > 0.35 ? 0.62 : wave > -0.2 ? 0.34 : 0.16;
          out.push({ x: c * STEP, y: r * STEP, size: 6.4, fill: "#2563EB", opacity });
        } else if (isHalo) {
          out.push({ x: c * STEP, y: r * STEP, size: 4.6, fill: "#3B82F6", opacity: 0.22 });
        }
      }
    }
    return out;
  }, []);

  return (
    <svg viewBox={`0 0 ${COLS * STEP} ${ROWS * STEP}`} className={className} fill="none" aria-hidden="true">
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
        />
      ))}
    </svg>
  );
}
