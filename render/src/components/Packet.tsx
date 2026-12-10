import React from 'react';
import { BrandPalette, FONT_MONO, hexToRgba } from '../theme';
import { clamp01, easeInOutCubic } from '../timeline';
import {
  EdgeCurve,
  Point2D,
  estimateEdgePillSize,
  evalQuadBezier,
} from './Arrow';

interface TravelingPacketProps {
  curve: EdgeCurve;
  progress: number;
  label?: string;
  labelPos?: Point2D;
  color: string;
  brand: BrandPalette;
  fontSize?: number;
  markHit?: { color: string; wipeProgress: number; opacity: number } | null;
}

export const TravelingPacket: React.FC<TravelingPacketProps> = ({
  curve,
  progress,
  label,
  labelPos,
  color,
  brand,
  fontSize = 26,
  markHit = null,
}) => {
  const raw = clamp01(progress);
  if (raw <= 0 || raw >= 1) {
    return null;
  }

  const t = easeInOutCubic(raw);
  const pos = evalQuadBezier(curve, t);
  const pillCenter = labelPos ?? pos;

  const fadeEdge =
    raw < 0.08
      ? raw / 0.08
      : raw > 0.9
        ? (1 - raw) / 0.1
        : 1;

  const sizeScale = fontSize >= 32 ? 1.4 : fontSize >= 24 ? 1.15 : 1;
  const trailCount = 7;
  const trailPts = Array.from({ length: trailCount }, (_, i) => {
    const dt = ((i + 1) / trailCount) * 0.16;
    const pt = evalQuadBezier(curve, Math.max(0, t - dt));
    const alpha = (1 - (i + 1) / (trailCount + 1)) * 0.45 * fadeEdge;
    const radius = (5.8 - i * 0.55) * sizeScale;
    return { pt, alpha, radius };
  });

  const pillText = label?.trim();
  const sized = pillText
    ? estimateEdgePillSize(pillText, fontSize)
    : { width: Math.round(38 * sizeScale), height: Math.round(22 * sizeScale) };
  const pillW = sized.width;
  const pillH = sized.height;
  const distToNode = Math.hypot(pillCenter.x - pos.x, pillCenter.y - pos.y);

  return (
    <g opacity={fadeEdge}>
      {trailPts.map((item, idx) => (
        <circle
          key={idx}
          cx={item.pt.x}
          cy={item.pt.y}
          r={Math.max(2, item.radius)}
          fill={color}
          opacity={item.alpha}
        />
      ))}

      {/* Glowing dot rides exactly along the edge */}
      <circle cx={pos.x} cy={pos.y} r={7 * sizeScale} fill={hexToRgba(color, 0.35)} />
      <circle cx={pos.x} cy={pos.y} r={4.5 * sizeScale} fill={color} />

      {pillText && (
        <>
          {distToNode > 14 && (
            <line
              x1={pos.x}
              y1={pos.y}
              x2={pillCenter.x}
              y2={pillCenter.y}
              stroke={hexToRgba(color, 0.55)}
              strokeWidth={2}
            />
          )}
          <g transform={`translate(${pillCenter.x.toFixed(1)}, ${pillCenter.y.toFixed(1)})`}>
            <rect
              x={-pillW / 2 - 5}
              y={-pillH / 2 - 5}
              width={pillW + 10}
              height={pillH + 10}
              rx={(pillH + 10) / 2}
              fill={hexToRgba(color, 0.22)}
            />
            <rect
              x={-pillW / 2}
              y={-pillH / 2}
              width={pillW}
              height={pillH}
              rx={pillH / 2}
              fill={brand.surface}
              stroke={color}
              strokeWidth={fontSize >= 32 ? 3 : 2.5}
            />
            {markHit && markHit.wipeProgress > 0.01 && (
              <rect
                x={-pillW / 2 + 6}
                y={-pillH / 2 + 5}
                width={(pillW - 12) * clamp01(markHit.wipeProgress)}
                height={pillH - 10}
                rx={Math.max(4, (pillH - 10) / 2)}
                fill={hexToRgba(markHit.color, 0.85 * markHit.opacity)}
              />
            )}
            <text
              x={0}
              y={0}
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
              {pillText}
            </text>
          </g>
        </>
      )}
    </g>
  );
};
