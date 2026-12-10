import { BoxRect } from '../components/Arrow';
import { ParsedDirective, SceneDef, SceneSegment } from '../timeline';

export interface StageClearance {
  hasBadges: boolean;
  hasTopCount: boolean;
  hasBottomRow: boolean;
  hasBottomLabel: boolean;
  topReserve: number;
  bottomReserve: number;
}

export function isNodeTargetedLabel(
  d: ParsedDirective,
  knownTargets: Set<string>,
): boolean {
  if (d.payload.type !== 'label') return false;
  return (
    Boolean(d.payload.text) &&
    knownTargets.has(d.payload.target.toLowerCase())
  );
}

export function computeStageClearance(
  segment: SceneSegment,
  scene: SceneDef | null,
  isVertical: boolean,
  heroMode = false,
): StageClearance {
  const kind = scene?.kind?.toLowerCase() ?? '';
  const isShort = isVertical && !heroMode;

  const knownTargets = new Set<string>();
  if (kind === 'network') {
    for (const id of segment.scene?.nodes ?? []) {
      knownTargets.add(id.toLowerCase());
    }
    for (const d of segment.directives) {
      if (d.payload.type === 'packet' || d.payload.type === 'arrow') {
        knownTargets.add(d.payload.from.toLowerCase());
        knownTargets.add(d.payload.to.toLowerCase());
      }
    }
  } else if (kind === 'sequence') {
    for (const id of segment.scene?.actors ?? ['browser', 'server']) {
      knownTargets.add(id.toLowerCase());
    }
  }

  const hasBadges =
    !heroMode &&
    segment.directives.some((d) => d.payload.type === 'badge');
  const hasTopCount =
    !heroMode &&
    segment.directives.some((d) => d.payload.type === 'count' && !d.payload.at);
  const hasBottomRow =
    !heroMode &&
    kind !== 'table' &&
    segment.directives.some((d) => d.payload.type === 'row');
  const hasBottomLabel =
    !heroMode &&
    kind !== 'terminal' &&
    segment.directives.some(
      (d) =>
        d.payload.type === 'label' && !isNodeTargetedLabel(d, knownTargets),
    );

  const topReserve =
    (hasBadges ? (isShort ? 94 : 72) : 12) +
    (hasTopCount ? (isShort ? 124 : 92) : 0);
  const bottomReserve =
    (hasBottomRow ? (isShort ? 92 : 68) : 0) +
    (hasBottomLabel ? (isShort ? 72 : 54) : 0);

  return {
    hasBadges,
    hasTopCount,
    hasBottomRow,
    hasBottomLabel,
    topReserve,
    bottomReserve,
  };
}

export interface NetworkLinkSpec {
  id: string;
  from: string;
  to: string;
  label?: string;
  startS: number;
  lineEndS: number;
}

export function collectNetworkNodes(
  scene: SceneDef | null,
  directives: ParsedDirective[],
): { nodeIds: string[]; links: NetworkLinkSpec[] } {
  const declared = Array.isArray(scene?.nodes) ? scene.nodes : [];
  const links: NetworkLinkSpec[] = [];
  for (const d of directives) {
    if (d.payload.type === 'packet' || d.payload.type === 'arrow') {
      links.push({
        id: d.id,
        from: d.payload.from,
        to: d.payload.to,
        label: d.payload.label,
        startS: d.startS,
        lineEndS: d.lineEndS,
      });
    }
  }
  const nodeIds = [...declared];
  for (const l of links) {
    if (!nodeIds.includes(l.from)) nodeIds.push(l.from);
    if (!nodeIds.includes(l.to)) nodeIds.push(l.to);
  }
  return { nodeIds, links };
}

export function computeNetworkLayout(
  nodes: string[],
  allLinks: NetworkLinkSpec[],
  width: number,
  height: number,
  isVertical: boolean,
  topOffset: number,
  bottomReserve: number,
  heroMode: boolean,
): Map<string, BoxRect> {
  const positions = new Map<string, BoxRect>();
  const n = nodes.length;
  if (n === 0) {
    return positions;
  }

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

    const availW = width - 16;
    const availH = Math.max(260, height - topOffset - bottomReserve - 16);
    const colGap = maxCols === 3 ? 22 : 34;

    const multiBoxW = Math.min(
      360,
      Math.floor((availW - (maxCols - 1) * colGap) / maxCols),
    );
    const singleBoxW = isPureChain
      ? Math.min(410, Math.floor(availW * 0.44))
      : Math.min(440, Math.floor(availW * 0.46));

    const minRowGap = numRows >= 5 ? 64 : numRows === 4 ? 96 : 136;
    const boxH = Math.min(
      216,
      Math.max(
        142,
        Math.floor((availH - (numRows - 1) * minRowGap) / Math.max(2, numRows)),
      ),
    );

    const padY = topOffset + boxH / 2 + 12;
    const maxSpanY = Math.max(1, height - bottomReserve - padY - boxH / 2 - 12);
    const spanY = numRows === 2 ? Math.min(maxSpanY, 480) : maxSpanY;
    const startY = numRows === 2 ? topOffset + (availH - spanY) / 2 : padY;

    visualRows.forEach((rowNodes, ri) => {
      const k = rowNodes.length;
      const boxW = k === 1 ? singleBoxW : multiBoxW;
      const y =
        numRows === 1
          ? topOffset + availH / 2
          : startY + (ri / (numRows - 1)) * spanY;
      rowNodes.forEach((id, idx) => {
        let x: number;
        if (k === 1) {
          if (isPureChain) {
            const leftX = boxW / 2 + 14;
            const rightX = width - boxW / 2 - 14;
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

  // Horizontal (16:9 Long) or Thumbnail heroMode
  const numLayers = layers.length;
  const maxNodesInLayer = Math.max(1, ...layers.map((l) => l.length));
  const isPureChain = maxNodesInLayer === 1 && numLayers >= 3;

  const availW = width - (heroMode ? 36 : 56);
  const availH = Math.max(200, height - topOffset - bottomReserve - 20);

  const boxW = isVertical
    ? Math.min(
        196,
        Math.max(
          148,
          Math.floor(
            (availW - (maxNodesInLayer - 1) * 20) /
              Math.max(2, maxNodesInLayer),
          ),
        ),
      )
    : Math.min(
        340,
        Math.max(
          220,
          Math.floor((availW - (numLayers - 1) * 96) / Math.max(2, numLayers)),
        ),
      );

  const boxH = isVertical
    ? Math.min(
        124,
        Math.max(
          92,
          Math.floor((availH - (numLayers - 1) * 44) / Math.max(2, numLayers)),
        ),
      )
    : Math.min(
        186,
        Math.max(
          126,
          Math.floor(
            (availH - (maxNodesInLayer - 1) * 48) /
              Math.max(2, maxNodesInLayer),
          ),
        ),
      );

  const padX = boxW / 2 + (heroMode ? 18 : 28);
  const padY = topOffset + boxH / 2 + 16;
  const spanX = Math.max(1, width - 2 * padX);
  const spanY = Math.max(1, height - bottomReserve - padY - boxH / 2 - 20);

  layers.forEach((layerNodes, li) => {
    const k = layerNodes.length;
    layerNodes.forEach((id, idx) => {
      if (isVertical) {
        const y =
          numLayers === 1
            ? padY + spanY / 2
            : padY + (li / (numLayers - 1)) * spanY;
        let x: number;
        if (k === 1) {
          x = isPureChain
            ? width / 2 + (li % 2 === 0 ? -0.18 : 0.18) * width
            : width / 2;
        } else {
          const marginX = Math.max(
            padX,
            (width - (k - 1) * (boxW + 24)) / 2,
          );
          const localSpanX = Math.max(1, width - 2 * marginX);
          x = marginX + (idx / (k - 1)) * localSpanX;
        }
        positions.set(id, { x, y, width: boxW, height: boxH });
      } else {
        const x =
          numLayers === 1
            ? padX + spanX / 2
            : padX + (li / (numLayers - 1)) * spanX;
        let y: number;
        if (k === 1) {
          if (isPureChain) {
            const zig = li % 2 === 0 ? -0.14 : 0.14;
            y = topOffset + availH / 2 + zig * availH;
          } else {
            y = topOffset + availH / 2;
          }
        } else {
          const marginY = Math.max(
            padY,
            topOffset + (availH - (k - 1) * (boxH + 44)) / 2,
          );
          const localSpanY = Math.max(
            1,
            topOffset + availH - marginY - (marginY - topOffset),
          );
          y = marginY + (idx / (k - 1)) * localSpanY;
        }
        positions.set(id, { x, y, width: boxW, height: boxH });
      }
    });
  });

  return positions;
}

export interface SequenceLayoutInfo {
  actors: string[];
  actorXs: number[];
  actorCenterY: number;
  boxW: number;
  boxH: number;
  lifelineTopY: number;
  lifelineBottomY: number;
  rowStep: number;
}

export function computeSequenceLayout(
  scene: SceneDef | null,
  width: number,
  height: number,
  isVertical: boolean,
  topReserve: number,
  bottomReserve: number,
  eventCount: number,
  heroMode = false,
): SequenceLayoutInfo {
  const actors =
    Array.isArray(scene?.actors) && scene.actors.length > 0
      ? scene.actors
      : ['browser', 'server'];
  const count = actors.length;
  const isShort = isVertical && !heroMode;

  const headerTop = topReserve + (isShort ? 10 : heroMode ? 8 : 12);
  const lockBadgeSize = isShort ? 48 : heroMode ? 28 : 40;
  const lockOverhang = heroMode ? 12 : Math.round(lockBadgeSize * 0.34) + 5;
  const glowMargin = heroMode ? 4 : 18;
  const focusScale = heroMode ? 1 : 1.04;
  const driftFactor = heroMode ? 1 : 1.03;
  const minEdgeMargin = heroMode ? 12 : 26;
  const driftSlack =
    width / 2 - (width / 2 - minEdgeMargin) / driftFactor;
  const outerConst = lockOverhang * focusScale + glowMargin + driftSlack;
  const minInnerGap = isShort ? 24 : 48;
  const maxFitBoxW = Math.max(
    140,
    Math.floor(
      (width - 2 * outerConst - Math.max(0, count - 1) * minInnerGap) /
        (Math.max(1, count) * focusScale),
    ),
  );

  const boxW = isShort
    ? count <= 2
      ? Math.min(356, maxFitBoxW)
      : Math.min(316, maxFitBoxW)
    : heroMode
      ? Math.min(200, Math.floor((width - 40) / Math.max(2, count)))
      : Math.min(360, maxFitBoxW);
  const boxH = isShort ? 176 : heroMode ? 96 : 158;

  const minMarginX = Math.ceil((boxW / 2) * focusScale + outerConst);
  const marginX = isShort
    ? minMarginX
    : heroMode
      ? Math.max(boxW / 2 + 24, width * 0.22)
      : count <= 2
        ? Math.max(minMarginX, width * 0.22)
        : minMarginX;
  const usableW = Math.max(100, width - 2 * marginX);
  const actorXs = actors.map((_, idx) =>
    count === 1 ? width / 2 : marginX + (idx / (count - 1)) * usableW,
  );

  const actorCenterY = headerTop + boxH / 2;
  const lifelineTopY = headerTop + boxH + (isShort ? 26 : 22);
  const lifelineBottomY = height - bottomReserve - (isShort ? 18 : 22);
  const availH = Math.max(200, lifelineBottomY - lifelineTopY);
  const maxStep = isShort ? 156 : 122;
  const rowStep = Math.min(
    maxStep,
    Math.floor(availH / Math.max(4.8, Math.max(1, eventCount) + 0.3)),
  );

  return {
    actors,
    actorXs,
    actorCenterY,
    boxW,
    boxH,
    lifelineTopY,
    lifelineBottomY,
    rowStep,
  };
}

/**
 * Resolves a named scene element into stage-local {x (center), y (center), width, height}
 * for virtual camera zoom/pan, `count: at=`, and `strike:`.
 */
export function resolveSceneElementRect(
  segment: SceneSegment,
  scene: SceneDef | null,
  activeDirectives: ParsedDirective[],
  width: number,
  height: number,
  isVertical: boolean,
  target: string,
): BoxRect | null {
  const clean = target.trim().toLowerCase();
  if (!clean || clean === 'all' || clean === 'stage') {
    return { x: width / 2, y: height / 2, width, height };
  }

  const kind = scene?.kind?.toLowerCase() ?? '';
  const clearance = computeStageClearance(segment, scene, isVertical, false);

  if (kind === 'network') {
    const { nodeIds, links } = collectNetworkNodes(scene, segment.directives);
    const positions = computeNetworkLayout(
      nodeIds,
      links,
      width,
      height,
      isVertical,
      clearance.topReserve,
      clearance.bottomReserve,
      false,
    );
    for (const [id, box] of positions.entries()) {
      if (id.toLowerCase() === clean) {
        return box;
      }
    }
    const partial = [...positions.entries()].find(([id]) =>
      id.toLowerCase().includes(clean),
    );
    if (partial) return partial[1];
  }

  if (kind === 'sequence') {
    const events = activeDirectives.filter(
      (d) =>
        d.payload.type === 'arrow' ||
        d.payload.type === 'packet' ||
        d.payload.type === 'lock',
    );
    const seq = computeSequenceLayout(
      scene,
      width,
      height,
      isVertical,
      clearance.topReserve,
      clearance.bottomReserve,
      events.length,
      false,
    );
    const aIdx = seq.actors.findIndex((a) => a.toLowerCase() === clean);
    if (aIdx >= 0) {
      return {
        x: seq.actorXs[aIdx]!,
        y: seq.actorCenterY,
        width: seq.boxW,
        height: seq.boxH,
      };
    }
    if (clean === 'connection' || clean === 'lock' || clean === 'tls') {
      const lockEvIdx = events.findIndex((d) => d.payload.type === 'lock');
      const idx = lockEvIdx >= 0 ? lockEvIdx : Math.floor(events.length / 2);
      const y = seq.lifelineTopY + (idx + 0.65) * seq.rowStep;
      return {
        x: width / 2,
        y,
        width: Math.max(320, (seq.actorXs[seq.actorXs.length - 1]! - seq.actorXs[0]!) + 60),
        height: seq.rowStep * 1.3,
      };
    }
  }

  if (kind === 'browser') {
    const isShort = isVertical;
    const winW = isShort ? Math.min(980, width) : Math.min(1480, width - 60);
    const winH = Math.max(
      420,
      height - clearance.topReserve - clearance.bottomReserve - 16,
    );
    const winCenterY = clearance.topReserve + winH / 2 + 8;
    if (clean === 'url' || clean === 'address' || clean === 'bar') {
      return {
        x: width / 2,
        y: winCenterY - winH / 2 + (isShort ? 128 : 106),
        width: winW * 0.85,
        height: isShort ? 110 : 90,
      };
    }
    if (clean === 'viewport' || clean === 'page' || clean === 'code') {
      return {
        x: width / 2,
        y: winCenterY + (isShort ? 78 : 66),
        width: winW * 0.94,
        height: winH * 0.72,
      };
    }
    return { x: width / 2, y: winCenterY, width: winW, height: winH };
  }

  if (kind === 'code') {
    const lineMatch = clean.match(/^l(\d+)(?:-l?(\d+))?$/);
    const cardW = isVertical ? Math.min(980, width) : Math.min(1360, width - 100);
    const cardH = Math.min(height - clearance.topReserve - clearance.bottomReserve - 32, 760);
    if (lineMatch && lineMatch[1]) {
      const lNum = Number(lineMatch[1]);
      const source = typeof scene?.source === 'string' ? scene.source : '';
      const total = Math.max(4, source.split('\n').length);
      const frac = Math.min(1, Math.max(0, (lNum - 0.5) / total));
      return {
        x: width / 2,
        y: height / 2 - cardH * 0.35 + frac * cardH * 0.72,
        width: cardW * 0.92,
        height: 110,
      };
    }
    return { x: width / 2, y: height / 2, width: cardW, height: cardH };
  }

  if (kind === 'table') {
    const tableW = isVertical ? Math.min(980, width) : Math.min(1440, width - 80);
    const tableH = Math.min(height - clearance.topReserve - clearance.bottomReserve - 32, 780);
    return { x: width / 2, y: height / 2, width: tableW, height: tableH };
  }

  if (kind === 'steps' || kind === 'terminal') {
    const w = isVertical ? Math.min(980, width) : Math.min(1380, width - 100);
    const h = Math.min(height - clearance.topReserve - clearance.bottomReserve - 32, 820);
    return { x: width / 2, y: height / 2, width: w, height: h };
  }

  return {
    x: width / 2,
    y: height / 2,
    width: width * 0.75,
    height: height * 0.6,
  };
}
