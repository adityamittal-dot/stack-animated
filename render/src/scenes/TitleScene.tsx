import React from 'react';
import { MarkedText, getActiveMarks } from '../components/StageOverlays';
import { FONT_MONO, FONT_SANS, cyanGlow } from '../theme';
import { enterSpringFast } from '../timeline';
import { SceneRenderProps } from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

export const TitleScene: React.FC<SceneRenderProps> = ({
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
  const titleText =
    typeof scene?.text === 'string' && scene.text
      ? scene.text
      : (segment.lines[0]?.text ?? '');
  const subText = typeof scene?.sub === 'string' ? scene.sub : '';
  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);
  const isShort = isVertical && !heroMode;
  const enterP = enterSpringFast(frame, Math.round(segment.startS * fps), fps);

  const titleSize = isShort ? 70 : heroMode ? 34 : 76;
  const subSize = isShort ? 40 : heroMode ? 22 : 36;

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
        padding: isShort ? '0 20px' : heroMode ? '0 24px' : '0 48px',
        paddingTop: clearance.topReserve,
        paddingBottom: clearance.bottomReserve,
        boxSizing: 'border-box',
        textAlign: 'center',
        opacity: enterP,
        transform: `scale(${0.94 + 0.06 * enterP})`,
      }}
    >
      <div
        style={{
          width: isShort ? 104 : heroMode ? 52 : 88,
          height: isShort ? 6 : 5,
          borderRadius: 999,
          backgroundColor: brand.cyan,
          boxShadow: cyanGlow(0.8),
          marginBottom: isShort ? 34 : 28,
        }}
      />

      <div
        style={{
          fontFamily: FONT_MONO,
          fontWeight: 800,
          fontSize: titleSize,
          lineHeight: 1.16,
          color: brand.ink,
          textWrap: 'balance',
          maxWidth: isShort ? 940 : heroMode ? width - 48 : 1360,
        }}
      >
        <MarkedText
          text={titleText}
          marks={marks}
          brand={brand}
          defaultColor={brand.ink}
        />
      </div>

      {subText && (
        <div
          style={{
            marginTop: isShort ? 26 : 22,
            fontFamily: FONT_SANS,
            fontWeight: 500,
            fontSize: subSize,
            lineHeight: 1.4,
            color: brand.mute,
            textWrap: 'balance',
            maxWidth: isShort ? 900 : heroMode ? width - 64 : 1080,
          }}
        >
          {subText}
        </div>
      )}
    </div>
  );
};
