import React from 'react';
import { BrandPalette, FONT_MONO, RADII, hexToRgba } from '../theme';

interface PillProps {
  text: string;
  color: string;
  brand: BrandPalette;
  scale?: number;
  opacity?: number;
  fontSize?: number;
  prefix?: React.ReactNode;
  glow?: boolean;
  style?: React.CSSProperties;
}

export const Pill: React.FC<PillProps> = ({
  text,
  color,
  brand,
  scale = 1,
  opacity = 1,
  fontSize = 20,
  prefix,
  glow = false,
  style,
}) => {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 20px',
        borderRadius: RADII.pill,
        backgroundColor: brand.surface,
        border: `2.5px solid ${color}`,
        color: brand.ink,
        fontFamily: FONT_MONO,
        fontWeight: 700,
        fontSize,
        lineHeight: 1.15,
        letterSpacing: '0.02em',
        boxShadow: glow
          ? `0 0 24px ${hexToRgba(color, 0.35)}, 0 0 6px ${hexToRgba(color, 0.25)}`
          : undefined,
        transform: `scale(${scale})`,
        opacity,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {prefix}
      <span>{text}</span>
    </div>
  );
};
