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
import { ParsedDirective, enterSpringFast } from '../timeline';
import {
  SceneRenderProps,
  evaluateFocusState,
  getLatestHighlight,
} from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

interface TableRowItem {
  id: string;
  cells: string[];
  startS: number;
}

function resolveHighlightedRowIdx(
  target: string | null,
  allDirectives: ParsedDirective[],
  rows: TableRowItem[],
): number | null {
  if (!target) {
    return null;
  }
  const m = target.match(/^(?:row|r)?(\d+)$/i);
  if (m && m[1]) {
    const num = Number(m[1]);
    const usesZeroBased = allDirectives.some(
      (d) =>
        d.payload.type === 'focus' &&
        d.payload.targets.some((t) => /^row0$/i.test(t)),
    );
    if (num === 0 || usesZeroBased) {
      return num;
    }
    return num - 1;
  }
  const low = target.toLowerCase();
  const idx = rows.findIndex((r) =>
    r.cells.some((c) => c.toLowerCase().includes(low)),
  );
  return idx >= 0 ? idx : null;
}

export const TableScene: React.FC<SceneRenderProps> = ({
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
  const columns =
    Array.isArray(scene?.columns) && scene.columns.length > 0
      ? scene.columns.map(String)
      : ['Key', 'Value'];

  const staticRows: TableRowItem[] = Array.isArray(scene?.rows)
    ? scene.rows.map((cells, idx) => ({
        id: `static-${idx}`,
        cells: Array.isArray(cells) ? cells.map(String) : [String(cells)],
        startS: segment.startS,
      }))
    : [];

  const dynamicRows: TableRowItem[] = [];
  for (const d of activeDirectives) {
    if (d.payload.type === 'row') {
      dynamicRows.push({
        id: d.id,
        cells: d.payload.cells,
        startS: d.startS,
      });
    }
  }

  const rows = [...staticRows, ...dynamicRows];
  const hl = getLatestHighlight(activeDirectives);
  const hlRowIdx = resolveHighlightedRowIdx(hl, segment.directives, rows);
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

  const tableW = isShort
    ? Math.min(980, width)
    : heroMode
      ? width - 24
      : Math.min(1440, width - 80);
  const denseRows = isShort && rows.length >= 7;
  const titleFontSize = isShort ? 34 : heroMode ? 18 : 28;
  const headerFontSize = isShort ? 34 : heroMode ? 18 : 28;
  const cellFontSize = isShort
    ? columns.length >= 4 || denseRows
      ? 34
      : 38
    : heroMode
      ? 20
      : 30;

  const colWeights = columns.map((col, cIdx) => {
    const headerNeed = Math.ceil(col.length * 1.15) + 1;
    const maxCell = rows.reduce(
      (mx, r) => Math.max(mx, (r.cells[cIdx] ?? '').length),
      0,
    );
    return Math.max(3, headerNeed, Math.min(28, maxCell));
  });
  const gridCols = colWeights.map((w) => `${w}fr`).join(' ');

  const titlePad = isShort ? '16px 24px' : heroMode ? '10px 16px' : '16px 24px';
  const headerPad = isShort ? '20px 24px' : heroMode ? '12px 16px' : '18px 24px';
  const rowPad = isShort
    ? denseRows
      ? '14px 16px'
      : '24px 20px'
    : heroMode
      ? '10px 12px'
      : '18px 22px';
  const rowsGap = isShort ? (denseRows ? 8 : 16) : heroMode ? 6 : 12;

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
      }}
    >
      <div
        style={{
          width: tableW,
          borderRadius: RADII.card,
          backgroundColor: brand.surface,
          border: `2.5px solid ${brand.border}`,
          overflow: 'hidden',
          transform: `scale(${0.94 + 0.06 * enterP})`,
          opacity: enterP,
        }}
      >
        {typeof scene?.title === 'string' && scene.title && (
          <div
            style={{
              padding: titlePad,
              backgroundColor: '#0A1024',
              borderBottom: '2px solid #1C274A',
              fontFamily: FONT_MONO,
              fontWeight: 700,
              fontSize: titleFontSize,
              color: brand.mute,
            }}
          >
            {scene.title}
          </div>
        )}

        {/* Header Row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: gridCols,
            alignItems: 'center',
            backgroundColor: brand.surfaceAlt,
            borderBottom: `2.5px solid ${brand.border}`,
            padding: headerPad,
            gap: isShort ? 18 : 16,
          }}
        >
          {columns.map((col, idx) => (
            <div
              key={idx}
              style={{
                fontFamily: FONT_MONO,
                fontWeight: 700,
                fontSize: headerFontSize,
                color: brand.cyan,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                overflowWrap: 'break-word',
              }}
            >
              {col}
            </div>
          ))}
        </div>

        {/* Data Rows */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            padding: isShort ? '16px 16px' : '14px 16px',
            gap: rowsGap,
          }}
        >
          {rows.length === 0 ? (
            <div
              style={{
                padding: '32px 16px',
                textAlign: 'center',
                fontFamily: FONT_MONO,
                fontSize: cellFontSize,
                color: brand.mute,
              }}
            >
              waiting for rows...
            </div>
          ) : (
            rows.map((row, rIdx) => {
              const rowEnter = enterSpringFast(frame, Math.round(row.startS * fps), fps);
              const isHl = hlRowIdx === rIdx;
              const rowKey = `row${rIdx + 1}`;
              const ringP = isHl ? Math.max(focusEval.ringFor(rowKey), focusEval.ringFor(hl ?? '')) : 0;
              const dimOp =
                hlRowIdx !== null
                  ? isHl
                    ? 1
                    : focusEval.opacityFor('__other__')
                  : 1;
              const struckOp = getStruckOpacity(activeDirectives, rowKey, frame, fps);
              return (
                <div
                  key={row.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: gridCols,
                    alignItems: 'center',
                    padding: rowPad,
                    gap: isShort ? 18 : 16,
                    borderRadius: RADII.inner,
                    backgroundColor: isHl ? hexToRgba(brand.cyan, 0.12) : '#0B1228',
                    border: `2px solid ${isHl ? brand.cyan : '#1D294F'}`,
                    boxShadow: isHl ? focusGlow(Math.max(0.5, ringP)) : undefined,
                    opacity: rowEnter * dimOp * struckOp,
                    transform: `translateY(${(1 - rowEnter) * 10}px) scale(${(0.96 + 0.04 * rowEnter) * (isHl ? 1.02 : 1)})`,
                  }}
                >
                  {columns.map((_, cIdx) => {
                    const txtColor = isHl && cIdx === 0 ? brand.cyan : brand.ink;
                    return (
                      <div
                        key={cIdx}
                        style={{
                          fontFamily: cIdx === 0 ? FONT_MONO : FONT_SANS,
                          fontWeight: cIdx === 0 ? 700 : 500,
                          fontSize: cellFontSize,
                          lineHeight: 1.25,
                          color: txtColor,
                          whiteSpace: 'normal',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        <MarkedText
                          text={row.cells[cIdx] ?? ''}
                          marks={marks}
                          brand={brand}
                          defaultColor={txtColor}
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
