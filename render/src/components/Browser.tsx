import React from 'react';
import {
  BrandPalette,
  DEFAULT_SNIPPETS,
  FONT_MONO,
  FONT_SANS,
  RADII,
  cyanGlow,
  focusGlow,
  hexToRgba,
} from '../theme';
import { clamp01 } from '../timeline';
import { CodeCard, prepareDisplayCode } from './CodeCard';
import { LockIcon, NodeIcon } from './Icons';
import { MarkState, MarkedText } from './StageOverlays';

export interface FanoutItemState {
  label: string;
  progress: number;
}

export interface BrowserProps {
  brand: BrandPalette;
  width: number;
  height: number;
  urlText: string;
  showCaret?: boolean;
  caretBlinkOn?: boolean;
  enterFlash?: number; // 0..1
  urlFocused?: boolean;
  viewportFocused?: boolean;
  browserFocused?: boolean;
  urlFocusProgress?: number;
  viewportFocusProgress?: number;
  browserFocusProgress?: number;
  urlOpacity?: number;
  viewportOpacity?: number;
  dimUrl?: boolean;
  dimViewport?: boolean;
  locked?: boolean;
  marks?: MarkState[];
  incomingTransfer?: {
    from: string;
    label?: string;
    progress: number; // 0..1
  };
  codeCard?: {
    code: string;
    lang: string;
    progress: number;
  };
  fanoutItems?: FanoutItemState[];
  paintProgress?: number; // 0..1
  isVertical?: boolean;
  heroMode?: boolean;
}

const FANOUT_COLORS = (brand: BrandPalette) => [
  brand.cyan,
  brand.amber,
  brand.violet,
  brand.blue,
];

export const BrowserWindow: React.FC<BrowserProps> = ({
  brand,
  width,
  height,
  urlText,
  showCaret = false,
  caretBlinkOn = true,
  enterFlash = 0,
  urlFocused = false,
  viewportFocused = false,
  browserFocused = false,
  urlFocusProgress,
  viewportFocusProgress,
  browserFocusProgress,
  urlOpacity,
  viewportOpacity,
  dimUrl = false,
  dimViewport = false,
  locked = false,
  marks = [],
  incomingTransfer,
  codeCard,
  fanoutItems = [],
  paintProgress = 0,
  isVertical = false,
  heroMode = false,
}) => {
  const palette = FANOUT_COLORS(brand);
  const isShort = isVertical && !heroMode;
  const isLong = !isVertical && !heroMode;

  const transferVisible = incomingTransfer && incomingTransfer.progress > 0;
  const stripH = isShort ? 82 : isLong ? 68 : 54;
  const stripMarginBottom = isShort ? 14 : 12;
  const topOffset = transferVisible ? stripH + stripMarginBottom : 0;
  const windowHeight = height - topOffset;
  const tabHeight = isShort ? 74 : isLong ? 62 : 44;
  const barHeight = isShort ? 98 : isLong ? 84 : 64;
  const viewportHeight = Math.max(180, windowHeight - tabHeight - barHeight);

  const hasPaint = paintProgress > 0.01;
  const hasCodeContent = Boolean(codeCard && codeCard.progress > 0.01);
  const hadPrePaintContent = hasCodeContent || fanoutItems.length > 0;
  const fadeOutEnd = 0.2;
  const codeExitAlpha =
    hasPaint && hadPrePaintContent
      ? clamp01(1 - paintProgress / fadeOutEnd)
      : 1;
  const showCode = hasCodeContent && codeExitAlpha > 0.01;
  const hasFanout = fanoutItems.length > 0 && codeExitAlpha > 0.01;
  const wipeStart = hadPrePaintContent ? 0.18 : 0;
  const wipeProgress = hasPaint
    ? clamp01((paintProgress - wipeStart) / Math.max(0.01, 1 - wipeStart))
    : 0;
  const paintedPageVisible = hasPaint && wipeProgress > 0.005;
  const paintedPageAlpha = clamp01((wipeProgress - 0.01) / 0.15);

  const codeMaxLines = hasFanout ? 8 : isShort ? 9 : 11;
  const preparedCode = codeCard
    ? prepareDisplayCode(codeCard.code, codeMaxLines, true)
    : null;
  const maxCodeLineLen = preparedCode
    ? Math.max(1, ...preparedCode.code.split('\n').map((l) => l.length))
    : 0;
  const shortCodeSize =
    maxCodeLineLen > 44 ? 32 : maxCodeLineLen > 39 ? 34 : 36;

  const codeFontSize = isShort
    ? (hasFanout ? Math.min(34, shortCodeSize) : shortCodeSize)
    : isLong
      ? (hasFanout ? 28 : 30)
      : (hasFanout ? 14 : 16);
  const codeHeaderSize = isShort ? 34 : isLong ? 26 : 14;
  const chromeTextSize = isShort ? 34 : isLong ? 26 : 14;
  const urlFontSize = isShort ? 38 : isLong ? 30 : 18;
  const fanoutFontSize = isShort ? 36 : isLong ? 26 : 18;

  const urlAlpha = urlOpacity ?? (dimUrl && !urlFocused ? 0.35 : 1);
  const vpAlpha = viewportOpacity ?? (dimViewport && !viewportFocused ? 0.35 : 1);
  const urlRingP = urlFocusProgress ?? (urlFocused ? 1 : 0);
  const vpRingP = viewportFocusProgress ?? (viewportFocused ? 1 : 0);
  const frameRingP = browserFocusProgress ?? (browserFocused ? 1 : 0);

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      {/* Incoming response strip (e.g., arrow: server -> browser label=HTML) */}
      {transferVisible && incomingTransfer && (
        <div
          style={{
            height: stripH,
            marginBottom: stripMarginBottom,
            display: 'flex',
            alignItems: 'center',
            gap: isShort ? 16 : 18,
            opacity: clamp01(incomingTransfer.progress * 3),
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: isShort ? 12 : 10,
              padding: isShort ? '10px 20px' : '8px 18px',
              borderRadius: 16,
              backgroundColor: brand.surface,
              border: `2.5px solid ${brand.violet}`,
              fontFamily: FONT_MONO,
              fontWeight: 700,
              fontSize: chromeTextSize,
              color: brand.ink,
            }}
          >
            <NodeIcon kind="server" color={brand.violet} size={isShort ? 32 : 26} />
            <span>{incomingTransfer.from}</span>
          </div>

          <div
            style={{
              position: 'relative',
              minWidth: isShort ? 310 : isLong ? 360 : 200,
              padding: isShort ? '0 18px' : '0 14px',
              height: isShort ? 56 : 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <svg
              width="100%"
              height="24"
              viewBox="0 0 260 24"
              preserveAspectRatio="none"
              style={{ position: 'absolute', inset: 0, margin: 'auto 0' }}
            >
              <line
                x1="4"
                y1="12"
                x2={4 + 244 * clamp01(incomingTransfer.progress * 1.4)}
                y2="12"
                stroke={brand.cyan}
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {incomingTransfer.progress > 0.45 && (
                <polygon
                  points="244,5 258,12 244,19"
                  fill={brand.cyan}
                />
              )}
            </svg>
            {incomingTransfer.label && (
              <div
                style={{
                  position: 'relative',
                  padding: isShort ? '6px 20px' : '4px 16px',
                  borderRadius: 999,
                  backgroundColor: brand.surface,
                  border: `2.5px solid ${brand.cyan}`,
                  boxShadow: cyanGlow(0.65),
                  fontFamily: FONT_MONO,
                  fontWeight: 700,
                  fontSize: chromeTextSize,
                  color: brand.cyan,
                  whiteSpace: 'nowrap',
                }}
              >
                {incomingTransfer.label}
              </div>
            )}
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: isShort ? 12 : 10,
              padding: isShort ? '10px 20px' : '8px 18px',
              borderRadius: 16,
              backgroundColor: brand.surface,
              border: `2.5px solid ${brand.cyan}`,
              fontFamily: FONT_MONO,
              fontWeight: 700,
              fontSize: chromeTextSize,
              color: brand.ink,
            }}
          >
            <NodeIcon kind="browser" color={brand.cyan} size={isShort ? 32 : 26} />
            <span>browser</span>
          </div>
        </div>
      )}

      {/* Main Browser Frame */}
      <div
        style={{
          width: '100%',
          height: windowHeight,
          borderRadius: RADII.card,
          backgroundColor: brand.surface,
          border: `2.5px solid ${frameRingP > 0.05 ? brand.cyan : brand.border}`,
          boxShadow: frameRingP > 0.05 ? focusGlow(frameRingP) : undefined,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Tab Strip */}
        <div
          style={{
            height: tabHeight,
            backgroundColor: '#0A1024',
            borderBottom: `2px solid #1C274A`,
            display: 'flex',
            alignItems: 'center',
            padding: '0 18px',
            gap: 16,
            opacity: urlAlpha < 0.99 ? Math.max(0.5, urlAlpha) : 1,
          }}
        >
          <div style={{ display: 'flex', gap: isShort ? 10 : 8 }}>
            <span style={{ width: isShort ? 15 : 13, height: isShort ? 15 : 13, borderRadius: 999, backgroundColor: '#2B3A66' }} />
            <span style={{ width: isShort ? 15 : 13, height: isShort ? 15 : 13, borderRadius: 999, backgroundColor: '#2B3A66' }} />
            <span style={{ width: isShort ? 15 : 13, height: isShort ? 15 : 13, borderRadius: 999, backgroundColor: '#2B3A66' }} />
          </div>
          <div
            style={{
              height: isShort ? 56 : isLong ? 46 : 32,
              padding: isShort ? '0 22px' : '0 18px',
              marginTop: isShort ? 12 : 8,
              borderTopLeftRadius: 12,
              borderTopRightRadius: 12,
              backgroundColor: brand.surface,
              borderTop: `2px solid ${brand.border}`,
              borderLeft: `2px solid ${brand.border}`,
              borderRight: `2px solid ${brand.border}`,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              maxWidth: '68%',
              fontFamily: FONT_MONO,
              fontSize: chromeTextSize,
              fontWeight: 600,
              color: brand.ink,
            }}
          >
            <span
              style={{
                width: isShort ? 11 : 9,
                height: isShort ? 11 : 9,
                borderRadius: 999,
                backgroundColor: brand.cyan,
                flexShrink: 0,
              }}
            />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {urlText || 'New Tab'}
            </span>
          </div>
        </div>

        {/* URL Bar Row */}
        <div
          style={{
            height: barHeight,
            padding: isShort ? '12px 18px' : '10px 18px',
            backgroundColor: brand.surface,
            borderBottom: `2px solid #1C274A`,
            display: 'flex',
            alignItems: 'center',
            gap: isShort ? 14 : 14,
            boxSizing: 'border-box',
            opacity: urlAlpha,
          }}
        >
          {/* Nav dots */}
          <div style={{ display: 'flex', gap: isShort ? 10 : 10, color: brand.mute, fontFamily: FONT_MONO, fontSize: chromeTextSize, flexShrink: 0 }}>
            <span>←</span>
            <span>→</span>
            <span>↻</span>
          </div>

          {/* URL Input */}
          <div
            style={{
              flex: 1,
              height: isShort ? 70 : isLong ? 58 : 44,
              borderRadius: RADII.inner,
              backgroundColor: '#080D1E',
              border: `2.5px solid ${
                urlRingP > 0.05 || enterFlash > 0.05 ? brand.cyan : '#2B3A66'
              }`,
              boxShadow: urlRingP > 0.05
                ? focusGlow(urlRingP)
                : enterFlash > 0.05
                  ? cyanGlow(enterFlash)
                  : undefined,
              padding: '0 18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              minWidth: 0,
              transform: enterFlash > 0.05 ? `scale(${1 - 0.015 * Math.sin(enterFlash * Math.PI)})` : undefined,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              {locked ? (
                <LockIcon color={brand.cyan} size={isShort ? 28 : 22} />
              ) : (
                <span
                  style={{
                    width: isShort ? 12 : 10,
                    height: isShort ? 12 : 10,
                    borderRadius: 999,
                    backgroundColor: urlFocused ? brand.cyan : brand.mute,
                    flexShrink: 0,
                  }}
                />
              )}
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontWeight: 600,
                  fontSize: urlFontSize,
                  color: brand.ink,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                }}
              >
                <MarkedText
                  text={urlText}
                  marks={marks}
                  brand={brand}
                  defaultColor={brand.ink}
                />
                {showCaret && (
                  <span
                    style={{
                      display: 'inline-block',
                      width: 3.5,
                      height: urlFontSize * 1.05,
                      backgroundColor: brand.cyan,
                      marginLeft: 3,
                      verticalAlign: 'middle',
                      opacity: caretBlinkOn ? 1 : 0,
                    }}
                  />
                )}
              </span>
            </div>

            {enterFlash > 0.05 && (
              <div
                style={{
                  padding: isShort ? '4px 14px' : '4px 12px',
                  borderRadius: 10,
                  backgroundColor: hexToRgba(brand.cyan, 0.2),
                  border: `1.5px solid ${brand.cyan}`,
                  fontFamily: FONT_MONO,
                  fontWeight: 700,
                  fontSize: chromeTextSize,
                  color: brand.cyan,
                  opacity: clamp01(enterFlash * 1.4),
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                ↵ Enter
              </div>
            )}
          </div>
        </div>

        {/* Viewport */}
        <div
          style={{
            position: 'relative',
            flex: 1,
            backgroundColor: '#080D1D',
            padding: isShort ? 16 : 24,
            overflow: 'hidden',
            opacity: vpAlpha,
            border: vpRingP > 0.05 ? `2px solid ${brand.cyan}` : 'none',
            boxShadow: vpRingP > 0.05 ? `inset 0 0 28px ${hexToRgba(brand.cyan, 0.2 * vpRingP)}` : undefined,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          {/* Idle subtle browser start-page wireframe when viewport is empty */}
          {!showCode && !hasFanout && !hasPaint && (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 26,
                opacity: 0.4,
                padding: '12px 24px',
              }}
            >
              <div
                style={{
                  width: isShort ? 96 : 74,
                  height: isShort ? 96 : 74,
                  borderRadius: 22,
                  border: `2.5px solid ${brand.border}`,
                  backgroundColor: brand.surface,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <NodeIcon kind="resolver" color={brand.cyan} size={isShort ? 54 : 42} />
              </div>

              {/* Faux new-tab search bar */}
              <div
                style={{
                  width: '78%',
                  height: isShort ? 60 : 48,
                  borderRadius: 999,
                  backgroundColor: brand.surface,
                  border: `2px solid ${brand.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0 22px',
                  gap: 14,
                }}
              >
                <span style={{ width: 16, height: 16, borderRadius: 999, border: `2px solid ${brand.mute}` }} />
                <span style={{ width: '50%', height: 12, borderRadius: 999, backgroundColor: brand.border }} />
              </div>

              {/* 3 subtle bookmark/shortcut skeleton tiles */}
              <div style={{ width: '78%', display: 'flex', gap: 18 }}>
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    style={{
                      flex: 1,
                      height: isShort ? 116 : 92,
                      borderRadius: 16,
                      backgroundColor: brand.surface,
                      border: `2px solid ${brand.border}`,
                      padding: 18,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 8,
                        backgroundColor: i === 0 ? brand.cyan : i === 1 ? brand.blue : brand.violet,
                        opacity: 0.45,
                      }}
                    />
                    <div style={{ width: '72%', height: 10, borderRadius: 999, backgroundColor: brand.border }} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Code card + fanout */}
          {(showCode || hasFanout) && (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: hasFanout ? 'space-between' : 'center',
                gap: 14,
                opacity: codeExitAlpha,
                transform: hasPaint
                  ? `scale(${(0.97 + 0.03 * codeExitAlpha).toFixed(4)})`
                  : undefined,
                transformOrigin: 'center center',
              }}
            >
              {showCode && codeCard && (
                <div>
                  <CodeCard
                    code={codeCard.code}
                    lang={codeCard.lang}
                    brand={brand}
                    title="index.html"
                    marks={marks}
                    fontSize={codeFontSize}
                    headerFontSize={codeHeaderSize}
                    lineNumbers={false}
                    condenseWrapper
                    maxLines={codeMaxLines}
                    compact={hasFanout}
                    scale={0.9 + 0.1 * codeCard.progress}
                    opacity={codeCard.progress}
                    focused
                  />
                </div>
              )}

              {hasFanout && (
                <div
                  style={{
                    position: 'relative',
                    height: isShort ? 156 : 136,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                  }}
                >
                  {/* Curved SVG connector lines fanning out to each pill */}
                  <svg
                    width="100%"
                    height={isShort ? 82 : 76}
                    viewBox="0 0 800 84"
                    preserveAspectRatio="none"
                    style={{ position: 'absolute', top: 0, left: 0 }}
                  >
                    {fanoutItems.map((item, idx) => {
                      const count = fanoutItems.length;
                      const targetX = ((idx + 0.5) / count) * 800;
                      const col = palette[idx % palette.length] ?? brand.cyan;
                      const p = clamp01(item.progress);
                      const d = `M 400 2 C 400 40, ${targetX} 36, ${targetX} 80`;
                      return (
                        <path
                          key={item.label}
                          d={d}
                          pathLength={1}
                          fill="none"
                          stroke={col}
                          strokeWidth="3.5"
                          strokeDasharray="1"
                          strokeDashoffset={1 - p}
                          strokeLinecap="round"
                          opacity={0.88}
                        />
                      );
                    })}
                  </svg>

                  {/* Fanned out pills */}
                  <div
                    style={{
                      width: '100%',
                      display: 'flex',
                      justifyContent: 'space-around',
                      alignItems: 'center',
                      paddingBottom: 4,
                    }}
                  >
                    {fanoutItems.map((item, idx) => {
                      const col = palette[idx % palette.length] ?? brand.cyan;
                      const p = clamp01(item.progress);
                      return (
                        <div
                          key={item.label}
                          style={{
                            padding: isShort ? '12px 34px' : '10px 28px',
                            borderRadius: 999,
                            backgroundColor: brand.surface,
                            border: `2.5px solid ${col}`,
                            boxShadow: `0 0 22px ${hexToRgba(col, 0.3)}`,
                            fontFamily: FONT_MONO,
                            fontWeight: 700,
                            fontSize: fanoutFontSize,
                            color: brand.ink,
                            transform: `translateY(${(1 - p) * -18}px) scale(${0.88 + 0.12 * p})`,
                            opacity: p,
                          }}
                        >
                          {item.label}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Stylized Rendered Page (paint: page) top-down reveal */}
          {paintedPageVisible && (
            <div
              style={{
                position: 'absolute',
                inset: 18,
                borderRadius: 14,
                backgroundColor: '#0D152E',
                border: `2px solid ${hexToRgba(brand.cyan, 0.5)}`,
                overflow: 'hidden',
                opacity: paintedPageAlpha,
                clipPath: `inset(0 0 ${((1 - wipeProgress) * 100).toFixed(1)}% 0 round 14px)`,
                display: 'flex',
                flexDirection: 'column',
                gap: isShort ? 16 : 18,
                padding: isShort ? 22 : 24,
              }}
            >
              {/* Painted Page Header Bar */}
              <div
                style={{
                  height: isShort ? 68 : 60,
                  borderRadius: 12,
                  backgroundColor: '#131F44',
                  border: `2px solid ${brand.border}`,
                  padding: '0 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <div
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 8,
                      backgroundColor: brand.cyan,
                      flexShrink: 0,
                    }}
                  />
                  <div
                    style={{
                      fontFamily: FONT_MONO,
                      fontWeight: 700,
                      fontSize: chromeTextSize,
                      color: brand.ink,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {urlText || 'Example'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexShrink: 0 }}>
                  <div style={{ width: 52, height: 10, borderRadius: 999, backgroundColor: '#2B3A66' }} />
                  <div
                    style={{
                      width: 82,
                      height: 28,
                      borderRadius: 999,
                      backgroundColor: hexToRgba(brand.cyan, 0.25),
                      border: `1.5px solid ${brand.cyan}`,
                    }}
                  />
                </div>
              </div>

              {/* Painted Hero + Image Block */}
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: isVertical ? 'column' : 'row',
                  gap: isShort ? 18 : 20,
                }}
              >
                {/* Text column */}
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: isShort ? 14 : 16,
                  }}
                >
                  <div
                    style={{
                      fontFamily: FONT_SANS,
                      fontWeight: 700,
                      fontSize: isShort ? 42 : isLong ? 38 : 24,
                      lineHeight: 1.15,
                      color: brand.ink,
                    }}
                  >
                    Welcome to {urlText || 'example.com'}
                  </div>
                  <div style={{ width: '92%', height: 15, borderRadius: 999, backgroundColor: '#24325B' }} />
                  <div style={{ width: '78%', height: 15, borderRadius: 999, backgroundColor: '#24325B' }} />
                  <div style={{ width: '64%', height: 15, borderRadius: 999, backgroundColor: '#1C274A' }} />
                  <div style={{ display: 'flex', gap: 14, marginTop: 6 }}>
                    <div
                      style={{
                        padding: isShort ? '10px 22px' : '10px 20px',
                        borderRadius: 12,
                        backgroundColor: brand.cyan,
                        fontFamily: FONT_MONO,
                        fontWeight: 700,
                        fontSize: chromeTextSize,
                        color: brand.bg0,
                      }}
                    >
                      Get Started
                    </div>
                    <div
                      style={{
                        padding: isShort ? '10px 22px' : '10px 20px',
                        borderRadius: 12,
                        border: `2px solid ${brand.border}`,
                        fontFamily: FONT_MONO,
                        fontWeight: 600,
                        fontSize: chromeTextSize,
                        color: brand.mute,
                      }}
                    >
                      Docs
                    </div>
                  </div>
                </div>

                {/* Image block */}
                <div
                  style={{
                    flex: 1,
                    minHeight: isShort ? 120 : isVertical ? 100 : undefined,
                    maxHeight: isShort ? 210 : isVertical ? 150 : undefined,
                    borderRadius: 14,
                    backgroundColor: '#111B3B',
                    border: `2px solid ${hexToRgba(brand.blue, 0.55)}`,
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <svg width="100%" height="100%" viewBox="0 0 760 190" preserveAspectRatio="xMidYMid slice">
                    <circle cx="620" cy="58" r="24" fill={brand.amber} opacity="0.92" />
                    <path d="M 0 190 L 180 78 L 350 155 L 510 92 L 760 190 Z" fill={brand.blue} opacity="0.55" />
                    <path d="M 110 190 L 285 95 L 470 190 Z" fill={brand.cyan} opacity="0.45" />
                  </svg>
                </div>
              </div>

              {/* Bottom 2 cards */}
              <div style={{ display: 'flex', gap: 16, height: isShort ? 78 : 74 }}>
                <div
                  style={{
                    flex: 1,
                    borderRadius: 12,
                    backgroundColor: '#111C3B',
                    border: `2px solid ${brand.border}`,
                    padding: '12px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ width: '55%', height: 10, borderRadius: 999, backgroundColor: brand.cyan, opacity: 0.7 }} />
                  <div style={{ width: '85%', height: 9, borderRadius: 999, backgroundColor: '#2B3A66' }} />
                </div>
                <div
                  style={{
                    flex: 1,
                    borderRadius: 12,
                    backgroundColor: '#111C3B',
                    border: `2px solid ${brand.border}`,
                    padding: '12px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ width: '48%', height: 10, borderRadius: 999, backgroundColor: brand.violet, opacity: 0.75 }} />
                  <div style={{ width: '80%', height: 9, borderRadius: 999, backgroundColor: '#2B3A66' }} />
                </div>
              </div>
            </div>
          )}

          {/* Paint scan-line glow */}
          {paintedPageVisible && wipeProgress < 0.99 && (
            <div
              style={{
                position: 'absolute',
                left: 20,
                right: 20,
                top: 18 + (viewportHeight - 36) * wipeProgress,
                height: 4,
                backgroundColor: brand.cyan,
                boxShadow: cyanGlow(1.2),
                borderRadius: 4,
                opacity:
                  clamp01(wipeProgress / 0.08) *
                  clamp01((1 - wipeProgress) / 0.06),
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export function resolveSnippetForKey(
  keyOrLang: string,
  sceneCodeMap?: Record<string, string>,
): { lang: string; code: string } {
  if (sceneCodeMap && sceneCodeMap[keyOrLang]) {
    return {
      lang: keyOrLang,
      code: sceneCodeMap[keyOrLang],
    };
  }
  const found = DEFAULT_SNIPPETS[keyOrLang.toLowerCase()];
  if (found) {
    return found;
  }
  return {
    lang: keyOrLang || 'text',
    code: `// ${keyOrLang} snippet`,
  };
}
