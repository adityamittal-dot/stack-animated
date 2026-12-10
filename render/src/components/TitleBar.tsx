import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { BrandPalette, EASE, FONT_MONO, cyanGlow, hexToRgba } from '../theme';
import { Timeline, buildSceneSegments, clamp01 } from '../timeline';

interface TitleEvent {
  startS: number;
  text: string | null;
}

function renderFormattedTitle(text: string, brand: BrandPalette): React.ReactNode {
  const numMatch = text.match(/^(\d+\.?)\s+([\s\S]+)$/);
  const numPrefix = numMatch?.[1];
  const body = numMatch?.[2] ?? text;

  const parts = body.split(/(\*[^*]+\*)/g).filter(Boolean);

  return (
    <>
      {numPrefix && (
        <span style={{ color: brand.amber, marginRight: '0.32em' }}>
          {numPrefix}
        </span>
      )}
      {parts.map((part, idx) => {
        if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
          return (
            <span key={idx} style={{ color: brand.cyan }}>
              {part.slice(1, -1)}
            </span>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

function collectTitleEvents(timeline: Timeline): TitleEvent[] {
  const segments = buildSceneSegments(timeline);
  const raw: TitleEvent[] = [];

  // Map chapter starts as fallback events at chapter times
  const chapters = [...(timeline.chapters ?? [])].sort((a, b) => a.start - b.start);

  for (const seg of segments) {
    const isStepsScene = seg.scene?.kind?.toLowerCase() === 'steps';
    const segTitleDirectives = seg.directives.filter(
      (d) =>
        d.payload.type === 'title' ||
        (!isStepsScene && d.payload.type === 'step'),
    );

    // If no title/step directive exists right at segment start, fall back to active chapter title
    const hasImmediateTitle = segTitleDirectives.some(
      (d) => d.startS <= seg.startS + 0.15,
    );
    if (!hasImmediateTitle && chapters.length > 0) {
      let activeChap: string | null = null;
      for (const ch of chapters) {
        if (ch.start <= seg.startS + 0.05) {
          activeChap = ch.title;
        }
      }
      if (activeChap) {
        raw.push({ startS: seg.startS, text: activeChap });
      }
    }

    for (const d of segTitleDirectives) {
      if (d.payload.type === 'title') {
        raw.push({
          startS: d.startS,
          text: d.payload.isOff ? null : d.payload.text,
        });
      } else if (d.payload.type === 'step') {
        raw.push({
          startS: d.startS,
          text: d.payload.text,
        });
      }
    }
  }

  // Also ensure chapter starts mid-segment register if no explicit title happened at that time
  for (const ch of chapters) {
    if (!raw.some((e) => Math.abs(e.startS - ch.start) < 0.2)) {
      raw.push({ startS: ch.start, text: ch.title });
    }
  }

  raw.sort((a, b) => a.startS - b.startS);

  // Deduplicate identical consecutive titles
  const deduped: TitleEvent[] = [];
  for (const ev of raw) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.text === ev.text) continue;
    if (prev && Math.abs(prev.startS - ev.startS) < 0.04) {
      deduped[deduped.length - 1] = ev;
    } else {
      deduped.push(ev);
    }
  }
  return deduped;
}

export const TitleBar: React.FC<{
  timeline: Timeline;
  brand: BrandPalette;
}> = ({ timeline, brand }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const timeS = frame / fps;
  const isShort = height > width;

  const events = React.useMemo(() => collectTitleEvents(timeline), [timeline]);
  if (events.length === 0) {
    return null;
  }

  let curIdx = -1;
  for (let i = 0; i < events.length; i++) {
    if (events[i]!.startS <= timeS) {
      curIdx = i;
    } else {
      break;
    }
  }
  if (curIdx === -1) {
    return null;
  }

  const cur = events[curIdx]!;
  const prev = curIdx > 0 ? events[curIdx - 1]! : null;
  const firstActiveIdx = events.findIndex((e) => e.text !== null);
  if (firstActiveIdx === -1) {
    return null;
  }

  const firstAppearFrame = Math.round(events[firstActiveIdx]!.startS * fps);
  const swapStartFrame = Math.round(cur.startS * fps);
  const swapElapsed = frame - swapStartFrame;

  // Rule draw over 14 frames on first appearance
  const ruleProgress = EASE.out(clamp01((frame - firstAppearFrame) / 14));
  const isTurningOff = cur.text === null;
  const offFade = isTurningOff ? clamp01(1 - swapElapsed / 6) : 1;

  if (isTurningOff && offFade <= 0.01) {
    return null;
  }

  const displayForSize = cur.text ?? prev?.text ?? '';
  const visibleCharLen = displayForSize.replace(/\*/g, '').length;
  const fontSize = isShort
    ? Math.min(58, Math.max(40, Math.floor(900 / Math.max(12, visibleCharLen * 0.62))))
    : Math.min(52, Math.max(38, Math.floor(1100 / Math.max(14, visibleCharLen * 0.62))));

  const isSwapping = prev !== null && prev.text !== null && swapElapsed >= 0 && swapElapsed < 10;
  // Old text fades out 6 frames + 8 px up; new fades in 6 frames from 8 px below (10-frame overlap)
  const oldAlpha = isSwapping ? clamp01(1 - swapElapsed / 6) : 0;
  const oldY = isSwapping ? -8 * EASE.out(clamp01(swapElapsed / 6)) : 0;
  const newAlpha =
    cur.text === null
      ? 0
      : prev && prev.text !== null
        ? clamp01((swapElapsed - 4) / 6)
        : clamp01(swapElapsed / 6);
  const newY =
    prev && prev.text !== null
      ? 8 * (1 - EASE.out(clamp01((swapElapsed - 4) / 6)))
      : 8 * (1 - EASE.out(clamp01(swapElapsed / 6)));

  const topPx = isShort ? 70 : Math.round(height * 0.045);
  const leftPx = isShort ? 44 : Math.round(width * 0.04);
  const rightPx = isShort ? 44 : undefined;

  const activeText = cur.text ?? prev?.text ?? '';
  const ruleWidthPx = isShort
    ? Math.min(width - 96, Math.max(220, Math.round(visibleCharLen * fontSize * 0.62 + 32)))
    : Math.min(920, Math.max(240, Math.round(visibleCharLen * fontSize * 0.62 + 28)));

  return (
    <div
      style={{
        position: 'absolute',
        top: topPx,
        left: leftPx,
        right: rightPx,
        display: 'flex',
        flexDirection: 'column',
        alignItems: isShort ? 'center' : 'flex-start',
        pointerEvents: 'none',
        opacity: offFade,
        zIndex: 25,
      }}
    >
      <div
        style={{
          position: 'relative',
          height: Math.round(fontSize * 1.28),
          width: isShort ? '100%' : undefined,
          minWidth: isShort ? undefined : ruleWidthPx,
          display: 'flex',
          alignItems: 'center',
          justifyContent: isShort ? 'center' : 'flex-start',
        }}
      >
        {isSwapping && prev?.text && oldAlpha > 0.01 && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: isShort ? 0 : undefined,
              textAlign: isShort ? 'center' : 'left',
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize,
              lineHeight: 1.15,
              color: brand.ink,
              whiteSpace: 'nowrap',
              opacity: oldAlpha,
              transform: `translateY(${oldY}px)`,
            }}
          >
            {renderFormattedTitle(prev.text, brand)}
          </div>
        )}

        {cur.text && (
          <div
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize,
              lineHeight: 1.15,
              color: brand.ink,
              whiteSpace: 'nowrap',
              textAlign: isShort ? 'center' : 'left',
              opacity: newAlpha,
              transform: `translateY(${newY}px)`,
            }}
          >
            {renderFormattedTitle(activeText, brand)}
          </div>
        )}
      </div>

      {/* 2 px cyan rule drawing left-to-right over 14 frames */}
      <div
        style={{
          marginTop: isShort ? 8 : 6,
          width: ruleWidthPx,
          height: 2.5,
          borderRadius: 999,
          backgroundColor: hexToRgba(brand.cyan, 0.18),
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${(ruleProgress * 100).toFixed(1)}%`,
            height: '100%',
            backgroundColor: brand.cyan,
            boxShadow: cyanGlow(0.6),
          }}
        />
      </div>
    </div>
  );
};
