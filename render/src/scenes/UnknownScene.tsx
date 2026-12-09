import React from 'react';
import { FONT_SANS } from '../theme';
import { enterSpring } from '../timeline';
import { SceneBadges, SceneRenderProps } from './SceneTypes';

export const UnknownScene: React.FC<SceneRenderProps> = ({
  segment,
  activeDirectives,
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
  const hasBadges = activeDirectives.some((d) => d.payload.type === 'badge');
  const isShort = isVertical && !heroMode;
  const enterP = enterSpring(frame, Math.round(segment.startS * fps), fps);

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
        paddingTop: hasBadges ? (isShort ? 84 : heroMode ? 48 : 58) : 0,
        boxSizing: 'border-box',
        textAlign: 'center',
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
      {currentLine && (
        <div
          style={{
            fontFamily: FONT_SANS,
            fontWeight: 500,
            fontSize: isShort ? 36 : heroMode ? 22 : 38,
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
