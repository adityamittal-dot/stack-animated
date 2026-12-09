import React from 'react';
import { BrandPalette } from '../theme';
import { ParsedDirective, SceneDef, SceneSegment, enterSpring } from '../timeline';
import { Pill } from '../components/Pill';

export interface SceneRenderProps {
  segment: SceneSegment;
  scene: SceneDef | null;
  activeDirectives: ParsedDirective[];
  timeS: number;
  frame: number;
  fps: number;
  width: number;
  height: number;
  brand: BrandPalette;
  isVertical: boolean;
  heroMode?: boolean;
}

export const SceneBadges: React.FC<{
  directives: ParsedDirective[];
  frame: number;
  fps: number;
  brand: BrandPalette;
  isVertical?: boolean;
  heroMode?: boolean;
}> = ({ directives, frame, fps, brand, isVertical = false, heroMode = false }) => {
  const badges = directives.filter(
    (d): d is ParsedDirective & { payload: { type: 'badge'; text: string } } =>
      d.payload.type === 'badge',
  );
  if (badges.length === 0) {
    return null;
  }

  const fontSize = heroMode ? 18 : isVertical ? 36 : 26;
  const dotSize = heroMode ? 8 : isVertical ? 14 : 11;
  const padStyle = heroMode
    ? '6px 14px'
    : isVertical
      ? '10px 26px'
      : '8px 22px';

  return (
    <div
      style={{
        position: 'absolute',
        top: heroMode ? 8 : 6,
        left: 16,
        right: 16,
        display: 'flex',
        justifyContent: 'center',
        flexWrap: 'wrap',
        gap: 14,
        zIndex: 20,
        pointerEvents: 'none',
      }}
    >
      {badges.map((b) => {
        const p = enterSpring(frame, Math.round(b.startS * fps), fps);
        return (
          <Pill
            key={b.id}
            text={b.payload.text}
            color={brand.amber}
            brand={brand}
            scale={0.88 + 0.12 * p}
            opacity={p}
            fontSize={fontSize}
            glow
            style={{ padding: padStyle }}
            prefix={
              <span
                style={{
                  width: dotSize,
                  height: dotSize,
                  borderRadius: 999,
                  backgroundColor: brand.amber,
                }}
              />
            }
          />
        );
      })}
    </div>
  );
};

export function getLatestHighlight(directives: ParsedDirective[]): string | null {
  for (let i = directives.length - 1; i >= 0; i--) {
    const p = directives[i]?.payload;
    if (p?.type === 'highlight') {
      const low = p.target.toLowerCase();
      if (low === 'none' || low === 'clear' || low === 'off') {
        return null;
      }
      return p.target;
    }
  }
  return null;
}

export function getLabelMap(directives: ParsedDirective[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const d of directives) {
    if (d.payload.type === 'label') {
      map.set(d.payload.target.toLowerCase(), d.payload.text || d.payload.rawText);
    }
  }
  return map;
}
