import React from 'react';
import { BrandPalette, FONT_MONO, cyanGlow, hexToRgba } from '../theme';
import { clamp01 } from '../timeline';
import { LockIcon } from './Icons';
import { MarkState } from './StageOverlays';

export type SequenceEvent =
  | {
      kind: 'arrow';
      id: string;
      fromIdx: number;
      toIdx: number;
      label?: string;
      progress: number;
      isLatest: boolean;
    }
  | {
      kind: 'lock';
      id: string;
      target: string;
      progress: number;
    };

interface LifelineEventsProps {
  actorXs: number[];
  events: SequenceEvent[];
  topY: number;
  bottomY: number;
  brand: BrandPalette;
  highlightedActorIdx?: number | null;
  dimLineOpacity?: number;
  marks?: MarkState[];
  labelFontSize?: number;
  lockFontSize?: number;
}

export const LifelineOverlay: React.FC<LifelineEventsProps> = ({
  actorXs,
  events,
  topY,
  bottomY,
  brand,
  highlightedActorIdx,
  dimLineOpacity = 0.35,
  marks = [],
  labelFontSize = 26,
  lockFontSize = 26,
}) => {
  const count = Math.max(1, events.length);
  const availH = Math.max(200, bottomY - topY);
  const isLarge = labelFontSize >= 32;
  const maxStep = isLarge ? 148 : 118;
  const rowStep = Math.min(maxStep, Math.floor(availH / Math.max(4.8, count + 0.3)));

  const lockIdx = events.findIndex((e) => e.kind === 'lock');
  const lockY = lockIdx >= 0 ? topY + (lockIdx + 0.65) * rowStep : null;
  const lockEvent = lockIdx >= 0 ? events[lockIdx] : null;
  const lockProgress = lockEvent && lockEvent.kind === 'lock' ? lockEvent.progress : 0;

  const lockIconSize = Math.round(lockFontSize * 0.82);
  const lockPillH = Math.round(lockFontSize * 1.72);
  const lockPillW = Math.round(13 * lockFontSize * 0.63 + lockIconSize + 52);

  const arrowPillH = Math.round(labelFontSize * 1.62);
  const arrowPillOffsetY = Math.round(arrowPillH * 0.72);
  const headW = isLarge ? 18 : 15;
  const headHalfH = isLarge ? 9 : 7.5;

  return (
    <svg
      width="100%"
      height="100%"
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'visible',
        pointerEvents: 'none',
      }}
    >
      {/* Encrypted TLS zone backdrop after lock */}
      {lockY !== null && lockProgress > 0.05 && actorXs.length >= 2 && (
        <rect
          x={actorXs[0]! - 28}
          y={lockY - Math.round(lockPillH * 0.55)}
          width={(actorXs[actorXs.length - 1]! - actorXs[0]!) + 56}
          height={Math.max(80, bottomY - lockY + Math.round(lockPillH * 0.45))}
          rx={20}
          fill={hexToRgba(brand.cyan, 0.045 * lockProgress)}
          stroke={hexToRgba(brand.cyan, 0.45 * lockProgress)}
          strokeWidth={isLarge ? 2.5 : 2}
          strokeDasharray="10 8"
        />
      )}

      {/* Vertical dashed lifelines */}
      {actorXs.map((x, idx) => {
        const hasHl = highlightedActorIdx !== null && highlightedActorIdx !== undefined;
        const dimmed = hasHl && highlightedActorIdx !== idx;
        return (
          <line
            key={idx}
            x1={x}
            y1={topY - 24}
            x2={x}
            y2={bottomY}
            stroke={dimmed ? hexToRgba(brand.mute, dimLineOpacity) : hexToRgba(brand.blue, 0.6)}
            strokeWidth={isLarge ? 3.5 : 2.5}
            strokeDasharray="10 8"
          />
        );
      })}

      {/* Sequence Events */}
      {events.map((ev, i) => {
        const y = topY + (i + 0.65) * rowStep;
        if (ev.kind === 'lock') {
          const leftX = actorXs[0] ?? 200;
          const rightX = actorXs[actorXs.length - 1] ?? 600;
          const midX = (leftX + rightX) / 2;
          const p = clamp01(ev.progress);
          return (
            <g key={ev.id} opacity={p}>
              <line
                x1={leftX}
                y1={y}
                x2={rightX}
                y2={y}
                stroke={brand.cyan}
                strokeWidth={isLarge ? 3 : 2.5}
                strokeDasharray="8 6"
                opacity={0.7}
              />
              <g
                transform={`translate(${midX}, ${y}) scale(${0.9 + 0.1 * p})`}
                style={{ transformOrigin: '0 0' }}
              >
                <rect
                  x={-lockPillW / 2 - 5}
                  y={-lockPillH / 2 - 5}
                  width={lockPillW + 10}
                  height={lockPillH + 10}
                  rx={(lockPillH + 10) / 2}
                  fill={hexToRgba(brand.cyan, 0.2)}
                />
                <rect
                  x={-lockPillW / 2}
                  y={-lockPillH / 2}
                  width={lockPillW}
                  height={lockPillH}
                  rx={lockPillH / 2}
                  fill={brand.surface}
                  stroke={brand.cyan}
                  strokeWidth={isLarge ? 3 : 2.5}
                />
                <foreignObject
                  x={-lockPillW / 2 + 18}
                  y={-lockIconSize / 2}
                  width={lockIconSize + 4}
                  height={lockIconSize + 4}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <LockIcon color={brand.cyan} size={lockIconSize} />
                  </div>
                </foreignObject>
                <text
                  x={Math.round(lockIconSize * 0.55)}
                  y={0}
                  dominantBaseline="central"
                  textAnchor="middle"
                  fontFamily={FONT_MONO}
                  fontWeight={700}
                  fontSize={lockFontSize}
                  fill={brand.cyan}
                >
                  TLS ENCRYPTED
                </text>
              </g>
            </g>
          );
        }

        const x1 = actorXs[ev.fromIdx] ?? actorXs[0] ?? 200;
        const x2 = actorXs[ev.toIdx] ?? actorXs[actorXs.length - 1] ?? 600;
        const dir = x2 >= x1 ? 1 : -1;
        const p = clamp01(ev.progress);
        const curX = x1 + (x2 - x1) * p;
        const midX = (x1 + x2) / 2;
        const color = ev.isLatest ? brand.cyan : dir > 0 ? brand.blue : brand.violet;
        const label = ev.label?.trim();
        const labelW = label
          ? Math.max(
              Math.round(labelFontSize * 2.9),
              Math.round(label.length * labelFontSize * 0.6 + labelFontSize * 1.15),
            )
          : 0;
        const isLockedRow = lockY !== null && i > lockIdx;
        const smallLockSize = Math.round(labelFontSize * 0.72);
        const lockExtraW = isLockedRow ? smallLockSize + 14 : 0;
        const totalPillW = labelW + lockExtraW;

        return (
          <g key={ev.id} opacity={0.25 + 0.75 * clamp01(p * 3)}>
            {/* Arrow shaft */}
            <line
              x1={x1}
              y1={y}
              x2={curX}
              y2={y}
              stroke={color}
              strokeWidth={isLarge ? (ev.isLatest ? 4.5 : 3.5) : (ev.isLatest ? 3.5 : 2.8)}
              strokeLinecap="round"
            />
            {/* Arrowhead */}
            {p > 0.12 && (
              <polygon
                points={
                  dir > 0
                    ? `${curX - headW},${y - headHalfH} ${curX},${y} ${curX - headW},${y + headHalfH}`
                    : `${curX + headW},${y - headHalfH} ${curX},${y} ${curX + headW},${y + headHalfH}`
                }
                fill={color}
              />
            )}
            {/* Pill label */}
            {label && (
              <g
                opacity={clamp01(p * 2.2)}
                transform={`translate(${midX}, ${y - arrowPillOffsetY})`}
              >
                <rect
                  x={-totalPillW / 2}
                  y={-arrowPillH / 2}
                  width={totalPillW}
                  height={arrowPillH}
                  rx={arrowPillH / 2}
                  fill={brand.surface}
                  stroke={color}
                  strokeWidth={isLarge ? 3 : 2.4}
                  style={ev.isLatest ? { filter: `drop-shadow(${cyanGlow(0.35).split(',')[0]})` } : undefined}
                />
                {isLockedRow && (
                  <foreignObject
                    x={-totalPillW / 2 + 16}
                    y={-smallLockSize / 2}
                    width={smallLockSize + 2}
                    height={smallLockSize + 2}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <LockIcon color={brand.cyan} size={smallLockSize} />
                    </div>
                  </foreignObject>
                )}
                {label && (() => {
                  const lowLbl = label.toLowerCase();
                  const hit = marks.find((m) => {
                    const tok = (m.token ?? m.target).trim().toLowerCase();
                    return tok.length > 0 && lowLbl.includes(tok);
                  });
                  return (
                    <>
                      {hit && hit.wipeProgress > 0.01 && (
                        <rect
                          x={-totalPillW / 2 + 8}
                          y={-arrowPillH / 2 + 5}
                          width={(totalPillW - 16) * clamp01(hit.wipeProgress)}
                          height={arrowPillH - 10}
                          rx={Math.max(4, (arrowPillH - 10) / 2)}
                          fill={hexToRgba(hit.color, 0.85 * hit.opacity)}
                        />
                      )}
                      <text
                        x={isLockedRow ? Math.round(lockExtraW * 0.42) : 0}
                        y={0}
                        dominantBaseline="central"
                        textAnchor="middle"
                        fontFamily={FONT_MONO}
                        fontWeight={700}
                        fontSize={labelFontSize}
                        fill={
                          hit && hit.wipeProgress > 0.35 && hit.opacity > 0.45
                            ? brand.bg0
                            : ev.isLatest
                              ? brand.cyan
                              : brand.ink
                        }
                      >
                        {label}
                      </text>
                    </>
                  );
                })()}
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
};
