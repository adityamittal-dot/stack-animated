import React from 'react';
import {
  BoxRect,
  NetworkArrow,
  computeEdgeCurve,
} from '../components/Arrow';
import { resolveNodeAccent } from '../components/Icons';
import { NodeBox } from '../components/Node';
import { TravelingPacket } from '../components/Packet';
import {
  ParsedDirective,
  clamp01,
  enterSpring,
} from '../timeline';
import {
  SceneBadges,
  SceneRenderProps,
  getLabelMap,
  getLatestHighlight,
} from './SceneTypes';

interface LinkSpec {
  id: string;
  from: string;
  to: string;
  label?: string;
  startS: number;
  lineEndS: number;
}

function computeNodePositions(
  nodes: string[],
  allLinks: LinkSpec[],
  width: number,
  height: number,
  isVertical: boolean,
  hasBadges: boolean,
  heroMode: boolean,
): Map<string, BoxRect> {
  const positions = new Map<string, BoxRect>();
  const n = nodes.length;
  if (n === 0) {
    return positions;
  }

  // Build adjacency to find BFS layers from nodes[0]
  const adj = new Map<string, string[]>();
  for (const id of nodes) {
    adj.set(id, []);
  }
  for (const l of allLinks) {
    if (adj.has(l.from) && adj.has(l.to) && l.from !== l.to) {
      adj.get(l.from)!.push(l.to);
    }
  }

  const layerOf = new Map<string, number>();
  const root = nodes[0]!;
  layerOf.set(root, 0);
  const queue: string[] = [root];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLayer = layerOf.get(curr)!;
    for (const next of adj.get(curr) ?? []) {
      if (!layerOf.has(next)) {
        layerOf.set(next, currLayer + 1);
        queue.push(next);
      }
    }
  }

  // Assign unreached nodes sequentially after maxLayer
  let maxAssigned = Math.max(0, ...layerOf.values());
  for (const id of nodes) {
    if (!layerOf.has(id)) {
      maxAssigned += 1;
      layerOf.set(id, maxAssigned);
    }
  }

  const layers: string[][] = [];
  for (const id of nodes) {
    const l = layerOf.get(id) ?? 0;
    while (layers.length <= l) {
      layers.push([]);
    }
    layers[l]!.push(id);
  }

  const isShort = isVertical && !heroMode;

  if (isShort) {
    // Split wide layers (> 3 nodes) into sub-rows so every node keeps >= 304px width for 40+ px labels
    const visualRows: string[][] = [];
    for (const layerNodes of layers) {
      if (layerNodes.length <= 3) {
        visualRows.push(layerNodes);
      } else if (layerNodes.length === 4) {
        visualRows.push(layerNodes.slice(0, 2), layerNodes.slice(2, 4));
      } else {
        for (let i = 0; i < layerNodes.length; i += 3) {
          visualRows.push(layerNodes.slice(i, i + 3));
        }
      }
    }

    const numRows = visualRows.length;
    const maxCols = Math.max(1, ...visualRows.map((r) => r.length));
    const isPureChain = maxCols === 1 && numRows >= 3;

    const topOffset = hasBadges ? 90 : 8;
    const availW = width - 8;
    const availH = height - topOffset - 14;
    const colGap = maxCols === 3 ? 24 : 36;

    const boxW = isPureChain
      ? Math.min(390, Math.floor(availW * 0.42))
      : Math.min(400, Math.floor((availW - (maxCols - 1) * colGap) / maxCols));

    const rowGap = numRows >= 5 ? 40 : numRows === 4 ? 72 : 110;
    const boxH = Math.min(
      204,
      Math.max(132, Math.floor((availH - (numRows - 1) * rowGap) / Math.max(2, numRows))),
    );

    const padY = topOffset + boxH / 2 + 6;
    const maxSpanY = Math.max(1, height - padY - boxH / 2 - 12);
    const spanY = numRows === 2 ? Math.min(maxSpanY, 440) : maxSpanY;
    const startY = numRows === 2 ? topOffset + (availH - spanY) / 2 : padY;

    visualRows.forEach((rowNodes, ri) => {
      const k = rowNodes.length;
      const y = numRows === 1 ? topOffset + availH / 2 : startY + (ri / (numRows - 1)) * spanY;
      rowNodes.forEach((id, idx) => {
        let x: number;
        if (k === 1) {
          if (isPureChain) {
            const leftX = boxW / 2 + 12;
            const rightX = width - boxW / 2 - 12;
            x = ri % 2 === 0 ? leftX : rightX;
          } else {
            x = width / 2;
          }
        } else {
          const totalRowW = k * boxW + (k - 1) * colGap;
          const rowLeft = (width - totalRowW) / 2;
          x = rowLeft + boxW / 2 + idx * (boxW + colGap);
        }
        positions.set(id, { x, y, width: boxW, height: boxH });
      });
    });

    return positions;
  }

  // Horizontal (16:9 Long) or Thumbnail heroMode (656x644)
  const numLayers = layers.length;
  const maxNodesInLayer = Math.max(1, ...layers.map((l) => l.length));
  const isPureChain = maxNodesInLayer === 1 && numLayers >= 3;

  const topOffset = hasBadges ? (heroMode ? 52 : 76) : 20;
  const availW = width - (heroMode ? 36 : 48);
  const availH = height - topOffset - 24;

  const boxW = isVertical
    ? Math.min(188, Math.max(148, Math.floor((availW - (maxNodesInLayer - 1) * 20) / Math.max(2, maxNodesInLayer))))
    : Math.min(320, Math.max(220, Math.floor((availW - (numLayers - 1) * 90) / Math.max(2, numLayers))));

  const boxH = isVertical
    ? Math.min(122, Math.max(92, Math.floor((availH - (numLayers - 1) * 44) / Math.max(2, numLayers))))
    : Math.min(176, Math.max(122, Math.floor((availH - (maxNodesInLayer - 1) * 44) / Math.max(2, maxNodesInLayer))));

  const padX = boxW / 2 + (heroMode ? 18 : 24);
  const padY = topOffset + boxH / 2 + 14;
  const spanX = Math.max(1, width - 2 * padX);
  const spanY = Math.max(1, height - padY - boxH / 2 - 20);

  layers.forEach((layerNodes, li) => {
    const k = layerNodes.length;
    layerNodes.forEach((id, idx) => {
      if (isVertical) {
        const y = numLayers === 1 ? padY + spanY / 2 : padY + (li / (numLayers - 1)) * spanY;
        let x: number;
        if (k === 1) {
          x = isPureChain ? width / 2 + (li % 2 === 0 ? -0.18 : 0.18) * width : width / 2;
        } else {
          const marginX = Math.max(padX, (width - (k - 1) * (boxW + 24)) / 2);
          const localSpanX = Math.max(1, width - 2 * marginX);
          x = marginX + (idx / (k - 1)) * localSpanX;
        }
        positions.set(id, { x, y, width: boxW, height: boxH });
      } else {
        const x = numLayers === 1 ? padX + spanX / 2 : padX + (li / (numLayers - 1)) * spanX;
        let y: number;
        if (k === 1) {
          if (isPureChain) {
            const zig = li % 2 === 0 ? -0.14 : 0.14;
            y = topOffset + availH / 2 + zig * availH;
          } else {
            y = topOffset + availH / 2;
          }
        } else {
          const marginY = Math.max(padY, topOffset + (availH - (k - 1) * (boxH + 44)) / 2);
          const localSpanY = Math.max(1, topOffset + availH - marginY - (marginY - topOffset));
          y = marginY + (idx / (k - 1)) * localSpanY;
        }
        positions.set(id, { x, y, width: boxW, height: boxH });
      }
    });
  });

  return positions;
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
}) => {
  const declaredNodes = Array.isArray(scene?.nodes) ? scene.nodes : [];
  const labelOverrides = scene?.labels ?? {};
  const showAll = Boolean(scene?.show_all) || heroMode;

  // Collect all links across the segment to compute deterministic stable node layout
  const allSegmentLinks: LinkSpec[] = [];
  for (const d of segment.directives) {
    if (d.payload.type === 'packet' || d.payload.type === 'arrow') {
      allSegmentLinks.push({
        id: d.id,
        from: d.payload.from,
        to: d.payload.to,
        label: d.payload.label,
        startS: d.startS,
        lineEndS: d.lineEndS,
      });
    }
  }

  // Include any ad-hoc nodes referenced in directives that weren't listed in scene.nodes
  const nodeIds = [...declaredNodes];
  for (const l of allSegmentLinks) {
    if (!nodeIds.includes(l.from)) nodeIds.push(l.from);
    if (!nodeIds.includes(l.to)) nodeIds.push(l.to);
  }

  const hasBadges = activeDirectives.some((d) => d.payload.type === 'badge');
  const isShort = isVertical && !heroMode;
  const positions = computeNodePositions(
    nodeIds,
    allSegmentLinks,
    width,
    height,
    isVertical,
    hasBadges,
    heroMode,
  );

  const arrowFontSize = isShort ? 36 : heroMode ? 18 : 26;
  const subFontSize = isShort ? 34 : heroMode ? 16 : 26;
  const reverseCurveOffset = isShort ? 175 : heroMode ? 80 : 120;

  // Determine when each node first appears
  const nodeFirstStart = new Map<string, number>();
  if (showAll) {
    for (const id of nodeIds) {
      nodeFirstStart.set(id, segment.startS);
    }
  } else {
    for (const d of segment.directives) {
      const p = d.payload;
      const refs: string[] = [];
      if (p.type === 'packet' || p.type === 'arrow') {
        refs.push(p.from, p.to);
      } else if (p.type === 'highlight' || p.type === 'lock' || p.type === 'label') {
        refs.push(p.target);
      }
      for (const r of refs) {
        if (nodeIds.includes(r) && !nodeFirstStart.has(r)) {
          nodeFirstStart.set(r, d.startS);
        }
      }
    }
    if (nodeIds[0] && !nodeFirstStart.has(nodeIds[0])) {
      nodeFirstStart.set(nodeIds[0], segment.startS);
    }
  }

  // Active links up to current timeS (or all in heroMode)
  const visibleDirectives: ParsedDirective[] = heroMode
    ? segment.directives
    : activeDirectives;

  const activeLinks: LinkSpec[] = [];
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

  const hlTarget = heroMode ? null : getLatestHighlight(activeDirectives)?.toLowerCase() ?? null;
  const dynamicLabels = getLabelMap(visibleDirectives);
  const lockedTargets = new Set(
    visibleDirectives
      .filter((d): d is ParsedDirective & { payload: { type: 'lock'; target: string } } =>
        d.payload.type === 'lock',
      )
      .map((d) => d.payload.target.toLowerCase()),
  );
  const lockAll = lockedTargets.has('all') || lockedTargets.has('connection');

  const DRAW_DUR = 0.28;
  const TRAVEL_DUR = 0.85;

  // Track which undirected pair already has an arrow drawn so reverse edges curve cleanly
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
    // Nudge curve away from intermediate nodes if straight line passes near another box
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
    const isActive =
      heroMode
        ? idx === activeLinks.length - 1
        : dt >= 0 && (timeS <= link.lineEndS || dt <= DRAW_DUR + TRAVEL_DUR + 0.5);
    const linkColor = resolveNodeAccent(link.to, brand);

    const heroPacketProgress = heroMode && idx === activeLinks.length - 1 ? 0.52 : travelP;
    const packetInFlight = heroPacketProgress > 0 && heroPacketProgress < 1;
    const labelOpacity = packetInFlight
      ? 0
      : heroMode
        ? 1
        : clamp01((dt - (DRAW_DUR * 0.65 + TRAVEL_DUR * 0.75)) / 0.25);

    return [{
      link,
      curve,
      drawP,
      isActive,
      linkColor,
      heroPacketProgress,
      labelOpacity,
    }];
  });

  return (
    <div style={{ position: 'relative', width, height }}>
      <SceneBadges
        directives={activeDirectives}
        frame={frame}
        fps={fps}
        brand={brand}
        isVertical={isVertical}
        heroMode={heroMode}
      />

      <svg
        width={width}
        height={height}
        style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}
      >
        {preparedLinks.map(({ link, curve, drawP, isActive, linkColor, labelOpacity }) => (
          <NetworkArrow
            key={link.id}
            curve={curve}
            drawProgress={drawP}
            color={linkColor}
            brand={brand}
            active={isActive}
            dimmed={Boolean(hlTarget)}
            label={link.label}
            labelOpacity={labelOpacity}
            fontSize={arrowFontSize}
          />
        ))}
      </svg>

      {nodeIds.map((id) => {
        const box = positions.get(id);
        const startS = nodeFirstStart.get(id);
        if (!box || startS === undefined || (!heroMode && timeS < startS)) {
          return null;
        }

        const enterP = heroMode
          ? 1
          : enterSpring(frame, Math.round(startS * fps), fps);

        // Arrival pulse when a packet finishes traveling to this node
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

        const isHl = hlTarget === id.toLowerCase();
        const dimmed = Boolean(hlTarget && !isHl);
        const locked = lockAll || lockedTargets.has(id.toLowerCase());
        const subLabel = dynamicLabels.get(id.toLowerCase());
        const displayLabel = labelOverrides[id] ?? id;

        const nodeFontSize = isShort
          ? (displayLabel.length > 9 ? 40 : 44)
          : heroMode
            ? 20
            : 30;
        const iconSize = isShort
          ? (box.height >= 185 ? 64 : 52)
          : heroMode
            ? 36
            : 50;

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
            highlighted={isHl}
            dimmed={dimmed}
            locked={locked}
            enterProgress={enterP}
            pulseProgress={pulseP}
            fontSize={nodeFontSize}
            subFontSize={subFontSize}
            iconSize={iconSize}
            lockBadgeSize={isShort ? 48 : heroMode ? 30 : 40}
          />
        );
      })}

      {/* Render traveling packets above nodes so wide label pills are never clipped by node borders */}
      <svg
        width={width}
        height={height}
        style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 10 }}
      >
        {preparedLinks.map(({ link, curve, heroPacketProgress }) => (
          <TravelingPacket
            key={link.id}
            curve={curve}
            progress={heroPacketProgress}
            label={link.label}
            color={brand.cyan}
            brand={brand}
            fontSize={arrowFontSize}
          />
        ))}
      </svg>
    </div>
  );
};
