import React from 'react';
import { computeZoomBoxVisibility } from '../components/Camera';
import { LifelineOverlay, SequenceEvent } from '../components/Lifeline';
import { NodeBox } from '../components/Node';
import { getActiveMarks, getStruckOpacity } from '../components/StageOverlays';
import { clamp01, enterSpringFast } from '../timeline';
import {
  SceneRenderProps,
  evaluateFocusState,
  getLabelMap,
} from './SceneTypes';
import {
  computeSequenceLayout,
  computeStageClearance,
} from './sceneLayout';

export const SequenceScene: React.FC<SceneRenderProps> = ({
  segment,
  scene,
  activeDirectives,
  timeS,
  frame,
  fps,
  width,
  height,
  brand,
  isVertical,
  heroMode = false,
  zoomFocusTarget = null,
  camera,
  safeBounds,
}) => {
  const isShort = isVertical && !heroMode;
  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);

  const rawActors =
    Array.isArray(scene?.actors) && scene.actors.length > 0
      ? scene.actors
      : ['browser', 'server'];
  const actorIndex = new Map<string, number>();
  rawActors.forEach((a, i) => actorIndex.set(a.toLowerCase(), i));

  const events: SequenceEvent[] = [];
  for (const d of activeDirectives) {
    const p = d.payload;
    if (p.type === 'arrow' || p.type === 'packet') {
      const fromIdx = actorIndex.get(p.from.toLowerCase()) ?? 0;
      const toIdx =
        actorIndex.get(p.to.toLowerCase()) ?? Math.min(rawActors.length - 1, 1);
      events.push({
        kind: 'arrow',
        id: d.id,
        fromIdx,
        toIdx,
        label: p.label,
        progress: clamp01((timeS - d.startS) / 0.55),
        isLatest: false,
      });
    } else if (p.type === 'lock') {
      events.push({
        kind: 'lock',
        id: d.id,
        target: p.target,
        progress: enterSpringFast(frame, Math.round(d.startS * fps), fps),
      });
    }
  }

  for (let i = events.length - 1; i >= 0; i--) {
    const ev = events[i]!;
    if (ev.kind === 'arrow') {
      ev.isLatest = true;
      break;
    }
  }

  const layout = computeSequenceLayout(
    scene,
    width,
    height,
    isVertical,
    clearance.topReserve,
    clearance.bottomReserve,
    events.length,
    heroMode,
  );

  const isLocked = events.some((e) => e.kind === 'lock');
  const focusEval = evaluateFocusState(
    activeDirectives,
    frame,
    fps,
    zoomFocusTarget,
  );
  const highlightedActorIdx = focusEval.hasActiveFocus
    ? layout.actors.findIndex((a) => focusEval.isFocused(a))
    : -1;
  const resolvedHlIdx = highlightedActorIdx >= 0 ? highlightedActorIdx : null;

  const labelOverrides = scene?.labels ?? {};
  const knownActors = new Set(layout.actors.map((a) => a.toLowerCase()));
  const dynamicLabels = getLabelMap(activeDirectives, knownActors);
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);

  const enterP = enterSpringFast(frame, Math.round(segment.startS * fps), fps);
  const nodeFontSize = isShort
    ? layout.actors.length >= 3
      ? 42
      : 48
    : heroMode
      ? 18
      : 32;
  const labelFontSize = isShort ? 38 : heroMode ? 16 : 28;
  const lockFontSize = isShort ? 36 : heroMode ? 16 : 26;

  return (
    <div style={{ position: 'relative', width, height, opacity: enterP }}>
      <LifelineOverlay
        actorXs={layout.actorXs}
        events={events}
        topY={layout.lifelineTopY}
        bottomY={layout.lifelineBottomY}
        brand={brand}
        highlightedActorIdx={resolvedHlIdx}
        dimLineOpacity={
          resolvedHlIdx !== null ? focusEval.opacityFor('__other__', true) : 0.35
        }
        marks={marks}
        labelFontSize={labelFontSize}
        lockFontSize={lockFontSize}
      />

      {layout.actors.map((id, idx) => {
        const x = layout.actorXs[idx]!;
        const ringP = focusEval.ringFor(id);
        const focusOp = focusEval.opacityFor(id);
        const focusScale = focusEval.scaleFor(id);
        const desat = focusEval.desaturateFor(id);
        const struckOp = getStruckOpacity(activeDirectives, id, frame, fps);
        const lockBadgeSize = isShort ? 48 : heroMode ? 28 : 40;
        const lockOverhang = isLocked ? Math.round(lockBadgeSize * 0.34) + 5 : 4;
        const subFontSize = isShort ? 34 : heroMode ? 16 : 26;
        const hasSubLabel = Boolean(dynamicLabels.get(id.toLowerCase()));
        const subLabelH = hasSubLabel ? (subFontSize >= 32 ? 58 : 44) : 4;
        const zoomVis =
          !heroMode && camera
            ? computeZoomBoxVisibility(
                {
                  left: x - (layout.boxW * focusScale) / 2 - 4,
                  right: x + (layout.boxW * focusScale) / 2 + lockOverhang,
                  top: layout.actorCenterY - (layout.boxH * focusScale) / 2 - lockOverhang,
                  bottom: layout.actorCenterY + (layout.boxH * focusScale) / 2 + subLabelH,
                },
                camera,
                width,
                height,
                safeBounds,
              )
            : 1;
        return (
          <NodeBox
            key={id}
            id={id}
            label={labelOverrides[id] ?? id}
            subLabel={dynamicLabels.get(id.toLowerCase())}
            x={x}
            y={layout.actorCenterY}
            width={layout.boxW}
            height={layout.boxH}
            brand={brand}
            focusProgress={ringP}
            opacityOverride={focusOp * struckOp * zoomVis}
            scaleOverride={focusScale}
            desaturate={desat}
            locked={isLocked}
            enterProgress={enterP}
            fontSize={nodeFontSize}
            subFontSize={subFontSize}
            iconSize={isShort ? 60 : heroMode ? 32 : 50}
            lockBadgeSize={lockBadgeSize}
            marks={marks}
          />
        );
      })}
    </div>
  );
};
