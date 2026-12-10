import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Background } from './components/Background';
import { NetworkScene } from './scenes/NetworkScene';
import { RenderSceneKind, TimelineProps } from './Main';
import {
  FONT_MONO,
  cyanGlow,
  hexToRgba,
  resolveBrand,
} from './theme';
import { buildSceneSegments } from './timeline';

const STOP_WORDS = new Set([
  'what',
  'happens',
  'when',
  'you',
  'the',
  'is',
  'are',
  'does',
  'do',
  'how',
  'why',
  'really',
  'actually',
  'for',
  'and',
  'in',
  'on',
  'to',
  'of',
]);

function pickThumbnailWords(title: string): { words: string[]; accentIndex: number } {
  const raw = title
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (raw.length === 0) {
    return { words: ['STACK', 'ANIMATED'], accentIndex: 1 };
  }

  let selected: string[];
  if (raw.length <= 4) {
    selected = raw;
  } else {
    const content = raw.filter((w) => {
      const clean = w.toLowerCase().replace(/[^a-z0-9]/g, '');
      return !STOP_WORDS.has(clean);
    });
    if (content.length >= 2 && content.length <= 4) {
      selected = content;
    } else if (content.length > 4) {
      selected = content.slice(0, 4);
    } else {
      selected = raw.slice(-3);
    }
  }

  // Pick strongest technical word (all-caps acronym or longest word) for cyan accent
  let accentIndex = selected.length - 1;
  let bestScore = -1;
  selected.forEach((w, idx) => {
    const clean = w.replace(/[^a-zA-Z0-9]/g, '');
    const isAcronym = clean.length >= 2 && clean === clean.toUpperCase();
    const score = (isAcronym ? 100 : 0) + clean.length + idx * 0.1;
    if (score > bestScore) {
      bestScore = score;
      accentIndex = idx;
    }
  });

  return { words: selected, accentIndex };
}

export const Thumbnail: React.FC<TimelineProps> = (timeline) => {
  const brand = resolveBrand(timeline.brand);
  const segments = React.useMemo(() => buildSceneSegments(timeline), [timeline]);

  // Prefer the first network scene segment (or fallback to any scene matching a network kind)
  const networkSeg =
    segments.find((s) => s.scene?.kind === 'network') ??
    (() => {
      const entry = Object.entries(timeline.scenes ?? {}).find(
        ([, def]) => def.kind === 'network',
      );
      if (!entry) return undefined;
      return {
        index: 0,
        sceneId: entry[0],
        scene: entry[1],
        startS: 0,
        endS: 10,
        lines: [],
        directives: [],
      };
    })() ??
    segments.find((s) => s.scene && s.scene.kind !== 'title') ??
    segments[0];

  const { words, accentIndex } = pickThumbnailWords(timeline.thumbnail?.text || timeline.title || '');
  // Group tiny 1-2 char articles/prepositions with the previous word so they never sit alone on a line
  const lines: Array<{ text: string; isCyan: boolean }> = [];
  words.forEach((w, idx) => {
    const clean = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    const isTinyConnector = (clean === 'a' || clean === 'an' || clean === 'the' || clean === 'to' || clean === 'in' || clean === 'of') && lines.length > 0 && idx !== accentIndex;
    if (isTinyConnector) {
      const prev = lines[lines.length - 1]!;
      prev.text = `${prev.text} ${w}`;
    } else {
      lines.push({ text: w, isCyan: idx === accentIndex });
    }
  });

  const maxLineLen = Math.max(...lines.map((l) => l.text.length), 4);
  const titleFontSize = Math.min(118, Math.max(48, Math.floor(500 / (maxLineLen * 0.58))));

  return (
    <AbsoluteFill style={{ backgroundColor: brand.bg0, overflow: 'hidden' }}>
      <Background brand={brand} glowCenterX="72%" glowCenterY="50%" />

      {/* Left 45%: Title typography */}
      <div
        style={{
          position: 'absolute',
          left: 58,
          top: 48,
          bottom: 48,
          width: 500,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 28,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            alignSelf: 'flex-start',
            padding: '8px 18px',
            borderRadius: 999,
            backgroundColor: hexToRgba(brand.surface, 0.9),
            border: `2px solid ${brand.border}`,
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <polygon points="12,2 22,7 12,12 2,7" fill={brand.cyan} />
            <polygon points="12,8 22,13 12,18 2,13" fill={brand.blue} opacity="0.85" />
            <polygon points="12,14 22,19 12,24 2,19" fill={brand.violet} opacity="0.7" />
          </svg>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 700,
              fontSize: 18,
              letterSpacing: '0.14em',
              color: brand.mute,
            }}
          >
            STACK ANIMATED
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {lines.map((line, idx) => (
            <div
              key={`${idx}-${line.text}`}
              style={{
                fontFamily: FONT_MONO,
                fontWeight: 800,
                fontSize: titleFontSize,
                lineHeight: 1.06,
                letterSpacing: '-0.03em',
                color: line.isCyan ? brand.cyan : brand.ink,
                textShadow: line.isCyan ? cyanGlow(0.45) : undefined,
              }}
            >
              {line.text}
            </div>
          ))}
        </div>
      </div>

      {/* Right 55%: Hero diagram */}
      <div
        style={{
          position: 'absolute',
          left: 576,
          top: 38,
          width: 656,
          height: 644,
          borderRadius: 22,
          backgroundColor: hexToRgba(brand.surface, 0.45),
          border: `2px solid ${hexToRgba(brand.border, 0.75)}`,
          overflow: 'hidden',
        }}
      >
        {networkSeg ? (
          networkSeg.scene?.kind === 'network' ? (
            <NetworkScene
              segment={networkSeg}
              scene={networkSeg.scene}
              activeDirectives={networkSeg.directives}
              timeS={networkSeg.endS}
              frame={Math.round(networkSeg.endS * (timeline.fps || 30))}
              fps={timeline.fps || 30}
              width={656}
              height={644}
              brand={brand}
              isVertical
              heroMode
            />
          ) : (
            <RenderSceneKind
              segment={networkSeg}
              scene={networkSeg.scene}
              activeDirectives={networkSeg.directives}
              timeS={(networkSeg.startS + networkSeg.endS) / 2}
              frame={Math.round(((networkSeg.startS + networkSeg.endS) / 2) * (timeline.fps || 30))}
              fps={timeline.fps || 30}
              width={656}
              height={644}
              brand={brand}
              isVertical
              heroMode
            />
          )
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
