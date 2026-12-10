import React from 'react';
import { BrandPalette, FONT_MONO, hexToRgba } from '../theme';
import { clamp01 } from '../timeline';

export interface BoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface EdgeCurve {
  p0: Point2D;
  p1: Point2D;
  p2: Point2D;
  length: number;
}

function intersectBoxBorder(
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  halfW: number,
  halfH: number,
): Point2D {
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
    return { x: cx, y: cy };
  }
  const tx = Math.abs(dx) > 1e-6 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const ty = Math.abs(dy) > 1e-6 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const t = Math.min(tx, ty);
  return {
    x: cx + dx * t,
    y: cy + dy * t,
  };
}

export function evalQuadBezier(curve: EdgeCurve, t: number): Point2D {
  const u = 1 - t;
  return {
    x: u * u * curve.p0.x + 2 * u * t * curve.p1.x + t * t * curve.p2.x,
    y: u * u * curve.p0.y + 2 * u * t * curve.p1.y + t * t * curve.p2.y,
  };
}

export function evalQuadTangent(curve: EdgeCurve, t: number): Point2D {
  return {
    x: 2 * (1 - t) * (curve.p1.x - curve.p0.x) + 2 * t * (curve.p2.x - curve.p1.x),
    y: 2 * (1 - t) * (curve.p1.y - curve.p0.y) + 2 * t * (curve.p2.y - curve.p1.y),
  };
}

export function computeEdgeCurve(
  from: BoxRect,
  to: BoxRect,
  curveOffset = 0,
  anchorMargin = 10,
): EdgeCurve {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;

  const sideBase = Math.min(26, Math.max(14, Math.round(Math.min(from.width, to.width) * 0.08)));
  const sideShift = curveOffset !== 0 ? Math.sign(curveOffset) * sideBase : 0;
  const startCenter = {
    x: from.x + nx * sideShift,
    y: from.y + ny * sideShift,
  };
  const endCenter = {
    x: to.x + nx * sideShift,
    y: to.y + ny * sideShift,
  };

  const p0 = intersectBoxBorder(
    startCenter.x,
    startCenter.y,
    dx,
    dy,
    from.width / 2 + anchorMargin,
    from.height / 2 + anchorMargin,
  );
  const p2 = intersectBoxBorder(
    endCenter.x,
    endCenter.y,
    -dx,
    -dy,
    to.width / 2 + anchorMargin,
    to.height / 2 + anchorMargin,
  );

  const midX = (p0.x + p2.x) / 2;
  const midY = (p0.y + p2.y) / 2;
  const p1 = {
    x: midX + nx * curveOffset,
    y: midY + ny * curveOffset,
  };

  let length = 0;
  let prev = p0;
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const pt = evalQuadBezier({ p0, p1, p2, length: 0 }, i / steps);
    length += Math.hypot(pt.x - prev.x, pt.y - prev.y);
    prev = pt;
  }

  return { p0, p1, p2, length: Math.max(1, length) };
}

interface NetworkArrowProps {
  curve: EdgeCurve;
  drawProgress: number;
  color: string;
  brand: BrandPalette;
  active?: boolean;
  dimmed?: boolean;
  dimOpacity?: number;
  label?: string;
  labelOpacity?: number;
  labelPos?: Point2D;
  labelAnchorT?: number;
  fontSize?: number;
  strokeWidth?: number;
  markHit?: { color: string; wipeProgress: number; opacity: number } | null;
}

export function estimateEdgePillSize(
  label: string,
  fontSize: number,
): { width: number; height: number } {
  const height = Math.round(fontSize * 1.62);
  const width = Math.max(
    Math.round(fontSize * 3.0),
    Math.round(label.length * fontSize * 0.63 + fontSize * 1.3),
  );
  return { width, height };
}

export const NetworkArrow: React.FC<NetworkArrowProps> = ({
  curve,
  drawProgress,
  color,
  brand,
  active = false,
  dimmed = false,
  dimOpacity,
  label,
  labelOpacity = 1,
  labelPos,
  labelAnchorT = 0.5,
  fontSize = 26,
  strokeWidth,
  markHit = null,
}) => {
  const p = clamp01(drawProgress);
  if (p <= 0.01) {
    return null;
  }

  const d = `M ${curve.p0.x.toFixed(1)} ${curve.p0.y.toFixed(1)} Q ${curve.p1.x.toFixed(1)} ${curve.p1.y.toFixed(1)} ${curve.p2.x.toFixed(1)} ${curve.p2.y.toFixed(1)}`;
  const strokeDashoffset = curve.length * (1 - p);

  const tip = evalQuadBezier(curve, p);
  const tang = evalQuadTangent(curve, p);
  const angleDeg = (Math.atan2(tang.y, tang.x) * 180) / Math.PI;
  const anchor = evalQuadBezier(curve, labelAnchorT);
  const lx = labelPos?.x ?? anchor.x;
  const ly = labelPos?.y ?? anchor.y;

  const baseOpacity = dimOpacity ?? (dimmed ? 0.35 : active ? 0.95 : 0.65);
  const strokeColor = active ? brand.cyan : color;
  const lineW = strokeWidth ?? (fontSize >= 32 ? (active ? 4.5 : 3.5) : (active ? 3.5 : 2.8));
  const headScale = fontSize >= 32 ? 1.45 : fontSize >= 24 ? 1.25 : 1;

  const pill = label ? estimateEdgePillSize(label, fontSize) : { width: 0, height: 0 };
  const pillW = pill.width;
  const pillH = pill.height;
  const distFromAnchor = Math.hypot(lx - anchor.x, ly - anchor.y);

  return (
    <g opacity={baseOpacity}>
      <path
        d={d}
        fill="none"
        stroke={strokeColor}
        strokeWidth={lineW}
        strokeDasharray={curve.length}
        strokeDashoffset={strokeDashoffset}
        strokeLinecap="round"
      />
      {p > 0.15 && (
        <g
          transform={`translate(${tip.x.toFixed(1)}, ${tip.y.toFixed(1)}) rotate(${angleDeg.toFixed(1)}) scale(${headScale})`}
        >
          <path
            d="M -11 -6 L 2 0 L -11 6 Z"
            fill={strokeColor}
          />
        </g>
      )}
      {label && labelOpacity > 0.02 && (
        <g opacity={labelOpacity}>
          {distFromAnchor > 18 && (
            <line
              x1={anchor.x}
              y1={anchor.y}
              x2={lx}
              y2={ly}
              stroke={hexToRgba(strokeColor, 0.45)}
              strokeWidth={1.8}
              strokeDasharray="4 4"
            />
          )}
          <rect
            x={lx - pillW / 2}
            y={ly - pillH / 2}
            width={pillW}
            height={pillH}
            rx={pillH / 2}
            fill={brand.surface}
            stroke={hexToRgba(strokeColor, 0.9)}
            strokeWidth={fontSize >= 32 ? 3 : 2.2}
          />
          {markHit && markHit.wipeProgress > 0.01 && (
            <rect
              x={lx - pillW / 2 + 6}
              y={ly - pillH / 2 + 5}
              width={(pillW - 12) * clamp01(markHit.wipeProgress)}
              height={pillH - 10}
              rx={Math.max(4, (pillH - 10) / 2)}
              fill={hexToRgba(markHit.color, 0.85 * markHit.opacity)}
            />
          )}
          <text
            x={lx}
            y={ly}
            dominantBaseline="central"
            textAnchor="middle"
            fontFamily={FONT_MONO}
            fontWeight={700}
            fontSize={fontSize}
            fill={
              markHit && markHit.wipeProgress > 0.35 && markHit.opacity > 0.45
                ? brand.bg0
                : brand.ink
            }
          >
            {label}
          </text>
        </g>
      )}
    </g>
  );
};
