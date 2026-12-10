import React from 'react';
import {
  BrandPalette,
  EASE,
  FONT_MONO,
  RADII,
  cyanGlow,
  hexToRgba,
} from '../theme';
import {
  CardColor,
  ParsedDirective,
  SceneDef,
  SceneSegment,
  clamp01,
  enterSpringFast,
  fadeOutAlpha,
  parseRowChainItems,
} from '../timeline';
import { Pill } from './Pill';
import type { StageSafeBounds } from './Camera';
import {
  isNodeTargetedLabel,
  resolveSceneElementRect,
} from '../scenes/sceneLayout';

function resolveCardAccent(color: CardColor, brand: BrandPalette): string {
  switch (color) {
    case 'amber':
      return brand.amber;
    case 'violet':
      return brand.violet;
    case 'cyan':
    default:
      return brand.cyan;
  }
}

export function formatCounterNumber(
  value: number,
  decimals: number,
  separator: ',' | ' ' | '',
): string {
  const fixed = value.toFixed(decimals);
  if (!separator) {
    return fixed;
  }
  const parts = fixed.split('.');
  const intPart = parts[0] ?? '0';
  const sign = intPart.startsWith('-') ? '-' : '';
  const digits = sign ? intPart.slice(1) : intPart;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
  return parts.length > 1 ? `${sign}${grouped}.${parts[1]}` : `${sign}${grouped}`;
}

export interface MarkState {
  id: string;
  target: string;
  lineNum?: number;
  token?: string;
  color: string;
  wipeProgress: number; // 0..1
  opacity: number; // 0..1
}

export function getActiveMarks(
  activeDirectives: ParsedDirective[],
  frame: number,
  fps: number,
  brand: BrandPalette,
): MarkState[] {
  const out: MarkState[] = [];
  for (const d of activeDirectives) {
    if (d.payload.type !== 'mark') continue;
    const startFrame = Math.round(d.startS * fps);
    if (frame < startFrame) continue;
    const wipeProgress = clamp01((frame - startFrame) / 9);
    let opacity = 1;
    if (!d.payload.hold) {
      const endFrame = Math.max(startFrame + 12, Math.round(d.lineEndS * fps));
      if (frame >= endFrame - 8) {
        opacity = fadeOutAlpha(frame, endFrame, 8);
      }
    }
    if (opacity <= 0.01) continue;
    out.push({
      id: d.id,
      target: d.payload.target,
      lineNum: d.payload.lineNum,
      token: d.payload.token,
      color: resolveCardAccent(d.payload.color, brand),
      wipeProgress,
      opacity,
    });
  }
  return out;
}

/**
 * Inline text highlighter supporting `mark: <token>` wipes inside pills, chips, and cells.
 */
export const MarkedText: React.FC<{
  text: string;
  marks: MarkState[];
  brand: BrandPalette;
  defaultColor: string;
}> = ({ text, marks, brand, defaultColor }) => {
  if (marks.length === 0) {
    return <>{text}</>;
  }
  const lowText = text.toLowerCase();
  const matched = marks.find((m) => {
    const tok = (m.token ?? m.target).trim().toLowerCase();
    return tok.length > 0 && lowText.includes(tok);
  });
  if (!matched) {
    return <>{text}</>;
  }
  const tok = (matched.token ?? matched.target).trim();
  const idx = lowText.indexOf(tok.toLowerCase());
  const before = text.slice(0, idx);
  const hit = text.slice(idx, idx + tok.length);
  const after = text.slice(idx + tok.length);
  const bgAlpha = 0.85 * matched.opacity;
  const flipped = matched.wipeProgress > 0.35 && matched.opacity > 0.45;

  return (
    <>
      {before}
      <span
        style={{
          position: 'relative',
          display: 'inline-block',
          padding: '2px 4px',
          margin: '0 -2px',
          borderRadius: 4,
        }}
      >
        <span
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${(matched.wipeProgress * 100).toFixed(1)}%`,
            backgroundColor: hexToRgba(matched.color, bgAlpha),
            borderRadius: 4,
            pointerEvents: 'none',
          }}
        />
        <span
          style={{
            position: 'relative',
            color: flipped ? brand.bg0 : defaultColor,
            fontWeight: flipped ? 800 : undefined,
          }}
        >
          {hit}
        </span>
      </span>
      {after}
    </>
  );
};

export function getStruckOpacity(
  activeDirectives: ParsedDirective[],
  elementId: string,
  frame: number,
  fps: number,
): number {
  const clean = elementId.toLowerCase();
  let alpha = 1;
  for (const d of activeDirectives) {
    if (d.payload.type !== 'strike') continue;
    const t = d.payload.target.toLowerCase();
    if (t === clean || clean.includes(t)) {
      const startFrame = Math.round(d.startS * fps);
      const dropStart = startFrame + 10;
      if (frame >= dropStart) {
        const p = clamp01((frame - dropStart) / 8);
        alpha = Math.min(alpha, 1 - 0.6 * p);
      }
    }
  }
  return alpha;
}

export function computeCardDimFactor(
  activeDirectives: ParsedDirective[],
  frame: number,
  fps: number,
  segmentEndS: number,
): number {
  let factor = 1;
  for (const d of activeDirectives) {
    if (d.payload.type !== 'card') continue;
    const startFrame = Math.round(d.startS * fps);
    if (frame < startFrame) continue;
    const isBeat = d.payload.style === 'beat';
    const rawHoldFrames = isBeat
      ? Math.min(36, Math.max(24, Math.round((d.lineEndS - d.startS) * fps)))
      : Math.max(36, Math.round((d.lineEndS - d.startS) * fps));
    const maxEndFrame = Math.round(segmentEndS * fps);
    const holdEnd = Math.min(maxEndFrame, startFrame + rawHoldFrames);
    const fadeEnd = Math.min(maxEndFrame, holdEnd + 8);
    if (frame > fadeEnd) continue;
    const inP = clamp01((frame - startFrame) / (isBeat ? 4 : 6));
    const outP = frame > holdEnd ? fadeOutAlpha(frame, fadeEnd, Math.max(1, fadeEnd - holdEnd)) : 1;
    const activeAlpha = inP * outP;
    const targetDim = isBeat ? 0.15 : 0.35;
    factor = Math.min(factor, 1 - (1 - targetDim) * activeAlpha);
  }
  return factor;
}

/**
 * Top-of-stage badge bar; max 2 badges visible at once (oldest fades out over 8 frames).
 */
export const StageBadges: React.FC<{
  directives: ParsedDirective[];
  frame: number;
  fps: number;
  brand: BrandPalette;
  isVertical?: boolean;
  heroMode?: boolean;
}> = ({ directives, frame, fps, brand, isVertical = false, heroMode = false }) => {
  const badges = directives.filter(
    (d): d is ParsedDirective & { payload: { type: 'badge'; text: string } } =>
      d.payload.type === 'badge',
  );
  if (badges.length === 0) {
    return null;
  }

  const fontSize = heroMode ? 18 : isVertical ? 36 : 26;
  const dotSize = heroMode ? 8 : isVertical ? 14 : 11;
  const padStyle = heroMode
    ? '6px 14px'
    : isVertical
      ? '10px 26px'
      : '8px 22px';

  const visible: Array<{
    badge: (typeof badges)[number];
    alpha: number;
    enterP: number;
  }> = [];

  badges.forEach((b, idx) => {
    const enterP = enterSpringFast(frame, Math.round(b.startS * fps), fps);
    let exitAlpha = 1;
    if (idx < badges.length - 2) {
      const displacedBy = badges[idx + 2]!;
      const fadeEnd = Math.round(displacedBy.startS * fps) + 8;
      exitAlpha = fadeOutAlpha(frame, fadeEnd, 8);
    }
    const alpha = clamp01(enterP * exitAlpha);
    if (alpha > 0.01) {
      visible.push({ badge: b, alpha, enterP });
    }
  });

  if (visible.length === 0) {
    return null;
  }

  return (
    <div
      style={{
        position: 'absolute',
        top: heroMode ? 8 : 6,
        left: 16,
        right: 16,
        display: 'flex',
        justifyContent: 'center',
        flexWrap: 'wrap',
        gap: 14,
        zIndex: 20,
        pointerEvents: 'none',
      }}
    >
      {visible.map(({ badge, alpha, enterP }) => (
        <Pill
          key={badge.id}
          text={badge.payload.text}
          color={brand.amber}
          brand={brand}
          scale={0.88 + 0.12 * enterP}
          opacity={alpha}
          fontSize={fontSize}
          glow
          style={{ padding: padStyle }}
          prefix={
            <span
              style={{
                width: dotSize,
                height: dotSize,
                borderRadius: 999,
                backgroundColor: brand.amber,
              }}
            />
          }
        />
      ))}
    </div>
  );
};

const RowChainBar: React.FC<{
  directives: ParsedDirective[];
  marks: MarkState[];
  frame: number;
  fps: number;
  brand: BrandPalette;
  isShort: boolean;
  hasCaptionChip: boolean;
}> = ({ directives, marks, frame, fps, brand, isShort, hasCaptionChip }) => {
  let latestRow:
    | (ParsedDirective & { payload: { type: 'row'; cells: string[]; raw: string } })
    | null = null;
  for (let i = directives.length - 1; i >= 0; i--) {
    const d = directives[i]!;
    if (d.payload.type === 'row') {
      latestRow = d as ParsedDirective & {
        payload: { type: 'row'; cells: string[]; raw: string };
      };
      break;
    }
  }
  if (!latestRow) {
    return null;
  }

  const items = parseRowChainItems(latestRow.payload.raw, latestRow.payload.cells);
  if (items.length === 0) {
    return null;
  }

  const startFrame = Math.round(latestRow.startS * fps);
  const fontSize = isShort ? 34 : 26;
  const palette = [brand.blue, brand.violet, brand.cyan, brand.amber];

  return (
    <div
      style={{
        position: 'absolute',
        bottom: hasCaptionChip ? (isShort ? 88 : 66) : isShort ? 16 : 14,
        left: 16,
        right: 16,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: isShort ? '8px 10px' : '6px 10px',
        pointerEvents: 'none',
        zIndex: 18,
      }}
    >
      {items.map((item, idx) => {
        const chipStart = startFrame + idx * 4;
        const p = EASE.out(clamp01((frame - chipStart) / 8));
        const isLast = idx === items.length - 1;
        const color = isLast ? brand.cyan : palette[idx % palette.length]!;
        return (
          <React.Fragment key={`${latestRow!.id}-${idx}`}>
            {idx > 0 && (
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontWeight: 700,
                  fontSize: fontSize,
                  color: brand.mute,
                  opacity: p,
                  transform: `scale(${0.8 + 0.2 * p})`,
                }}
              >
                →
              </span>
            )}
            <div
              style={{
                padding: isShort ? '8px 18px' : '6px 16px',
                borderRadius: RADII.pill,
                backgroundColor: hexToRgba(brand.surface, 0.94),
                border: `2px solid ${color}`,
                boxShadow: isLast ? cyanGlow(0.45 * p) : undefined,
                fontFamily: FONT_MONO,
                fontWeight: 700,
                fontSize,
                lineHeight: 1.15,
                color: isLast ? brand.ink : brand.ink,
                opacity: p,
                transform: `translateY(${(1 - p) * 10}px) scale(${0.88 + 0.12 * p})`,
                whiteSpace: 'nowrap',
              }}
            >
              <MarkedText
                text={item}
                marks={marks}
                brand={brand}
                defaultColor={brand.ink}
              />
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

const CaptionChipBar: React.FC<{
  segment: SceneSegment;
  scene: SceneDef | null;
  directives: ParsedDirective[];
  marks: MarkState[];
  frame: number;
  fps: number;
  brand: BrandPalette;
  isShort: boolean;
}> = ({ segment, scene, directives, marks, frame, fps, brand, isShort }) => {
  const kind = scene?.kind?.toLowerCase() ?? '';
  if (kind === 'terminal') {
    return null;
  }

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

  let latestLabel: ParsedDirective | null = null;
  for (let i = directives.length - 1; i >= 0; i--) {
    const d = directives[i]!;
    if (d.payload.type === 'label' && !isNodeTargetedLabel(d, knownTargets)) {
      latestLabel = d;
      break;
    }
  }
  if (!latestLabel || latestLabel.payload.type !== 'label') {
    return null;
  }

  const p = enterSpringFast(frame, Math.round(latestLabel.startS * fps), fps);
  const fontSize = isShort ? 34 : 26;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: isShort ? 12 : 10,
        left: 24,
        right: 24,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 18,
        opacity: p,
        transform: `translateY(${(1 - p) * 10}px)`,
      }}
    >
      <div
        style={{
          padding: isShort ? '8px 22px' : '6px 18px',
          borderRadius: RADII.pill,
          backgroundColor: hexToRgba(brand.surface, 0.92),
          border: `2px solid ${brand.border}`,
          fontFamily: FONT_MONO,
          fontWeight: 600,
          fontSize,
          lineHeight: 1.18,
          color: brand.mute,
          whiteSpace: 'nowrap',
        }}
      >
        <MarkedText
          text={latestLabel.payload.rawText}
          marks={marks}
          brand={brand}
          defaultColor={brand.mute}
        />
      </div>
    </div>
  );
};

const OdometerDigits: React.FC<{
  targetStr: string;
  startFrame: number;
  frame: number;
  fontSize: number;
  color: string;
}> = ({ targetStr, startFrame, frame, fontSize, color }) => {
  // Count digit positions from right to left for 3-frame stagger
  const digitOrder = new Map<number, number>();
  let dCount = 0;
  for (let i = targetStr.length - 1; i >= 0; i--) {
    if (/\d/.test(targetStr[i]!)) {
      digitOrder.set(i, dCount);
      dCount += 1;
    }
  }

  const slotH = Math.round(fontSize * 1.18);

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', fontVariantNumeric: 'tabular-nums' }}>
      {targetStr.split('').map((ch, idx) => {
        if (!/\d/.test(ch)) {
          return (
            <span key={idx} style={{ color, lineHeight: `${slotH}px` }}>
              {ch}
            </span>
          );
        }
        const digit = Number(ch);
        const rightIdx = digitOrder.get(idx) ?? 0;
        const digitStart = startFrame + rightIdx * 3;
        const p = EASE.out(clamp01((frame - digitStart) / 20));
        // Roll through 1 full turn + target digit
        const steps = 10 + digit;
        const offsetPx = -p * steps * slotH;

        return (
          <span
            key={idx}
            style={{
              display: 'inline-block',
              height: slotH,
              overflow: 'hidden',
              verticalAlign: 'middle',
            }}
          >
            <span
              style={{
                display: 'flex',
                flexDirection: 'column',
                transform: `translateY(${offsetPx.toFixed(1)}px)`,
              }}
            >
              {Array.from({ length: steps + 1 }, (_, k) => (
                <span
                  key={k}
                  style={{
                    height: slotH,
                    lineHeight: `${slotH}px`,
                    color,
                    textAlign: 'center',
                  }}
                >
                  {k % 10}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
};

const CounterLayer: React.FC<{
  segment: SceneSegment;
  scene: SceneDef | null;
  directives: ParsedDirective[];
  frame: number;
  fps: number;
  width: number;
  height: number;
  brand: BrandPalette;
  isVertical: boolean;
}> = ({ segment, scene, directives, frame, fps, width, height, brand, isVertical }) => {
  const isShort = isVertical;
  const counts = directives.filter(
    (d): d is ParsedDirective & {
      payload: Extract<ParsedDirective['payload'], { type: 'count' }>;
    } => d.payload.type === 'count',
  );
  if (counts.length === 0) {
    return null;
  }

  // Latest count per placement (`top` or `at:<element>`)
  const bySlot = new Map<string, (typeof counts)[number]>();
  for (const c of counts) {
    const slot = c.payload.at ? `at:${c.payload.at.toLowerCase()}` : 'top';
    bySlot.set(slot, c);
  }

  const hasBadges = directives.some((d) => d.payload.type === 'badge');
  const tweenFrames = isShort ? 30 : 45;

  return (
    <>
      {[...bySlot.entries()].map(([slot, d]) => {
        const startFrame = Math.round(d.startS * fps);
        if (frame < startFrame) return null;

        const isOdom = d.payload.fmt === 'odometer';
        const targetIntStr = formatCounterNumber(
          Math.round(d.payload.to),
          0,
          d.payload.separator,
        );
        const digitCount = targetIntStr.replace(/\D/g, '').length;
        const activeDur = isOdom
          ? 20 + Math.max(0, digitCount - 1) * 3
          : tweenFrames;
        const finishFrame = startFrame + activeDur;

        // Top-center counters fade out cleanly at line end so they don't overlap later lines
        const isAt = Boolean(d.payload.at);
        let fadeAlpha = 1;
        if (!isAt) {
          const holdUntil = Math.max(
            Math.round(d.lineEndS * fps),
            finishFrame + 10,
          );
          const fadeEnd = Math.min(Math.round(segment.endS * fps), holdUntil + 8);
          if (frame > fadeEnd) return null;
          if (frame > holdUntil) {
            fadeAlpha = fadeOutAlpha(frame, fadeEnd, Math.max(1, fadeEnd - holdUntil));
          }
        }

        const enterP = enterSpringFast(frame, startFrame, fps);
        const lockP = clamp01((frame - finishFrame) / 6);
        const lockPulse =
          frame >= finishFrame && frame <= finishFrame + 6
            ? 1 + 0.06 * Math.sin(lockP * Math.PI)
            : 1;
        const numColor = frame >= finishFrame ? brand.amber : brand.cyan;

        const progress = EASE.out(clamp01((frame - startFrame) / tweenFrames));
        const currentVal =
          d.payload.from + (d.payload.to - d.payload.from) * progress;
        const displayNum = formatCounterNumber(
          currentVal,
          d.payload.decimals,
          d.payload.separator,
        );

        const rect = d.payload.at
          ? resolveSceneElementRect(
              segment,
              scene,
              directives,
              width,
              height,
              isVertical,
              d.payload.at,
            )
          : null;

        const fontSize = isAt
          ? isShort
            ? 46
            : 36
          : isShort
            ? 64
            : 54;
        const unitSize = Math.round(fontSize * 0.6);

        return (
          <div
            key={`${slot}-${d.id}`}
            style={{
              position: 'absolute',
              left: rect ? rect.x : width / 2,
              top: rect ? rect.y : hasBadges ? (isShort ? 94 : 68) : isShort ? 18 : 16,
              transform: rect
                ? `translate(-50%, -50%) scale(${(0.9 + 0.1 * enterP) * lockPulse})`
                : `translate(-50%, 0) scale(${(0.9 + 0.1 * enterP) * lockPulse})`,
              opacity: clamp01(enterP * fadeAlpha),
              padding: isAt ? '10px 20px' : '12px 28px',
              borderRadius: RADII.card,
              backgroundColor: hexToRgba(brand.surface, 0.94),
              border: `2.5px solid ${numColor}`,
              boxShadow:
                frame >= finishFrame
                  ? `0 0 22px ${hexToRgba(brand.amber, 0.35)}`
                  : cyanGlow(0.6),
              display: 'inline-flex',
              alignItems: 'baseline',
              gap: 12,
              pointerEvents: 'none',
              zIndex: 22,
              whiteSpace: 'nowrap',
            }}
          >
            <span
              style={{
                fontFamily: FONT_MONO,
                fontWeight: 800,
                fontSize,
                lineHeight: 1.05,
                fontVariantNumeric: 'tabular-nums',
                color: numColor,
              }}
            >
              {isOdom ? (
                <OdometerDigits
                  targetStr={targetIntStr}
                  startFrame={startFrame}
                  frame={frame}
                  fontSize={fontSize}
                  color={numColor}
                />
              ) : (
                displayNum
              )}
            </span>
            {d.payload.unit && (
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontWeight: 700,
                  fontSize: unitSize,
                  color: brand.mute,
                }}
              >
                {d.payload.unit}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
};

const KeywordCardLayer: React.FC<{
  segment: SceneSegment;
  directives: ParsedDirective[];
  frame: number;
  fps: number;
  width: number;
  height: number;
  frameHeight: number;
  brand: BrandPalette;
  isShort: boolean;
}> = ({ segment, directives, frame, fps, width, height, frameHeight, brand, isShort }) => {
  let activeCard:
    | (ParsedDirective & {
        payload: Extract<ParsedDirective['payload'], { type: 'card' }>;
      })
    | null = null;
  for (let i = directives.length - 1; i >= 0; i--) {
    const d = directives[i]!;
    if (d.payload.type === 'card') {
      activeCard = d as ParsedDirective & {
        payload: Extract<ParsedDirective['payload'], { type: 'card' }>;
      };
      break;
    }
  }
  if (!activeCard) {
    return null;
  }

  const startFrame = Math.round(activeCard.startS * fps);
  if (frame < startFrame) {
    return null;
  }

  const isBeat = activeCard.payload.style === 'beat';
  const rawHoldFrames = isBeat
    ? Math.min(36, Math.max(24, Math.round((activeCard.lineEndS - activeCard.startS) * fps)))
    : Math.max(36, Math.round((activeCard.lineEndS - activeCard.startS) * fps));
  const maxEndFrame = Math.round(segment.endS * fps);
  const holdEnd = Math.min(maxEndFrame, startFrame + rawHoldFrames);
  const fadeEnd = Math.min(maxEndFrame, holdEnd + 8);
  if (frame > fadeEnd) {
    return null;
  }

  const enterDur = isBeat ? 4 : 10;
  const fadeInDur = isBeat ? 4 : 6;
  const scaleP = EASE.back(clamp01((frame - startFrame) / enterDur));
  const inAlpha = clamp01((frame - startFrame) / fadeInDur);
  const outAlpha =
    frame > holdEnd
      ? fadeOutAlpha(frame, fadeEnd, Math.max(1, fadeEnd - holdEnd))
      : 1;
  const opacity = clamp01(inAlpha * outAlpha);
  const scale = 0.85 + 0.15 * scaleP;

  const accent = resolveCardAccent(activeCard.payload.color, brand);
  const longestWord = Math.max(
    3,
    ...activeCard.payload.text.split(/\s+/).map((w) => w.length),
  );

  // Target 9-11% frame height (or 14% for style=beat), fitting cleanly inside diagram width
  const targetH = frameHeight * (isBeat ? 0.14 : 0.095);
  const maxSingleWordSize = Math.floor((width - 120) / (longestWord * 0.62));
  const maxMultiWordSize = Math.floor(
    (width - 120) / Math.max(4, activeCard.payload.text.length * 0.36),
  );
  const fontSize = Math.max(
    isShort ? 56 : 52,
    Math.min(Math.round(targetH), maxSingleWordSize, isBeat ? maxSingleWordSize : maxMultiWordSize),
  );
  const subSize = isShort ? 36 : 30;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        zIndex: 30,
      }}
    >
      <div
        style={{
          maxWidth: width - 48,
          padding: isBeat
            ? isShort
              ? '34px 48px'
              : '28px 56px'
            : isShort
              ? '32px 42px'
              : '28px 48px',
          borderRadius: RADII.card + 4,
          backgroundColor: hexToRgba(brand.bg0, 0.92),
          border: `3px solid ${accent}`,
          boxShadow: `0 0 36px ${hexToRgba(accent, 0.35)}, 0 0 12px ${hexToRgba(brand.bg0, 0.9)}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 14,
          transform: `scale(${scale.toFixed(4)})`,
          opacity,
        }}
      >
        <div
          style={{
            fontFamily: FONT_MONO,
            fontWeight: 800,
            fontSize,
            lineHeight: 1.08,
            letterSpacing: '-0.02em',
            color: accent,
            textWrap: 'balance',
          }}
        >
          {activeCard.payload.text}
        </div>
        {!isBeat && activeCard.payload.sub && (
          <div
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize: subSize,
              lineHeight: 1.25,
              color: brand.ink,
              textWrap: 'balance',
            }}
          >
            {activeCard.payload.sub}
          </div>
        )}
      </div>
    </div>
  );
};

export const StrikeLayer: React.FC<{
  segment: SceneSegment;
  scene: SceneDef | null;
  directives: ParsedDirective[];
  frame: number;
  fps: number;
  width: number;
  height: number;
  brand: BrandPalette;
  isVertical: boolean;
}> = ({ segment, scene, directives, frame, fps, width, height, brand, isVertical }) => {
  const strikes = directives.filter(
    (d): d is ParsedDirective & {
      payload: Extract<ParsedDirective['payload'], { type: 'strike' }>;
    } => d.payload.type === 'strike',
  );
  if (strikes.length === 0) {
    return null;
  }

  return (
    <svg
      width={width}
      height={height}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'visible',
        pointerEvents: 'none',
        zIndex: 25,
      }}
    >
      {strikes.map((st) => {
        const rect = resolveSceneElementRect(
          segment,
          scene,
          directives,
          width,
          height,
          isVertical,
          st.payload.target,
        );
        if (!rect) return null;
        const startFrame = Math.round(st.startS * fps);
        const wipeP = clamp01((frame - startFrame) / 10);
        if (wipeP <= 0) return null;

        const padX = Math.max(12, rect.width * 0.08);
        const x1 = rect.x - rect.width / 2 + padX;
        const x2 = rect.x + rect.width / 2 - padX;
        const y1 = rect.y + rect.height * 0.12;
        const y2 = rect.y - rect.height * 0.12;
        const curX = x1 + (x2 - x1) * wipeP;
        const curY = y1 + (y2 - y1) * wipeP;

        const swapStart = startFrame + 18;
        const swapP = st.payload.replacement
          ? clamp01((frame - swapStart) / 5)
          : 0;

        return (
          <g key={st.id}>
            <line
              x1={x1}
              y1={y1}
              x2={curX}
              y2={curY}
              stroke={brand.red}
              strokeWidth={4}
              strokeLinecap="round"
            />
            {st.payload.replacement && swapP > 0.01 && (
              <g
                opacity={swapP}
                transform={`translate(${rect.x}, ${rect.y + rect.height / 2 + 24})`}
              >
                <rect
                  x={-Math.max(140, st.payload.replacement.length * 14)}
                  y={-24}
                  width={Math.max(280, st.payload.replacement.length * 28)}
                  height={48}
                  rx={24}
                  fill={brand.surface}
                  stroke={brand.cyan}
                  strokeWidth={2.5}
                />
                <text
                  x={0}
                  y={0}
                  dominantBaseline="central"
                  textAnchor="middle"
                  fontFamily={FONT_MONO}
                  fontWeight={700}
                  fontSize={isVertical ? 34 : 26}
                  fill={brand.cyan}
                >
                  {st.payload.replacement}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export function computeActiveOverlayBounds(
  segment: SceneSegment,
  scene: SceneDef | null,
  activeDirectives: ParsedDirective[],
  frame: number,
  fps: number,
  width: number,
  height: number,
  isVertical: boolean,
): StageSafeBounds {
  const kind = scene?.kind?.toLowerCase() ?? '';
  const isShort = isVertical;

  // Active StageBadges
  const badges = activeDirectives.filter(
    (d): d is ParsedDirective & { payload: { type: 'badge'; text: string } } =>
      d.payload.type === 'badge',
  );
  const visibleBadgeTexts: string[] = [];
  badges.forEach((b, idx) => {
    const enterP = enterSpringFast(frame, Math.round(b.startS * fps), fps);
    let exitAlpha = 1;
    if (idx < badges.length - 2) {
      const displacedBy = badges[idx + 2]!;
      const fadeEnd = Math.round(displacedBy.startS * fps) + 8;
      exitAlpha = fadeOutAlpha(frame, fadeEnd, 8);
    }
    if (clamp01(enterP * exitAlpha) > 0.01) {
      visibleBadgeTexts.push(b.payload.text);
    }
  });

  const hasVisibleBadges = visibleBadgeTexts.length > 0;
  let topClear = 8;
  if (hasVisibleBadges) {
    const bFont = isShort ? 36 : 26;
    const estBadgeW = visibleBadgeTexts.reduce(
      (sum, t) => sum + Math.round(t.length * bFont * 0.62 + (isShort ? 92 : 76)),
      Math.max(0, visibleBadgeTexts.length - 1) * 14,
    );
    const badgeRows = estBadgeW > width - 32 ? 2 : 1;
    const rowH = isShort ? 68 : 52;
    topClear = 6 + badgeRows * rowH + Math.max(0, badgeRows - 1) * 14 + 14;
  }

  // Active top CounterLayer slot
  const topCounts = activeDirectives.filter(
    (d): d is ParsedDirective & {
      payload: Extract<ParsedDirective['payload'], { type: 'count' }>;
    } => d.payload.type === 'count' && !d.payload.at,
  );
  if (topCounts.length > 0) {
    const latestTopCount = topCounts[topCounts.length - 1]!;
    const startFrame = Math.round(latestTopCount.startS * fps);
    const tweenFrames = isShort ? 30 : 45;
    const targetIntStr = formatCounterNumber(
      Math.round(latestTopCount.payload.to),
      0,
      latestTopCount.payload.separator,
    );
    const digitCount = targetIntStr.replace(/\D/g, '').length;
    const activeDur =
      latestTopCount.payload.fmt === 'odometer'
        ? 20 + Math.max(0, digitCount - 1) * 3
        : tweenFrames;
    const finishFrame = startFrame + activeDur;
    const holdUntil = Math.max(
      Math.round(latestTopCount.lineEndS * fps),
      finishFrame + 10,
    );
    const fadeEnd = Math.min(Math.round(segment.endS * fps), holdUntil + 8);
    if (frame >= startFrame && frame <= fadeEnd) {
      const counterTop = badges.length > 0 ? (isShort ? 94 : 68) : isShort ? 18 : 16;
      const counterH = isShort ? 98 : 86;
      topClear = Math.max(topClear, counterTop + counterH + 12);
    }
  }

  // Active bottom CaptionChipBar and RowChainBar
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

  const hasCaptionChip =
    kind !== 'terminal' &&
    activeDirectives.some(
      (d) => d.payload.type === 'label' && !isNodeTargetedLabel(d, knownTargets),
    );
  const hasRowChain =
    kind !== 'table' && activeDirectives.some((d) => d.payload.type === 'row');

  let bottomClear = 8;
  if (hasCaptionChip) {
    bottomClear = Math.max(bottomClear, (isShort ? 12 : 10) + (isShort ? 62 : 48) + 12);
  }
  if (hasRowChain) {
    const rowBottom = hasCaptionChip ? (isShort ? 88 : 66) : isShort ? 16 : 14;
    bottomClear = Math.max(bottomClear, rowBottom + (isShort ? 60 : 48) + 12);
  }

  return {
    left: 6,
    top: topClear,
    right: width - 6,
    bottom: height - bottomClear,
  };
}

export const StageOverlays: React.FC<{
  segment: SceneSegment;
  scene: SceneDef | null;
  activeDirectives: ParsedDirective[];
  frame: number;
  fps: number;
  width: number;
  height: number;
  frameHeight: number;
  brand: BrandPalette;
  isVertical: boolean;
  cardDimFactor?: number;
}> = ({
  segment,
  scene,
  activeDirectives,
  frame,
  fps,
  width,
  height,
  frameHeight,
  brand,
  isVertical,
  cardDimFactor = 1,
}) => {
  const isShort = isVertical;
  const kind = scene?.kind?.toLowerCase() ?? '';
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);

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

  const hasCaptionChip =
    kind !== 'terminal' &&
    activeDirectives.some(
      (d) => d.payload.type === 'label' && !isNodeTargetedLabel(d, knownTargets),
    );

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
      }}
    >
      <div style={{ position: 'absolute', inset: 0, opacity: cardDimFactor }}>
        <StageBadges
          directives={activeDirectives}
          frame={frame}
          fps={fps}
          brand={brand}
          isVertical={isVertical}
        />

        <CounterLayer
          segment={segment}
          scene={scene}
          directives={activeDirectives}
          frame={frame}
          fps={fps}
          width={width}
          height={height}
          brand={brand}
          isVertical={isVertical}
        />

        {kind !== 'table' && (
          <RowChainBar
            directives={activeDirectives}
            marks={marks}
            frame={frame}
            fps={fps}
            brand={brand}
            isShort={isShort}
            hasCaptionChip={hasCaptionChip}
          />
        )}

        <CaptionChipBar
          segment={segment}
          scene={scene}
          directives={activeDirectives}
          marks={marks}
          frame={frame}
          fps={fps}
          brand={brand}
          isShort={isShort}
        />
      </div>

      <KeywordCardLayer
        segment={segment}
        directives={activeDirectives}
        frame={frame}
        fps={fps}
        width={width}
        height={height}
        frameHeight={frameHeight}
        brand={brand}
        isShort={isShort}
      />
    </div>
  );
};
