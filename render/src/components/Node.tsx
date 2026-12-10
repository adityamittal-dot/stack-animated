import React from 'react';
import {
  BrandPalette,
  FONT_MONO,
  FONT_SANS,
  RADII,
  cyanGlow,
  focusGlow,
  hexToRgba,
} from '../theme';
import { LockIcon, NodeIcon, resolveIconKind, resolveNodeAccent } from './Icons';
import { MarkState, MarkedText } from './StageOverlays';

interface NodeBoxProps {
  id: string;
  label: string;
  subLabel?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  brand: BrandPalette;
  highlighted?: boolean;
  dimmed?: boolean;
  focusProgress?: number; // 0..1
  opacityOverride?: number;
  scaleOverride?: number;
  desaturate?: number; // 0..1
  locked?: boolean;
  enterProgress?: number;
  pulseProgress?: number;
  fontSize?: number;
  subFontSize?: number;
  iconSize?: number;
  lockBadgeSize?: number;
  marks?: MarkState[];
}

export const NodeBox: React.FC<NodeBoxProps> = ({
  id,
  label,
  subLabel,
  x,
  y,
  width,
  height,
  brand,
  highlighted = false,
  dimmed = false,
  focusProgress,
  opacityOverride,
  scaleOverride,
  desaturate = 0,
  locked = false,
  enterProgress = 1,
  pulseProgress = 0,
  fontSize,
  subFontSize = 26,
  iconSize,
  lockBadgeSize,
  marks = [],
}) => {
  const iconKind = resolveIconKind(id);
  const baseAccent = resolveNodeAccent(id, brand);
  const ringP = focusProgress ?? (highlighted ? 1 : 0);
  const isFocused = ringP > 0.05;
  const accent = isFocused ? brand.cyan : baseAccent;
  const focusScale = scaleOverride ?? (highlighted ? 1.04 : 1);
  const scale = (0.9 + 0.1 * enterProgress) * focusScale * (1 + 0.03 * pulseProgress);
  const targetOpacity = opacityOverride ?? (dimmed ? 0.35 : 1);
  const opacity = enterProgress * targetOpacity;
  const resolvedFontSize =
    fontSize ?? Math.min(48, Math.max(18, Math.round(width * 0.14)));
  const resolvedIconSize =
    iconSize ?? Math.min(76, Math.max(30, Math.round(height * 0.35)));
  const resolvedLockSize =
    lockBadgeSize ?? Math.min(52, Math.max(32, Math.round(height * 0.27)));
  const canWrap = label.includes(' ') || label.includes('-');
  const borderWidth = width >= 280 ? 2.5 : 2;
  const satAmount = desaturate > 0.05 ? Math.max(0.15, 1 - 0.85 * desaturate) : 1;

  return (
    <div
      style={{
        position: 'absolute',
        left: x - width / 2,
        top: y - height / 2,
        width,
        height,
        transform: `scale(${scale})`,
        transformOrigin: 'center center',
        opacity,
        filter: satAmount < 0.99 ? `saturate(${satAmount.toFixed(2)})` : undefined,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          borderRadius: RADII.card,
          backgroundColor: brand.surface,
          border: `${borderWidth}px solid ${isFocused ? brand.cyan : hexToRgba(accent, 0.78)}`,
          boxShadow: isFocused
            ? focusGlow(ringP)
            : pulseProgress > 0.02
              ? cyanGlow(pulseProgress * 0.8)
              : undefined,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: Math.max(8, Math.round(height * 0.07)),
          padding: width < 260 ? '10px 10px' : '12px 16px',
          boxSizing: 'border-box',
        }}
      >
        <NodeIcon kind={iconKind} color={accent} size={resolvedIconSize} />
        <div
          style={{
            fontFamily: FONT_MONO,
            fontWeight: 700,
            fontSize: resolvedFontSize,
            color: brand.ink,
            letterSpacing: label.length > 8 ? '-0.02em' : '0.01em',
            textAlign: 'center',
            lineHeight: 1.12,
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: canWrap ? undefined : 'ellipsis',
            whiteSpace: canWrap && label.length > 9 ? 'normal' : 'nowrap',
            wordBreak: 'break-word',
          }}
        >
          <MarkedText
            text={label}
            marks={marks}
            brand={brand}
            defaultColor={brand.ink}
          />
        </div>
        {locked && (
          <div
            style={{
              position: 'absolute',
              top: -Math.round(resolvedLockSize * 0.34),
              right: -Math.round(resolvedLockSize * 0.34),
              width: resolvedLockSize,
              height: resolvedLockSize,
              borderRadius: 999,
              backgroundColor: brand.surface,
              border: `2.5px solid ${brand.cyan}`,
              boxShadow: cyanGlow(0.75),
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <LockIcon color={brand.cyan} size={Math.round(resolvedLockSize * 0.54)} />
          </div>
        )}
      </div>

      {subLabel && (
        <div
          style={{
            position: 'absolute',
            top: height + 10,
            padding: subFontSize >= 32 ? '6px 18px' : '4px 14px',
            borderRadius: 999,
            backgroundColor: brand.surfaceAlt,
            border: `2px solid ${brand.border}`,
            fontFamily: FONT_SANS,
            fontWeight: 600,
            fontSize: subFontSize,
            color: brand.ink,
            whiteSpace: 'nowrap',
          }}
        >
          {subLabel}
        </div>
      )}
    </div>
  );
};
