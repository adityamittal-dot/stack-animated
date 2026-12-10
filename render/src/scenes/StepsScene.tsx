import React from 'react';
import {
  MarkedText,
  getActiveMarks,
  getStruckOpacity,
} from '../components/StageOverlays';
import {
  FONT_MONO,
  FONT_SANS,
  RADII,
  focusGlow,
  hexToRgba,
} from '../theme';
import { enterSpringFast } from '../timeline';
import {
  SceneRenderProps,
  evaluateFocusState,
  getLatestHighlight,
} from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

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
  zoomFocusTarget = null,
}) => {
  const title = typeof scene?.title === 'string' ? scene.title : '';
  const staticSteps = Array.isArray(scene?.steps)
    ? scene.steps.map((text, idx) => ({
        id: `static-step-${idx}`,
        text: String(text),
        startS: segment.startS,
      }))
    : [];
  const dynamicSteps = activeDirectives
    .filter(
      (d): d is typeof d & { payload: { type: 'step'; text: string } } =>
        d.payload.type === 'step',
    )
    .map((d) => ({
      id: d.id,
      text: d.payload.text,
      startS: d.startS,
    }));

  const steps = [...staticSteps, ...dynamicSteps];

  const hl = getLatestHighlight(activeDirectives)?.toLowerCase() ?? null;
  let hlIdx: number | null = null;
  if (hl) {
    const m = hl.match(/(?:step|s)?(\d+)/);
    if (m && m[1]) {
      const n = Number(m[1]);
      hlIdx = n > 0 ? n - 1 : 0;
    } else {
      const found = steps.findIndex((s) => s.text.toLowerCase().includes(hl));
      if (found >= 0) hlIdx = found;
    }
  }

  const focusEval = evaluateFocusState(
    activeDirectives,
    frame,
    fps,
    zoomFocusTarget,
  );
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);

  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const isShort = isVertical && !heroMode;
  const enterP = enterSpringFast(frame, Math.round(segment.startS * fps), fps);

  const cardW = isShort
    ? Math.min(980, width)
    : heroMode
      ? width - 36
      : Math.min(1340, width - 120);
  const dense = isShort && steps.length >= 5;
  const titleFontSize = isShort ? (dense ? 46 : 52) : heroMode ? 24 : 44;
  const numBoxSize = isShort ? (dense ? 66 : 78) : heroMode ? 42 : 62;
  const numFontSize = isShort ? 36 : heroMode ? 18 : 28;
  const stepFontSize = isShort ? (dense ? 36 : 42) : heroMode ? 20 : 32;
  const cardPad = isShort
    ? dense
      ? '18px 22px'
      : '24px 26px'
    : heroMode
      ? '12px 16px'
      : '22px 28px';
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
        paddingTop: clearance.topReserve,
        paddingBottom: clearance.bottomReserve,
        boxSizing: 'border-box',
        opacity: enterP,
      }}
    >
      <div
        style={{
          width: cardW,
          display: 'flex',
          flexDirection: 'column',
          gap: listGap,
        }}
      >
        {(title || steps.length === 0) && (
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
            {title || 'Steps'}
          </div>
        )}

        {steps.map((st, idx) => {
          const p = enterSpringFast(frame, Math.round(st.startS * fps), fps);
          const isHl = hlIdx === idx;
          const dimOp =
            hlIdx !== null
              ? isHl
                ? 1
                : focusEval.opacityFor('__other__')
              : 1;
          const ringP = isHl ? Math.max(0.5, focusEval.ringFor(`step${idx + 1}`)) : 0;
          const struckOp = getStruckOpacity(activeDirectives, `step${idx + 1}`, frame, fps);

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
                boxShadow: isHl ? focusGlow(ringP) : undefined,
                opacity: p * dimOp * struckOp,
                transform: `translateX(${(1 - p) * 28}px) scale(${(0.95 + 0.05 * p) * (isHl ? 1.03 : 1)})`,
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
                <MarkedText
                  text={st.text}
                  marks={marks}
                  brand={brand}
                  defaultColor={brand.ink}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
