import React from 'react';
import { BrandPalette, FONT_MONO, hexToRgba } from '../theme';
import { clamp01, easeInOutCubic } from '../timeline';
import { EdgeCurve, evalQuadBezier } from './Arrow';

interface TravelingPacketProps {
  curve: EdgeCurve;
  progress: number;
  label?: string;
  color: string;
  brand: BrandPalette;
  fontSize?: number;
}

export const TravelingPacket: React.FC<TravelingPacketProps> = ({
  curve,
  progress,
  label,
  color,
  brand,
  fontSize = 26,
}) => {
  const raw = clamp01(progress);
  if (raw <= 0 || raw >= 1) {
    return null;
  }

  const t = easeInOutCubic(raw);
  const pos = evalQuadBezier(curve, t);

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
  const pillH = pillText ? Math.round(fontSize * 1.68) : Math.round(22 * sizeScale);
  const pillW = pillText
    ? Math.max(
        Math.round(fontSize * 3.1),
        Math.round(pillText.length * fontSize * 0.64 + fontSize * 1.4),
      )
    : Math.round(38 * sizeScale);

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
      <g transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}>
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
        {pillText ? (
          <text
            x={0}
            y={0}
            dominantBaseline="central"
            textAnchor="middle"
            fontFamily={FONT_MONO}
            fontWeight={700}
            fontSize={fontSize}
            fill={brand.ink}
          >
            {pillText}
          </text>
        ) : (
          <circle cx={0} cy={0} r={5 * sizeScale} fill={color} />
        )}
      </g>
    </g>
  );
};
