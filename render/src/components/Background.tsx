import React from 'react';
import { AbsoluteFill } from 'remotion';
import { BrandPalette, hexToRgba } from '../theme';

interface BackgroundProps {
  brand: BrandPalette;
  glowCenterX?: string;
  glowCenterY?: string;
}

export const Background: React.FC<BackgroundProps> = ({
  brand,
  glowCenterX = '50%',
  glowCenterY = '42%',
}) => {
  const dotColor = hexToRgba(brand.ink, 0.04);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: brand.bg0,
        overflow: 'hidden',
      }}
    >
      {/* Soft radial bg1 glow behind active diagram */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 75% 60% at ${glowCenterX} ${glowCenterY}, ${brand.bg1} 0%, ${hexToRgba(brand.bg1, 0.45)} 45%, transparent 78%)`,
        }}
      />
      {/* Faint 48px dot grid */}
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(circle, ${dotColor} 1.5px, transparent 1.5px)`,
          backgroundSize: '48px 48px',
          backgroundPosition: '24px 24px',
        }}
      />
    </AbsoluteFill>
  );
};
