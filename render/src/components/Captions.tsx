import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { BrandPalette, EASE, FONT_MONO, RADII, cyanGlow, hexToRgba } from '../theme';
import {
  Chapter,
  Timeline,
  WordTiming,
  clamp01,
  enterSpring,
  fadeOutAlpha,
} from '../timeline';
import { TitleBar } from './TitleBar';

interface WordChunk {
  start: number;
  end: number;
  words: Array<{ start: number; end: number; text: string }>;
}

function buildChunks(words: WordTiming[], lineEnd: number): WordChunk[] {
  if (!words || words.length === 0) {
    return [];
  }
  const chunks: WordChunk[] = [];
  let i = 0;
  while (i < words.length) {
    const remaining = words.length - i;
    let take = Math.min(3, remaining);

    // Avoid a tiny 1-word orphan if 4 words remain (2+2 is cleaner while keeping max 3)
    if (remaining === 4) {
      take = 2;
    }

    // Keep chunk within ~22 chars so it stays cleanly on one line at ~64px
    if (take === 3) {
      const len3 =
        (words[i]?.[2].length ?? 0) +
        (words[i + 1]?.[2].length ?? 0) +
        (words[i + 2]?.[2].length ?? 0) +
        2;
      if (len3 > 22) {
        take = 2;
      }
    }
    if (take === 2) {
      const len2 = (words[i]?.[2].length ?? 0) + (words[i + 1]?.[2].length ?? 0) + 1;
      if (len2 > 23) {
        take = 1;
      }
    }

    const slice = words.slice(i, i + take).map(([s, e, w]) => ({
      start: s,
      end: e,
      text: w,
    }));
    const nextFirstStart = words[i + take]?.[0] ?? lineEnd;
    chunks.push({
      start: slice[0]!.start,
      end: nextFirstStart,
      words: slice,
    });
    i += take;
  }
  return chunks;
}

export const Wordmark: React.FC<{
  brand: BrandPalette;
  isShort: boolean;
}> = ({ brand, isShort }) => {
  const { width } = useVideoConfig();
  return (
    <div
      style={{
        position: 'absolute',
        top: isShort ? 20 : 14,
        left: isShort ? 0 : Math.round(width * 0.04),
        right: isShort ? 0 : undefined,
        display: 'flex',
        justifyContent: isShort ? 'center' : 'flex-start',
        alignItems: 'center',
        gap: 10,
        opacity: isShort ? 0.36 : 0.4,
        pointerEvents: 'none',
      }}
    >
      <svg width={isShort ? 26 : 20} height={isShort ? 26 : 20} viewBox="0 0 24 24" fill="none">
        <polygon points="12,2 22,7 12,12 2,7" fill={brand.cyan} />
        <polygon points="12,8 22,13 12,18 2,13" fill={brand.blue} opacity="0.85" />
        <polygon points="12,14 22,19 12,24 2,19" fill={brand.violet} opacity="0.7" />
      </svg>
      <span
        style={{
          fontFamily: FONT_MONO,
          fontWeight: 700,
          fontSize: isShort ? 34 : 20,
          letterSpacing: isShort ? '0.1em' : '0.12em',
          color: brand.mute,
        }}
      >
        STACK ANIMATED
      </span>
    </div>
  );
};

export const HookHeadline: React.FC<{
  text: string;
  brand: BrandPalette;
  hasTitleBar?: boolean;
}> = ({ text, brand, hasTitleBar = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const maxFrames = Math.round(2.6 * fps);

  if (frame > maxFrames) {
    return null;
  }

  const s = enterSpring(frame, 0, fps);
  const out = fadeOutAlpha(frame, maxFrames, 8);
  const alpha = clamp01(s * out);
  const scale = 0.9 + 0.1 * s;

  const sentenceMatch = text.trim().match(/^(.+?[.!?])\s+(.+)$/);
  const line1 = sentenceMatch?.[1];
  const line2 = sentenceMatch?.[2];

  return (
    <div
      style={{
        position: 'absolute',
        top: hasTitleBar ? 156 : 72,
        left: 44,
        right: 44,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: alpha,
        transform: `scale(${scale})`,
      }}
    >
      <div
        style={{
          padding: '6px 18px',
          textAlign: 'center',
          fontFamily: FONT_MONO,
          fontWeight: 800,
          fontSize: hasTitleBar ? 46 : 52,
          lineHeight: 1.12,
          letterSpacing: '-0.02em',
          color: brand.ink,
          textWrap: 'balance',
          maxWidth: 960,
          textShadow: `0 4px 24px ${hexToRgba(brand.bg0, 0.9)}`,
        }}
      >
        {line1 && line2 ? (
          <>
            <div>{line1}</div>
            <div style={{ color: brand.cyan }}>{line2}</div>
          </>
        ) : (
          text
        )}
      </div>
    </div>
  );
};

export const ShortCaptions: React.FC<{
  timeline: Timeline;
  brand: BrandPalette;
}> = ({ timeline, brand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeS = frame / fps;

  const activeLine = timeline.lines.find(
    (ln) => timeS >= ln.start && timeS <= ln.end,
  );
  if (!activeLine) {
    return null;
  }

  const chunks = React.useMemo(
    () => buildChunks(activeLine.words ?? [], activeLine.end),
    [activeLine],
  );

  const activeChunk =
    chunks.find((c) => timeS >= c.start && timeS < c.end) ??
    (timeS >= (chunks[0]?.start ?? 0) && timeS <= activeLine.end
      ? chunks[chunks.length - 1]
      : undefined);

  if (!activeChunk) {
    return null;
  }

  const chunkStartFrame = Math.round(activeChunk.start * fps);
  const popT = clamp01((frame - chunkStartFrame) / 5);
  const scale = 1.15 - 0.15 * EASE.out(popT);

  return (
    <div
      style={{
        position: 'absolute',
        top: '72%',
        left: 44,
        right: 44,
        transform: `translateY(-50%) scale(${scale})`,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '0 22px',
          fontFamily: FONT_MONO,
          fontWeight: 700,
          fontSize: 64,
          lineHeight: 1.18,
          textAlign: 'center',
          WebkitTextStroke: `12px ${brand.bg0}`,
          paintOrder: 'stroke fill',
          textShadow: `0 6px 24px ${hexToRgba(brand.bg0, 0.95)}`,
        }}
      >
        {activeChunk.words.map((w, idx) => {
          const nextWordStart = activeChunk.words[idx + 1]?.start ?? activeChunk.end;
          const isCurrent = timeS >= w.start && timeS < nextWordStart;
          return (
            <span
              key={`${idx}-${w.text}`}
              style={{
                color: isCurrent ? brand.cyan : brand.ink,
                transform: isCurrent ? 'scale(1.05)' : undefined,
                display: 'inline-block',
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};

export const EndPill: React.FC<{
  text: string;
  durationS: number;
  brand: BrandPalette;
  isShort: boolean;
}> = ({ text, durationS, brand, isShort }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeS = frame / fps;
  const startS = Math.max(0, durationS - 3.0);

  if (timeS < startS) {
    return null;
  }

  const startFrame = Math.round(startS * fps);
  const s = enterSpring(frame, startFrame, fps);
  const formatted = /^next:/i.test(text.trim()) ? text.trim() : `Next: ${text.trim()}`;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: isShort ? 310 : 48,
        left: 48,
        right: 48,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        opacity: s,
        transform: `translateY(${(1 - s) * 18}px) scale(${0.92 + 0.08 * s})`,
      }}
    >
      <div
        style={{
          padding: isShort ? '16px 34px' : '12px 28px',
          borderRadius: RADII.pill,
          backgroundColor: brand.surface,
          border: `2.5px solid ${brand.cyan}`,
          boxShadow: cyanGlow(0.85),
          fontFamily: FONT_MONO,
          fontWeight: 700,
          fontSize: isShort ? 34 : 26,
          color: brand.ink,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <span style={{ color: brand.cyan }}>→</span>
        <span>{formatted}</span>
      </div>
    </div>
  );
};

export const ChapterLowerThird: React.FC<{
  chapters: Chapter[];
  brand: BrandPalette;
}> = ({ chapters, brand }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeS = frame / fps;

  const activeIdx = chapters.findIndex(
    (ch) => timeS >= ch.start && timeS <= ch.start + 2.5,
  );
  if (activeIdx === -1) {
    return null;
  }

  const ch = chapters[activeIdx]!;
  const startFrame = Math.round(ch.start * fps);
  const endFrame = Math.round((ch.start + 2.5) * fps);
  const s = enterSpring(frame, startFrame, fps);
  const out = fadeOutAlpha(frame, endFrame, 8);
  const alpha = clamp01(s * out);

  return (
    <div
      style={{
        position: 'absolute',
        left: 64,
        bottom: 42,
        opacity: alpha,
        transform: `translateX(${(1 - s) * -28}px)`,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'stretch',
          backgroundColor: hexToRgba(brand.surface, 0.94),
          border: `2px solid ${brand.border}`,
          borderRadius: 16,
          overflow: 'hidden',
        }}
      >
        <div style={{ width: 6, backgroundColor: brand.cyan }} />
        <div style={{ padding: '14px 26px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 700,
              fontSize: 26,
              color: brand.cyan,
              letterSpacing: '0.08em',
            }}
          >
            CHAPTER {String(activeIdx + 1).padStart(2, '0')}
          </span>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 700,
              fontSize: 30,
              color: brand.ink,
            }}
          >
            {ch.title}
          </span>
        </div>
      </div>
    </div>
  );
};

export const Overlays: React.FC<{
  timeline: Timeline;
  brand: BrandPalette;
  hasInitialTitle?: boolean;
}> = ({ timeline, brand, hasInitialTitle = false }) => {
  const isShort = timeline.format === 'short';

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <Wordmark brand={brand} isShort={isShort} />
      <TitleBar timeline={timeline} brand={brand} />
      {isShort && timeline.hook_text && (
        <HookHeadline
          text={timeline.hook_text}
          brand={brand}
          hasTitleBar={hasInitialTitle}
        />
      )}
      {isShort && <ShortCaptions timeline={timeline} brand={brand} />}
      {!isShort && timeline.chapters && timeline.chapters.length > 0 && (
        <ChapterLowerThird chapters={timeline.chapters} brand={brand} />
      )}
      {timeline.end_text && (
        <EndPill
          text={timeline.end_text}
          durationS={timeline.duration}
          brand={brand}
          isShort={isShort}
        />
      )}
    </AbsoluteFill>
  );
};
