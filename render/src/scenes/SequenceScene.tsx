import React from 'react';
import { LifelineOverlay, SequenceEvent } from '../components/Lifeline';
import { NodeBox } from '../components/Node';
import { clamp01, enterSpring } from '../timeline';
import {
  SceneBadges,
  SceneRenderProps,
  getLabelMap,
  getLatestHighlight,
} from './SceneTypes';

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
}) => {
  const actors = Array.isArray(scene?.actors) && scene.actors.length > 0
    ? scene.actors
    : ['browser', 'server'];
  const count = actors.length;
  const isShort = isVertical && !heroMode;

  const firstBadge = activeDirectives.find((d) => d.payload.type === 'badge');
  const badgeP = firstBadge
    ? enterSpring(frame, Math.round(firstBadge.startS * fps), fps)
    : 0;

  const headerTop = isShort
    ? 14 + Math.round(80 * badgeP)
    : heroMode
      ? (firstBadge ? 52 : 16)
      : 20 + Math.round(62 * badgeP);

  const boxW = isShort
    ? (count <= 2 ? 390 : Math.min(312, Math.floor((width - (count - 1) * 16) / count)))
    : heroMode
      ? Math.min(200, Math.floor((width - 40) / Math.max(2, count)))
      : Math.min(340, Math.floor((width - 220) / Math.max(2, count)));
  const boxH = isShort ? 166 : heroMode ? 96 : 152;

  const marginX = isShort
    ? (count <= 2 ? boxW / 2 + 12 : boxW / 2 + 8)
    : heroMode
      ? Math.max(boxW / 2 + 24, width * 0.22)
      : Math.max(boxW / 2 + 160, width * 0.22);
  const usableW = Math.max(100, width - 2 * marginX);
  const actorXs = actors.map((_, idx) =>
    count === 1 ? width / 2 : marginX + (idx / (count - 1)) * usableW,
  );

  const actorIndex = new Map<string, number>();
  actors.forEach((a, i) => actorIndex.set(a.toLowerCase(), i));

  const events: SequenceEvent[] = [];
  for (const d of activeDirectives) {
    const p = d.payload;
    if (p.type === 'arrow' || p.type === 'packet') {
      const fromIdx = actorIndex.get(p.from.toLowerCase()) ?? 0;
      const toIdx = actorIndex.get(p.to.toLowerCase()) ?? Math.min(count - 1, 1);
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
        progress: enterSpring(frame, Math.round(d.startS * fps), fps),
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

  const isLocked = events.some((e) => e.kind === 'lock');
  const hl = getLatestHighlight(activeDirectives)?.toLowerCase() ?? null;
  const highlightedActorIdx = hl ? (actorIndex.get(hl) ?? null) : null;
  const labelOverrides = scene?.labels ?? {};
  const dynamicLabels = getLabelMap(activeDirectives);

  const actorCenterY = headerTop + boxH / 2;
  const lifelineTopY = headerTop + boxH + (isShort ? 26 : 22);
  const lifelineBottomY = height - (isShort ? 18 : 24);
  const enterP = enterSpring(frame, Math.round(segment.startS * fps), fps);
  const nodeFontSize = isShort ? (count >= 3 ? 40 : 44) : heroMode ? 18 : 30;
  const labelFontSize = isShort ? 36 : heroMode ? 16 : 26;
  const lockFontSize = isShort ? 34 : heroMode ? 16 : 26;

  return (
    <div style={{ position: 'relative', width, height, opacity: enterP }}>
      <SceneBadges
        directives={activeDirectives}
        frame={frame}
        fps={fps}
        brand={brand}
        isVertical={isVertical}
        heroMode={heroMode}
      />

      <LifelineOverlay
        actorXs={actorXs}
        events={events}
        topY={lifelineTopY}
        bottomY={lifelineBottomY}
        brand={brand}
        highlightedActorIdx={highlightedActorIdx}
        labelFontSize={labelFontSize}
        lockFontSize={lockFontSize}
      />

      {actors.map((id, idx) => {
        const x = actorXs[idx]!;
        const isHl = highlightedActorIdx === idx;
        const dimmed = highlightedActorIdx !== null && !isHl;
        return (
          <NodeBox
            key={id}
            id={id}
            label={labelOverrides[id] ?? id}
            subLabel={dynamicLabels.get(id.toLowerCase())}
            x={x}
            y={actorCenterY}
            width={boxW}
            height={boxH}
            brand={brand}
            highlighted={isHl}
            dimmed={dimmed}
            locked={isLocked}
            enterProgress={enterP}
            fontSize={nodeFontSize}
            subFontSize={isShort ? 34 : heroMode ? 16 : 26}
            iconSize={isShort ? 56 : heroMode ? 32 : 48}
            lockBadgeSize={isShort ? 48 : heroMode ? 28 : 40}
          />
        );
      })}
    </div>
  );
};
