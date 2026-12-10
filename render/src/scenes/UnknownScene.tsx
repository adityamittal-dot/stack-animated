import React from 'react';
import { FONT_SANS } from '../theme';
import { enterSpringFast } from '../timeline';
import { SceneRenderProps } from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

export const UnknownScene: React.FC<SceneRenderProps> = ({
  segment,
  scene,
  timeS,
  frame,
  fps,
  width,
  height,
  brand,
  isVertical,
  heroMode = false,
}) => {
  const currentLine =
    segment.lines.find((ln) => timeS >= ln.start && timeS <= ln.end) ??
    segment.lines[0];
  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const isShort = isVertical && !heroMode;
  const enterP = enterSpringFast(frame, Math.round(segment.startS * fps), fps);

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isShort ? '0 24px' : heroMode ? '0 24px' : '0 64px',
        paddingTop: clearance.topReserve,
        paddingBottom: clearance.bottomReserve,
        boxSizing: 'border-box',
        textAlign: 'center',
        opacity: enterP,
      }}
    >
      {currentLine && (
        <div
          style={{
            fontFamily: FONT_SANS,
            fontWeight: 500,
            fontSize: isShort ? 38 : heroMode ? 22 : 38,
            lineHeight: 1.45,
            color: brand.mute,
            textWrap: 'balance',
            maxWidth: isShort ? 940 : heroMode ? width - 48 : 1200,
          }}
        >
          {currentLine.text}
        </div>
      )}
    </div>
  );
};
