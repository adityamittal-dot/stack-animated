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
  label?: string;
  labelOpacity?: number;
  fontSize?: number;
  strokeWidth?: number;
}

export const NetworkArrow: React.FC<NetworkArrowProps> = ({
  curve,
  drawProgress,
  color,
  brand,
  active = false,
  dimmed = false,
  label,
  labelOpacity = 1,
  fontSize = 26,
  strokeWidth,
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
  const mid = evalQuadBezier(curve, 0.5);

  const baseOpacity = dimmed ? 0.35 : active ? 0.95 : 0.65;
  const strokeColor = active ? brand.cyan : color;
  const lineW = strokeWidth ?? (fontSize >= 32 ? (active ? 4.5 : 3.5) : (active ? 3.5 : 2.8));
  const headScale = fontSize >= 32 ? 1.45 : fontSize >= 24 ? 1.25 : 1;

  const pillH = Math.round(fontSize * 1.65);
  const pillW = label
    ? Math.max(
        Math.round(fontSize * 3.1),
        Math.round(label.length * fontSize * 0.64 + fontSize * 1.4),
      )
    : 0;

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
          <rect
            x={mid.x - pillW / 2}
            y={mid.y - pillH / 2}
            width={pillW}
            height={pillH}
            rx={pillH / 2}
            fill={brand.surface}
            stroke={hexToRgba(strokeColor, 0.9)}
            strokeWidth={fontSize >= 32 ? 3 : 2.2}
          />
          <text
            x={mid.x}
            y={mid.y}
            dominantBaseline="central"
            textAnchor="middle"
            fontFamily={FONT_MONO}
            fontWeight={700}
            fontSize={fontSize}
            fill={brand.ink}
          >
            {label}
          </text>
        </g>
      )}
    </g>
  );
};
