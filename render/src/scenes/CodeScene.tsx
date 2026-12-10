import React from 'react';
import { CodeCard } from '../components/CodeCard';
import { getActiveMarks, getStruckOpacity } from '../components/StageOverlays';
import { DEFAULT_SNIPPETS, DIM } from '../theme';
import { enterSpringFast, typedSubstring } from '../timeline';
import {
  SceneRenderProps,
  evaluateFocusState,
  getLatestHighlight,
} from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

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
  zoomFocusTarget = null,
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
  const focusEval = evaluateFocusState(
    activeDirectives,
    frame,
    fps,
    zoomFocusTarget,
  );
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);
  const struckOp = getStruckOpacity(activeDirectives, 'code', frame, fps);

  const lines = fullCode.split('\n');
  const totalLines = lines.length;
  const maxLineLen = Math.max(1, ...lines.map((l) => l.length));
  const caretBlinkOn = Math.floor(frame / 10) % 2 === 0;

  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const isShort = isVertical && !heroMode;
  const enterP = enterSpringFast(frame, Math.round(segment.startS * fps), fps);

  const cardW = isShort
    ? Math.min(980, width)
    : heroMode
      ? width - 24
      : Math.min(1380, width - 100);
  const fontSize = isShort
    ? maxLineLen > 44
      ? 34
      : maxLineLen > 38
        ? 36
        : 38
    : heroMode
      ? 18
      : maxLineLen > 64
        ? 28
        : 32;
  const headerFontSize = isShort ? 34 : heroMode ? 16 : 26;
  const lineNumberFontSize = isShort ? 34 : heroMode ? 16 : 26;
  const availH = Math.max(
    240,
    height - clearance.topReserve - clearance.bottomReserve - 16,
  );
  const lineStep = Math.round(fontSize * 1.45) + 7;
  const maxStaticLines = isShort
    ? Math.max(6, Math.floor((availH - 120) / lineStep))
    : heroMode
      ? 9
      : undefined;

  const dimLineOpacity =
    highlightedLines.size > 0
      ? focusEval.opacityFor('__other__')
      : DIM.textOpacity;

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: clearance.topReserve,
        paddingBottom: clearance.bottomReserve,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ width: cardW }}>
        <CodeCard
          code={fullCode}
          lang={lang}
          brand={brand}
          title={typeof scene?.title === 'string' ? scene.title : undefined}
          highlightedLines={highlightedLines}
          dimLineOpacity={dimLineOpacity}
          marks={marks}
          typingCaretLine={totalLines}
          showCaret={typedAdditions.length > 0 && (isTyping || caretBlinkOn)}
          caretBlinkOn={caretBlinkOn}
          focusRingProgress={
            hl && highlightedLines.size === 0 ? focusEval.ringFor('code') : undefined
          }
          fontSize={fontSize}
          headerFontSize={headerFontSize}
          lineNumberFontSize={lineNumberFontSize}
          maxLines={typedAdditions.length === 0 ? maxStaticLines : undefined}
          scale={0.92 + 0.08 * enterP}
          opacity={enterP * struckOp}
        />
      </div>
    </div>
  );
};
