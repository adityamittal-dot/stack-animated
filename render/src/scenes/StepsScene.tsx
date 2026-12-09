import React from 'react';
import {
  FONT_MONO,
  FONT_SANS,
  RADII,
  cyanGlow,
  hexToRgba,
} from '../theme';
import { enterSpring } from '../timeline';
import {
  SceneBadges,
  SceneRenderProps,
  getLatestHighlight,
} from './SceneTypes';

export const StepsScene: React.FC<SceneRenderProps> = ({
  segment,
  scene,
  activeDirectives,
  frame,
  fps,
  width,
  height,
  brand,
  isVertical,
  heroMode = false,
}) => {
  const title = typeof scene?.title === 'string' ? scene.title : '';
  const steps = activeDirectives.filter(
    (d): d is typeof d & { payload: { type: 'step'; text: string } } =>
      d.payload.type === 'step',
  );

  const hl = getLatestHighlight(activeDirectives)?.toLowerCase() ?? null;
  let hlIdx: number | null = null;
  if (hl) {
    const m = hl.match(/(?:step|s)?(\d+)/);
    if (m && m[1]) {
      const n = Number(m[1]);
      hlIdx = n > 0 ? n - 1 : 0;
    } else {
      const found = steps.findIndex((s) =>
        s.payload.text.toLowerCase().includes(hl),
      );
      if (found >= 0) hlIdx = found;
    }
  }

  const hasBadges = activeDirectives.some((d) => d.payload.type === 'badge');
  const isShort = isVertical && !heroMode;
  const enterP = enterSpring(frame, Math.round(segment.startS * fps), fps);

  const cardW = isShort
    ? Math.min(976, width)
    : heroMode
      ? width - 36
      : Math.min(1320, width - 120);
  const dense = isShort && steps.length >= 5;
  const titleFontSize = isShort ? (dense ? 42 : 48) : heroMode ? 24 : 42;
  const numBoxSize = isShort ? (dense ? 64 : 74) : heroMode ? 42 : 60;
  const numFontSize = isShort ? 34 : heroMode ? 18 : 26;
  const stepFontSize = isShort ? (dense ? 34 : 38) : heroMode ? 20 : 30;
  const cardPad = isShort
    ? (dense ? '16px 20px' : '22px 24px')
    : heroMode
      ? '12px 16px'
      : '20px 26px';
  const listGap = isShort ? (dense ? 14 : 22) : heroMode ? 12 : 18;

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: hasBadges ? (isShort ? 84 : heroMode ? 48 : 58) : 0,
        boxSizing: 'border-box',
        opacity: enterP,
      }}
    >
      <SceneBadges
        directives={activeDirectives}
        frame={frame}
        fps={fps}
        brand={brand}
        isVertical={isVertical}
        heroMode={heroMode}
      />

      <div
        style={{
          width: cardW,
          display: 'flex',
          flexDirection: 'column',
          gap: listGap,
        }}
      >
        {title && (
          <div
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 800,
              fontSize: titleFontSize,
              color: brand.ink,
              marginBottom: isShort ? 10 : 8,
              textAlign: 'left',
              textWrap: 'balance',
            }}
          >
            {title}
          </div>
        )}

        {steps.map((st, idx) => {
          const p = enterSpring(frame, Math.round(st.startS * fps), fps);
          const isHl = hlIdx === idx;
          const dimmed = hlIdx !== null && !isHl;

          return (
            <div
              key={st.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: isShort ? 22 : 20,
                padding: cardPad,
                borderRadius: RADII.card,
                backgroundColor: brand.surface,
                border: `2.5px solid ${isHl ? brand.cyan : brand.border}`,
                boxShadow: isHl ? cyanGlow(0.85) : undefined,
                opacity: p * (dimmed ? 0.45 : 1),
                transform: `translateX(${(1 - p) * 28}px) scale(${0.95 + 0.05 * p})`,
              }}
            >
              <div
                style={{
                  width: numBoxSize,
                  height: numBoxSize,
                  borderRadius: isShort ? 18 : 14,
                  backgroundColor: hexToRgba(isHl ? brand.cyan : brand.blue, 0.16),
                  border: `2px solid ${isHl ? brand.cyan : brand.blue}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: FONT_MONO,
                  fontWeight: 800,
                  fontSize: numFontSize,
                  color: isHl ? brand.cyan : brand.ink,
                  flexShrink: 0,
                }}
              >
                {String(idx + 1).padStart(2, '0')}
              </div>

              <div
                style={{
                  fontFamily: FONT_SANS,
                  fontWeight: 600,
                  fontSize: stepFontSize,
                  lineHeight: 1.3,
                  color: brand.ink,
                }}
              >
                {st.payload.text}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
