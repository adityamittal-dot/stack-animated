import React from 'react';
import { CodeCard } from '../components/CodeCard';
import { DEFAULT_SNIPPETS } from '../theme';
import { enterSpring, typedSubstring } from '../timeline';
import {
  SceneBadges,
  SceneRenderProps,
  getLatestHighlight,
} from './SceneTypes';

function parseHighlightLines(target: string | null): Set<number> {
  const out = new Set<number>();
  if (!target) {
    return out;
  }
  const rangeMatch = target.match(/L?(\d+)\s*-\s*L?(\d+)/i);
  if (rangeMatch && rangeMatch[1] && rangeMatch[2]) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
      out.add(i);
    }
    return out;
  }
  const singleMatch = target.match(/(?:line|l)?(\d+)/i);
  if (singleMatch && singleMatch[1]) {
    out.add(Number(singleMatch[1]));
  }
  return out;
}

export const CodeScene: React.FC<SceneRenderProps> = ({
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
  const lang = typeof scene?.lang === 'string' ? scene.lang : 'typescript';
  const baseSource =
    typeof scene?.source === 'string'
      ? scene.source
      : (DEFAULT_SNIPPETS[lang.toLowerCase()]?.code ?? '// code');

  const typedAdditions: string[] = [];
  let isTyping = false;

  for (const d of activeDirectives) {
    if (d.payload.type === 'type') {
      const t = typedSubstring(d.payload.text, timeS, d.startS, 18);
      typedAdditions.push(t.visible);
      if (!t.done) {
        isTyping = true;
      }
    }
  }

  const fullCode =
    typedAdditions.length > 0
      ? `${baseSource.trimEnd()}\n${typedAdditions.join('\n')}`
      : baseSource;

  const hl = getLatestHighlight(activeDirectives);
  const highlightedLines = parseHighlightLines(hl);
  const lines = fullCode.split('\n');
  const totalLines = lines.length;
  const maxLineLen = Math.max(1, ...lines.map((l) => l.length));
  const caretBlinkOn = Math.floor(frame / 10) % 2 === 0;

  const hasBadges = activeDirectives.some((d) => d.payload.type === 'badge');
  const isShort = isVertical && !heroMode;
  const enterP = enterSpring(frame, Math.round(segment.startS * fps), fps);

  const cardW = isShort
    ? Math.min(976, width)
    : heroMode
      ? width - 24
      : Math.min(1340, width - 100);
  const fontSize = isShort
    ? (maxLineLen > 44 ? 30 : maxLineLen > 41 ? 31 : maxLineLen > 38 ? 32 : 34)
    : heroMode
      ? 18
      : (maxLineLen > 64 ? 26 : 28);
  const headerFontSize = isShort ? 34 : heroMode ? 16 : 26;
  const lineNumberFontSize = isShort ? 34 : heroMode ? 16 : 26;
  const availH = height - (hasBadges ? (isShort ? 90 : 60) : 12);
  const lineStep = Math.round(fontSize * 1.45) + 7;
  const maxStaticLines = isShort
    ? Math.max(6, Math.floor((availH - 120) / lineStep))
    : heroMode
      ? 9
      : undefined;

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: hasBadges ? (isShort ? 84 : heroMode ? 48 : 58) : 0,
        boxSizing: 'border-box',
      }}
    >
      <SceneBadges
        directives={activeDirectives}
        frame={frame}
        fps={fps}
        brand={brand}
        isVertical={isVertical}
        heroMode={heroMode}
      />
      <div style={{ width: cardW }}>
        <CodeCard
          code={fullCode}
          lang={lang}
          brand={brand}
          title={typeof scene?.title === 'string' ? scene.title : undefined}
          highlightedLines={highlightedLines}
          typingCaretLine={totalLines}
          showCaret={typedAdditions.length > 0 && (isTyping || caretBlinkOn)}
          caretBlinkOn={caretBlinkOn}
          fontSize={fontSize}
          headerFontSize={headerFontSize}
          lineNumberFontSize={lineNumberFontSize}
          maxLines={typedAdditions.length === 0 ? maxStaticLines : undefined}
          scale={0.92 + 0.08 * enterP}
          opacity={enterP}
        />
      </div>
    </div>
  );
};
