import React from 'react';
import {
  BoxRect,
  NetworkArrow,
  Point2D,
  computeEdgeCurve,
  estimateEdgePillSize,
  evalQuadBezier,
  evalQuadTangent,
} from '../components/Arrow';
import { computeZoomBoxVisibility } from '../components/Camera';
import { resolveNodeAccent } from '../components/Icons';
import { NodeBox } from '../components/Node';
import { TravelingPacket } from '../components/Packet';
import { getActiveMarks, getStruckOpacity } from '../components/StageOverlays';
import { clamp01, enterSpringFast, easeInOutCubic } from '../timeline';
import {
  SceneRenderProps,
  evaluateFocusState,
  getLabelMap,
} from './SceneTypes';
import {
  NetworkLinkSpec,
  collectNetworkNodes,
  computeNetworkLayout,
  computeStageClearance,
} from './sceneLayout';

interface RectBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function toRectBox(cx: number, cy: number, w: number, h: number, padX = 0, padY = 0): RectBox {
  return {
    left: cx - w / 2 - padX,
    right: cx + w / 2 + padX,
    top: cy - h / 2 - padY,
    bottom: cy + h / 2 + padY,
  };
}

function overlaps(a: RectBox, b: RectBox): number {
  const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return ox * oy;
}

function undirectedEdgeKey(a: string, b: string): string {
  return a < b ? `${a}<->${b}` : `${b}<->${a}`;
}

export const NetworkScene: React.FC<SceneRenderProps> = ({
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
  const declaredNodes = Array.isArray(scene?.nodes) ? scene.nodes : [];
  const labelOverrides = scene?.labels ?? {};

  const { nodeIds, links: allSegmentLinks } = collectNetworkNodes(
    scene,
    segment.directives,
  );
  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const isShort = isVertical && !heroMode;

  const positions = computeNetworkLayout(
    nodeIds,
    allSegmentLinks,
    width,
    height,
    isVertical,
    clearance.topReserve,
    clearance.bottomReserve,
    heroMode,
  );

  const arrowFontSize = isShort ? 38 : heroMode ? 18 : 28;
  const subFontSize = isShort ? 34 : heroMode ? 16 : 26;
  const reverseCurveOffset = isShort ? 190 : heroMode ? 84 : 135;

  // A1: All declared nodes (or all nodes when show_all/heroMode) appear within 6 frames of scene start
  const declaredSet = new Set(declaredNodes.map((n) => n.toLowerCase()));
  const nodeFirstStart = new Map<string, number>();
  for (const id of nodeIds) {
    if (heroMode || declaredSet.size === 0 || declaredSet.has(id.toLowerCase())) {
      nodeFirstStart.set(id, segment.startS);
    }
  }
  // Ad-hoc nodes not in scene.nodes appear at segment start too if referenced early, else on first directive
  for (const d of activeDirectives) {
    const p = d.payload;
    const refs: string[] = [];
    if (p.type === 'packet' || p.type === 'arrow') {
      refs.push(p.from, p.to);
    } else if (p.type === 'lock' || p.type === 'label') {
      refs.push(p.target);
    } else if (p.type === 'focus') {
      refs.push(...p.targets);
    }
    for (const r of refs) {
      if (nodeIds.includes(r) && !nodeFirstStart.has(r)) {
        nodeFirstStart.set(r, d.startS);
      }
    }
  }
  for (const id of nodeIds) {
    if (!nodeFirstStart.has(id)) {
      nodeFirstStart.set(id, segment.startS);
    }
  }

  const visibleDirectives = heroMode ? segment.directives : activeDirectives;
  const activeLinks: NetworkLinkSpec[] = [];
  for (const d of visibleDirectives) {
    if (d.payload.type === 'packet' || d.payload.type === 'arrow') {
      activeLinks.push({
        id: d.id,
        from: d.payload.from,
        to: d.payload.to,
        label: d.payload.label,
        startS: d.startS,
        lineEndS: d.lineEndS,
      });
    }
  }

  const focusEval = heroMode
    ? null
    : evaluateFocusState(activeDirectives, frame, fps, zoomFocusTarget);

  const knownNodeSet = new Set(nodeIds.map((id) => id.toLowerCase()));
  const dynamicLabels = getLabelMap(visibleDirectives, knownNodeSet);
  const marks = heroMode ? [] : getActiveMarks(activeDirectives, frame, fps, brand);

  const lockedTargets = new Set(
    visibleDirectives
      .filter((d) => d.payload.type === 'lock')
      .map((d) => (d.payload.type === 'lock' ? d.payload.target.toLowerCase() : '')),
  );
  const lockAll = lockedTargets.has('all') || lockedTargets.has('connection');

  const lockBadgeSize = isShort ? 48 : heroMode ? 30 : 40;
  const lockOverhang = Math.round(lockBadgeSize * 0.34) + 4;
  const subLabelHeight = subFontSize >= 32 ? 58 : 44;

  // Compute zoom visibility for every node so boxes (and labels) cut by edges or badges fade to 0
  const nodeZoomVis = new Map<string, number>();
  for (const id of nodeIds) {
    const box = positions.get(id);
    if (!box || heroMode || !camera) {
      nodeZoomVis.set(id, 1);
      continue;
    }
    const focusScale = focusEval ? focusEval.scaleFor(id) : 1;
    const isLocked = lockAll || lockedTargets.has(id.toLowerCase());
    const hasSubLabel = Boolean(dynamicLabels.get(id.toLowerCase()));
    const halfW = (box.width * focusScale) / 2 + (isLocked ? lockOverhang : 4);
    const halfHTop = (box.height * focusScale) / 2 + (isLocked ? lockOverhang : 4);
    const halfHBot = (box.height * focusScale) / 2 + (hasSubLabel ? subLabelHeight : 4);
    const vis = computeZoomBoxVisibility(
      {
        left: box.x - halfW,
        right: box.x + halfW,
        top: box.y - halfHTop,
        bottom: box.y + halfHBot,
      },
      camera,
      width,
      height,
      safeBounds,
    );
    nodeZoomVis.set(id, vis);
  }

  const DRAW_DUR = 0.28;
  const TRAVEL_DUR = 0.85;

  // Group fanout edges leaving the same source within a short window for staggered anchor placement
  const outEdgeCountByFrom = new Map<string, number>();
  for (const l of activeLinks) {
    outEdgeCountByFrom.set(l.from, (outEdgeCountByFrom.get(l.from) ?? 0) + 1);
  }
  const outEdgeSeenByFrom = new Map<string, number>();

  // Track next packet start on same undirected edge so finished labels fade before replacement
  const nextSameUndirected = new Map<number, number>();
  for (let i = 0; i < activeLinks.length; i++) {
    const keyI = undirectedEdgeKey(activeLinks[i]!.from, activeLinks[i]!.to);
    for (let j = i + 1; j < activeLinks.length; j++) {
      if (undirectedEdgeKey(activeLinks[j]!.from, activeLinks[j]!.to) === keyI) {
        nextSameUndirected.set(i, activeLinks[j]!.startS);
        break;
      }
    }
  }

  const seenUndirected = new Set<string>();
  const preparedLinks = activeLinks.flatMap((link, idx) => {
    const fromBox = positions.get(link.from);
    const toBox = positions.get(link.to);
    if (!fromBox || !toBox) {
      return [];
    }

    const dirKey = `${link.from}->${link.to}`;
    const revKey = `${link.to}->${link.from}`;
    const isReverse = seenUndirected.has(revKey) && !seenUndirected.has(dirKey);
    seenUndirected.add(dirKey);

    let curveOffset = isReverse ? reverseCurveOffset : 0;
    if (curveOffset === 0) {
      const mx = (fromBox.x + toBox.x) / 2;
      const my = (fromBox.y + toBox.y) / 2;
      for (const [otherId, ob] of positions.entries()) {
        if (otherId === link.from || otherId === link.to) continue;
        if (Math.hypot(ob.x - mx, ob.y - my) < Math.min(ob.width, ob.height) * 0.72) {
          curveOffset = reverseCurveOffset + 15;
          break;
        }
      }
    }

    const curve = computeEdgeCurve(fromBox, toBox, curveOffset, 10);
    const dt = heroMode ? 99 : timeS - link.startS;
    const drawP = clamp01(dt / DRAW_DUR);
    const travelP = clamp01((dt - DRAW_DUR * 0.65) / TRAVEL_DUR);
    const isActive = heroMode
      ? idx === activeLinks.length - 1
      : dt >= 0 && (timeS <= link.lineEndS || dt <= DRAW_DUR + TRAVEL_DUR + 0.5);
    const linkColor = resolveNodeAccent(link.to, brand);

    const heroPacketProgress =
      heroMode && idx === activeLinks.length - 1 ? 0.52 : travelP;
    const packetInFlight = heroPacketProgress > 0 && heroPacketProgress < 1;

    const fanIdx = outEdgeSeenByFrom.get(link.from) ?? 0;
    outEdgeSeenByFrom.set(link.from, fanIdx + 1);
    const fanTotal = outEdgeCountByFrom.get(link.from) ?? 1;
    const anchorOffsets = [0.5, 0.38, 0.62, 0.44, 0.56];
    const labelAnchorT =
      fanTotal > 1 ? anchorOffsets[fanIdx % anchorOffsets.length]! : 0.5;

    // Finished packet label fades to edge cleanly and then fades out so later packets don't collide
    let labelOpacity = 0;
    if (!packetInFlight) {
      if (heroMode) {
        labelOpacity = idx >= activeLinks.length - 2 ? 1 : 0;
      } else {
        const arriveS = link.startS + DRAW_DUR * 0.65 + TRAVEL_DUR;
        const sinceArrive = timeS - arriveS;
        if (sinceArrive >= 0) {
          const fadeIn = clamp01(sinceArrive / 0.16);
          const holdFadeOut =
            sinceArrive <= 0.85 ? 1 : clamp01(1 - (sinceArrive - 0.85) / 0.35);
          const nextOnSame = nextSameUndirected.get(idx);
          const replacedFadeOut =
            nextOnSame !== undefined && timeS >= nextOnSame
              ? clamp01(1 - (timeS - nextOnSame) / 0.15)
              : 1;
          labelOpacity = Math.min(fadeIn, holdFadeOut, replacedFadeOut);
        }
      }
    }

    // Compute edge unit tangent & outward unit normal at anchor
    const tang = evalQuadTangent(curve, labelAnchorT);
    const tLen = Math.hypot(tang.x, tang.y) || 1;
    const tx = tang.x / tLen;
    const ty = tang.y / tLen;
    let nx = -ty;
    let ny = tx;
    if (curveOffset !== 0) {
      const chordMidX = (curve.p0.x + curve.p2.x) / 2;
      const chordMidY = (curve.p0.y + curve.p2.y) / 2;
      const bowX = curve.p1.x - chordMidX;
      const bowY = curve.p1.y - chordMidY;
      if (nx * bowX + ny * bowY < 0) {
        nx = -nx;
        ny = -ny;
      }
    } else {
      const dx = toBox.x - fromBox.x;
      if (dx < -30 && nx > 0) {
        nx = -nx;
        ny = -ny;
      } else if (dx >= -30 && nx < 0) {
        nx = -nx;
        ny = -ny;
      }
    }

    const perpOffset = curveOffset !== 0 ? (isShort ? 38 : 28) : isShort ? 52 : 34;
    const anchorPt = evalQuadBezier(curve, labelAnchorT);
    const prefStaticPos: Point2D = {
      x: anchorPt.x + nx * perpOffset,
      y: anchorPt.y + ny * perpOffset,
    };

    return [
      {
        idx,
        link,
        curve,
        drawP,
        isActive,
        linkColor,
        heroPacketProgress,
        packetInFlight,
        labelOpacity,
        labelAnchorT,
        prefStaticPos,
        nx,
        ny,
        tx,
        ty,
      },
    ];
  });

  // Collision avoidance pass across visible node boxes + all visible static & in-flight packet labels
  const obstacles: RectBox[] = [];
  for (const id of nodeIds) {
    const box = positions.get(id);
    const startS = nodeFirstStart.get(id);
    if (!box || startS === undefined || (!heroMode && timeS < startS)) continue;
    obstacles.push(toRectBox(box.x, box.y, box.width, box.height, 12, 12));
  }

  interface LabelPlacementTask {
    kind: 'packet' | 'arrow';
    idx: number;
    prefX: number;
    prefY: number;
    w: number;
    h: number;
    nx: number;
    ny: number;
    tx: number;
    ty: number;
    priority: number;
  }

  const labelTasks: LabelPlacementTask[] = [];
  preparedLinks.forEach((item, listIdx) => {
    const text = item.link.label?.trim();
    if (!text) return;
    const sz = estimateEdgePillSize(text, arrowFontSize);
    if (item.packetInFlight) {
      const pt = evalQuadBezier(item.curve, easeInOutCubic(item.heroPacketProgress));
      const tang = evalQuadTangent(item.curve, easeInOutCubic(item.heroPacketProgress));
      const tLen = Math.hypot(tang.x, tang.y) || 1;
      const ptx = tang.x / tLen;
      const pty = tang.y / tLen;
      labelTasks.push({
        kind: 'packet',
        idx: listIdx,
        prefX: pt.x,
        prefY: pt.y,
        w: sz.width,
        h: sz.height,
        nx: item.nx,
        ny: item.ny,
        tx: ptx,
        ty: pty,
        priority: 1000 + item.idx,
      });
    } else if (item.labelOpacity > 0.02) {
      labelTasks.push({
        kind: 'arrow',
        idx: listIdx,
        prefX: item.prefStaticPos.x,
        prefY: item.prefStaticPos.y,
        w: sz.width,
        h: sz.height,
        nx: item.nx,
        ny: item.ny,
        tx: item.tx,
        ty: item.ty,
        priority: item.idx,
      });
    }
  });

  labelTasks.sort((a, b) => b.priority - a.priority);

  const placedLabelBoxes: RectBox[] = [];
  const resolvedArrowLabelPos = new Map<number, Point2D>();
  const resolvedPacketLabelPos = new Map<number, Point2D>();

  const minBoundY = clearance.topReserve + 8;
  const maxBoundY = height - clearance.bottomReserve - 8;

  for (const task of labelTasks) {
    const normalSteps = [0, 26, -26, 52, -52, 78, -78, 104, -104, 130, -130];
    const tangSteps = [0, 38, -38, 76, -76];

    let bestX = task.prefX;
    let bestY = task.prefY;
    let bestPenalty = Number.POSITIVE_INFINITY;

    outer: for (const ts of tangSteps) {
      for (const ns of normalSteps) {
        const cx = Math.min(
          width - task.w / 2 - 8,
          Math.max(task.w / 2 + 8, task.prefX + task.nx * ns + task.tx * ts),
        );
        const cy = Math.min(
          maxBoundY - task.h / 2,
          Math.max(minBoundY + task.h / 2, task.prefY + task.ny * ns + task.ty * ts),
        );
        const candidate = toRectBox(cx, cy, task.w, task.h, 8, 8);
        let overlapArea = 0;
        for (const ob of obstacles) {
          overlapArea += overlaps(candidate, ob);
        }
        for (const pl of placedLabelBoxes) {
          overlapArea += overlaps(candidate, pl) * 2;
        }
        const distPenalty = Math.hypot(cx - task.prefX, cy - task.prefY) * 0.05;
        const total = overlapArea + distPenalty;
        if (overlapArea === 0) {
          bestX = cx;
          bestY = cy;
          break outer;
        }
        if (total < bestPenalty) {
          bestPenalty = total;
          bestX = cx;
          bestY = cy;
        }
      }
    }

    placedLabelBoxes.push(toRectBox(bestX, bestY, task.w, task.h, 8, 8));
    if (task.kind === 'packet') {
      resolvedPacketLabelPos.set(task.idx, { x: bestX, y: bestY });
    } else {
      resolvedArrowLabelPos.set(task.idx, { x: bestX, y: bestY });
    }
  }

  const findMarkHit = (text: string | undefined) => {
    if (!text || marks.length === 0) return null;
    const low = text.toLowerCase();
    const hit = marks.find((m) => {
      const tok = (m.token ?? m.target).trim().toLowerCase();
      return tok.length > 0 && low.includes(tok);
    });
    return hit
      ? { color: hit.color, wipeProgress: hit.wipeProgress, opacity: hit.opacity }
      : null;
  };

  return (
    <div style={{ position: 'relative', width, height }}>
      <svg
        width={width}
        height={height}
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        {preparedLinks.map(
          (
            {
              link,
              curve,
              drawP,
              isActive,
              linkColor,
              labelOpacity,
              labelAnchorT,
              prefStaticPos,
            },
            listIdx,
          ) => {
            const baseDimOp = focusEval
              ? focusEval.opacityFor(`${link.from}->${link.to}`, true)
              : 1;
            const endpointVis = Math.min(
              nodeZoomVis.get(link.from) ?? 1,
              nodeZoomVis.get(link.to) ?? 1,
            );
            const effDimOp =
              (focusEval?.hasActiveFocus ? baseDimOp : isActive ? 0.95 : 0.65) *
              endpointVis;
            const labelPos = resolvedArrowLabelPos.get(listIdx) ?? prefStaticPos;
            const pillSz = link.label
              ? estimateEdgePillSize(link.label, arrowFontSize)
              : null;
            const labelZoomVis =
              !heroMode && camera && pillSz && labelOpacity > 0.02
                ? computeZoomBoxVisibility(
                    {
                      left: labelPos.x - pillSz.width / 2 - 4,
                      right: labelPos.x + pillSz.width / 2 + 4,
                      top: labelPos.y - pillSz.height / 2 - 4,
                      bottom: labelPos.y + pillSz.height / 2 + 4,
                    },
                    camera,
                    width,
                    height,
                    safeBounds,
                  )
                : 1;
            return (
              <NetworkArrow
                key={link.id}
                curve={curve}
                drawProgress={drawP}
                color={linkColor}
                brand={brand}
                active={isActive}
                dimOpacity={effDimOp}
                label={link.label}
                labelOpacity={labelOpacity * labelZoomVis}
                labelPos={labelPos}
                labelAnchorT={labelAnchorT}
                fontSize={arrowFontSize}
                markHit={findMarkHit(link.label)}
              />
            );
          },
        )}
      </svg>

      {nodeIds.map((id) => {
        const box = positions.get(id);
        const startS = nodeFirstStart.get(id);
        if (!box || startS === undefined || (!heroMode && timeS < startS)) {
          return null;
        }

        const enterP = heroMode
          ? 1
          : enterSpringFast(frame, Math.round(startS * fps), fps);

        let pulseP = 0;
        if (!heroMode) {
          for (const link of activeLinks) {
            if (link.to === id) {
              const arrT = timeS - (link.startS + DRAW_DUR * 0.65 + TRAVEL_DUR);
              if (arrT >= 0 && arrT <= 0.45) {
                pulseP = Math.max(pulseP, Math.sin((arrT / 0.45) * Math.PI));
              }
            }
          }
        }

        const focusRing = focusEval ? focusEval.ringFor(id) : 0;
        const focusOp = focusEval ? focusEval.opacityFor(id) : 1;
        const focusScale = focusEval ? focusEval.scaleFor(id) : 1;
        const desat = focusEval ? focusEval.desaturateFor(id) : 0;
        const struckOp = heroMode ? 1 : getStruckOpacity(activeDirectives, id, frame, fps);
        const zoomVis = nodeZoomVis.get(id) ?? 1;
        const locked = lockAll || lockedTargets.has(id.toLowerCase());
        const subLabel = dynamicLabels.get(id.toLowerCase());
        const displayLabel = labelOverrides[id] ?? id;

        const nodeFontSize = isShort
          ? displayLabel.length > 9
            ? 42
            : 46
          : heroMode
            ? 20
            : 32;
        const iconSize = isShort
          ? box.height >= 185
            ? 66
            : 54
          : heroMode
            ? 36
            : 52;

        return (
          <NodeBox
            key={id}
            id={id}
            label={displayLabel}
            subLabel={subLabel}
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            brand={brand}
            focusProgress={focusRing}
            opacityOverride={focusOp * struckOp * zoomVis}
            scaleOverride={focusScale}
            desaturate={desat}
            locked={locked}
            enterProgress={enterP}
            pulseProgress={pulseP}
            fontSize={nodeFontSize}
            subFontSize={subFontSize}
            iconSize={iconSize}
            lockBadgeSize={lockBadgeSize}
            marks={marks}
          />
        );
      })}

      {/* Traveling packets rendered above nodes so pills never clip on borders */}
      <svg
        width={width}
        height={height}
        style={{
          position: 'absolute',
          inset: 0,
          overflow: 'visible',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        {preparedLinks.map(({ link, curve, heroPacketProgress }, listIdx) => {
          const endpointVis = Math.min(
            nodeZoomVis.get(link.from) ?? 1,
            nodeZoomVis.get(link.to) ?? 1,
          );
          if (endpointVis <= 0.01) {
            return null;
          }
          const pktLabelPos = resolvedPacketLabelPos.get(listIdx);
          if (!heroMode && camera && link.label && pktLabelPos) {
            const pSz = estimateEdgePillSize(link.label, arrowFontSize);
            const pVis = computeZoomBoxVisibility(
              {
                left: pktLabelPos.x - pSz.width / 2 - 4,
                right: pktLabelPos.x + pSz.width / 2 + 4,
                top: pktLabelPos.y - pSz.height / 2 - 4,
                bottom: pktLabelPos.y + pSz.height / 2 + 4,
              },
              camera,
              width,
              height,
              safeBounds,
            );
            if (pVis <= 0.01) {
              return null;
            }
          }
          return (
            <TravelingPacket
              key={link.id}
              curve={curve}
              progress={heroPacketProgress}
              label={link.label}
              labelPos={pktLabelPos}
              color={brand.cyan}
              brand={brand}
              fontSize={arrowFontSize}
              markHit={findMarkHit(link.label)}
            />
          );
        })}
      </svg>
    </div>
  );
};
