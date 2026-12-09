import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Background } from './components/Background';
import { Overlays } from './components/Captions';
import { resolveBrand } from './theme';
import {
  ParsedDirective,
  SceneSegment,
  Timeline,
  buildSceneSegments,
  clamp01,
  evaluateDirectivesAt,
} from './timeline';
import { BrowserScene } from './scenes/BrowserScene';
import { CodeScene } from './scenes/CodeScene';
import { NetworkScene } from './scenes/NetworkScene';
import { SceneRenderProps } from './scenes/SceneTypes';
import { SequenceScene } from './scenes/SequenceScene';
import { StepsScene } from './scenes/StepsScene';
import { TableScene } from './scenes/TableScene';
import { TerminalScene } from './scenes/TerminalScene';
import { TitleScene } from './scenes/TitleScene';
import { UnknownScene } from './scenes/UnknownScene';

export type TimelineProps = Timeline & Record<string, unknown>;

const TRANSITION_FRAMES = 10;

export const RenderSceneKind: React.FC<SceneRenderProps> = (props) => {
  const kind = props.scene?.kind?.toLowerCase();
  switch (kind) {
    case 'browser':
      return <BrowserScene {...props} />;
    case 'network':
      return <NetworkScene {...props} />;
    case 'sequence':
      return <SequenceScene {...props} />;
    case 'code':
      return <CodeScene {...props} />;
    case 'table':
      return <TableScene {...props} />;
    case 'terminal':
      return <TerminalScene {...props} />;
    case 'steps':
      return <StepsScene {...props} />;
    case 'title':
      return <TitleScene {...props} />;
    default:
      return <UnknownScene {...props} />;
  }
};

const SegmentLayer: React.FC<{
  segment: SceneSegment;
  timeS: number;
  frame: number;
  fps: number;
  areaLeft: number;
  areaTop: number;
  areaWidth: number;
  areaHeight: number;
  brand: ReturnType<typeof resolveBrand>;
  isVertical: boolean;
  opacity: number;
  translateX: number;
}> = ({
  segment,
  timeS,
  frame,
  fps,
  areaLeft,
  areaTop,
  areaWidth,
  areaHeight,
  brand,
  isVertical,
  opacity,
  translateX,
}) => {
  const { active, clearedOpacity, clearedItems } = evaluateDirectivesAt(
    segment,
    timeS,
    fps,
  );
  const segDur = Math.max(1, segment.endS - segment.startS);
  const cameraScale =
    1 + 0.03 * clamp01((timeS - segment.startS) / Math.max(10, segDur));

  const renderWithDirectives = (
    directives: ParsedDirective[],
    layerAlpha: number,
  ) => (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity: layerAlpha,
      }}
    >
      <RenderSceneKind
        segment={segment}
        scene={segment.scene}
        activeDirectives={directives}
        timeS={timeS}
        frame={frame}
        fps={fps}
        width={areaWidth}
        height={areaHeight}
        brand={brand}
        isVertical={isVertical}
      />
    </div>
  );

  return (
    <div
      style={{
        position: 'absolute',
        left: areaLeft,
        top: areaTop,
        width: areaWidth,
        height: areaHeight,
        opacity,
        transform: `translateX(${translateX}px) scale(${cameraScale})`,
        transformOrigin: 'center center',
      }}
    >
      {clearedOpacity > 0.01 &&
        clearedItems.length > 0 &&
        renderWithDirectives(clearedItems, clearedOpacity)}
      {renderWithDirectives(active, 1)}
    </div>
  );
};

export const Main: React.FC<TimelineProps> = (timeline) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeS = frame / fps;
  const brand = resolveBrand(timeline.brand);
  const isVertical = height > width;

  const segments = React.useMemo(() => buildSceneSegments(timeline), [timeline]);

  // Diagram safe area: in 9:16 Shorts fill ~90% width and y~200..1250 band
  const hasHook = Boolean(isVertical && timeline.hook_text);
  const areaLeft = isVertical ? 48 : 84;
  const areaTop = isVertical ? (hasHook ? 220 : 200) : 86;
  const areaWidth = width - areaLeft * 2;
  const areaHeight = isVertical
    ? (hasHook ? 1030 : 1050)
    : height - 172;

  const glowCenterY = isVertical
    ? `${Math.round(((areaTop + areaHeight / 2) / height) * 100)}%`
    : '50%';

  let currentIdx = segments.findIndex(
    (s) => timeS >= s.startS && timeS < s.endS,
  );
  if (currentIdx === -1 && segments.length > 0) {
    currentIdx = timeS < segments[0]!.startS ? 0 : segments.length - 1;
  }

  const currentSeg = currentIdx >= 0 ? segments[currentIdx] : undefined;
  const prevSeg = currentIdx > 0 ? segments[currentIdx - 1] : undefined;

  let incomingOpacity = 1;
  let incomingSlide = 0;
  let outgoingOpacity = 0;
  let outgoingSlide = 0;

  if (currentSeg && prevSeg) {
    const segStartFrame = currentSeg.startS * fps;
    const elapsedFrames = frame - segStartFrame;
    if (elapsedFrames >= 0 && elapsedFrames < TRANSITION_FRAMES) {
      const p = clamp01(elapsedFrames / TRANSITION_FRAMES);
      // Fast dip crossfade avoids overlapping double-window ghosting
      outgoingOpacity = clamp01(1 - p * 2.1);
      outgoingSlide = -40 * p;
      incomingOpacity = clamp01((p - 0.32) / 0.68);
      incomingSlide = 40 * (1 - p);
    }
  }

  return (
    <AbsoluteFill style={{ backgroundColor: brand.bg0, overflow: 'hidden' }}>
      <Background brand={brand} glowCenterX="50%" glowCenterY={glowCenterY} />

      {prevSeg && outgoingOpacity > 0.01 && (
        <SegmentLayer
          key={`out-${prevSeg.index}`}
          segment={prevSeg}
          timeS={prevSeg.endS}
          frame={Math.round(prevSeg.endS * fps)}
          fps={fps}
          areaLeft={areaLeft}
          areaTop={areaTop}
          areaWidth={areaWidth}
          areaHeight={areaHeight}
          brand={brand}
          isVertical={isVertical}
          opacity={outgoingOpacity}
          translateX={outgoingSlide}
        />
      )}

      {currentSeg && (
        <SegmentLayer
          key={`in-${currentSeg.index}`}
          segment={currentSeg}
          timeS={timeS}
          frame={frame}
          fps={fps}
          areaLeft={areaLeft}
          areaTop={areaTop}
          areaWidth={areaWidth}
          areaHeight={areaHeight}
          brand={brand}
          isVertical={isVertical}
          opacity={incomingOpacity}
          translateX={incomingSlide}
        />
      )}

      <Overlays timeline={timeline} brand={brand} />
    </AbsoluteFill>
  );
};
