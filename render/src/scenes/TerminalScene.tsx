import React from 'react';
import {
  MarkedText,
  getActiveMarks,
  getStruckOpacity,
} from '../components/StageOverlays';
import { FONT_MONO, RADII, cyanGlow, hexToRgba } from '../theme';
import { clamp01, enterSpringFast, typedSubstring } from '../timeline';
import {
  SceneRenderProps,
  evaluateFocusState,
  getLatestHighlight,
} from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

interface TermEntry {
  id: string;
  kind: 'cmd' | 'out';
  text: string;
  startS: number;
  done: boolean;
}

function cleanTerminalOutput(target: string, text: string, rawText: string): string {
  const low = target.toLowerCase();
  if ((low === 'out' || low === 'output' || low === 'stdout' || low === 'terminal') && text) {
    return text;
  }
  return rawText;
}

export const TerminalScene: React.FC<SceneRenderProps> = ({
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
  const prompt =
    typeof scene?.prompt === 'string' && scene.prompt ? scene.prompt : '$ ';

  const entries: TermEntry[] = [];
  for (const d of activeDirectives) {
    if (d.payload.type === 'type') {
      const t = typedSubstring(d.payload.text, timeS, d.startS, 18);
      entries.push({
        id: d.id,
        kind: 'cmd',
        text: t.visible,
        startS: d.startS,
        done: t.done,
      });
    } else if (d.payload.type === 'label') {
      const msg = cleanTerminalOutput(
        d.payload.target,
        d.payload.text,
        d.payload.rawText,
      );
      const lines = msg.split(/\n|\\n/);
      lines.forEach((ln, idx) => {
        entries.push({
          id: `${d.id}-${idx}`,
          kind: 'out',
          text: ln,
          startS: d.startS,
          done: true,
        });
      });
    }
  }

  let enterFlash = 0;
  for (let i = activeDirectives.length - 1; i >= 0; i--) {
    const d = activeDirectives[i]!;
    if (d.payload.type === 'press') {
      const dt = timeS - d.startS;
      if (dt >= 0 && dt <= 0.5) {
        enterFlash = clamp01(1 - dt / 0.5);
      }
      break;
    }
  }

  const hl = getLatestHighlight(activeDirectives)?.toLowerCase() ?? null;
  const focusEval = evaluateFocusState(
    activeDirectives,
    frame,
    fps,
    zoomFocusTarget,
  );
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);
  const struckOp = getStruckOpacity(activeDirectives, 'terminal', frame, fps);

  const caretBlinkOn = Math.floor(frame / 10) % 2 === 0;
  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const isShort = isVertical && !heroMode;
  const enterP = enterSpringFast(frame, Math.round(segment.startS * fps), fps);

  const termW = isShort
    ? Math.min(980, width)
    : heroMode
      ? width - 24
      : Math.min(1420, width - 100);
  const availH = Math.max(
    300,
    height - clearance.topReserve - clearance.bottomReserve - 16,
  );
  const termH = isShort
    ? Math.min(980, availH)
    : heroMode
      ? height - 24
      : Math.min(780, availH);
  const minTermH = isShort
    ? Math.min(600, termH)
    : heroMode
      ? Math.min(320, termH)
      : Math.min(500, termH);
  const fontSize = isShort ? 36 : heroMode ? 18 : 30;
  const titleFontSize = isShort ? 34 : heroMode ? 16 : 26;
  const headerH = isShort ? 70 : heroMode ? 40 : 58;
  const dotSize = isShort ? 15 : heroMode ? 10 : 13;
  const caretW = isShort ? 16 : heroMode ? 9 : 13;

  const bodyPadY = isShort ? 28 : 24;
  const bodyPadX = 28;
  const rowGap = isShort ? 16 : 12;
  const charsPerLine = Math.max(
    18,
    Math.floor((termW - bodyPadX * 2) / (fontSize * 0.64)),
  );
  const linePx = Math.round(fontSize * 1.42) + 8;
  const maxBodyH = Math.max(120, termH - headerH - bodyPadY * 2);

  let usedH = 0;
  let sliceStart = entries.length;
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i]!;
    const fullLen =
      (e.kind === 'cmd' ? prompt.length : 0) + Math.max(1, e.text.length);
    const wrappedLines = Math.max(1, Math.ceil(fullLen / charsPerLine));
    const entryH =
      wrappedLines * linePx + (sliceStart < entries.length ? rowGap : 0);
    if (sliceStart < entries.length && usedH + entryH > maxBodyH) {
      break;
    }
    usedH += entryH;
    sliceStart = i;
  }
  const visibleEntries = entries.slice(sliceStart);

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
      <div
        style={{
          width: termW,
          minHeight: minTermH,
          maxHeight: termH,
          borderRadius: RADII.card,
          backgroundColor: '#080D1D',
          border: `2.5px solid ${enterFlash > 0.1 ? brand.cyan : brand.border}`,
          boxShadow: enterFlash > 0.1 ? cyanGlow(enterFlash) : undefined,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          transform: `scale(${0.94 + 0.06 * enterP})`,
          opacity: enterP * struckOp,
        }}
      >
        <div
          style={{
            height: headerH,
            padding: '0 22px',
            backgroundColor: brand.surface,
            borderBottom: '2px solid #1C274A',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', gap: isShort ? 10 : 9 }}>
            <span style={{ width: dotSize, height: dotSize, borderRadius: 999, backgroundColor: '#2B3A66' }} />
            <span style={{ width: dotSize, height: dotSize, borderRadius: 999, backgroundColor: '#2B3A66' }} />
            <span style={{ width: dotSize, height: dotSize, borderRadius: 999, backgroundColor: '#2B3A66' }} />
          </div>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontWeight: 600,
              fontSize: titleFontSize,
              color: brand.mute,
            }}
          >
            terminal
          </span>
          <span style={{ width: isShort ? 65 : 57 }} />
        </div>

        <div
          style={{
            padding: `${bodyPadY}px ${bodyPadX}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: rowGap,
            fontFamily: FONT_MONO,
            fontSize,
            lineHeight: 1.42,
          }}
        >
          {visibleEntries.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <span style={{ color: brand.cyan, fontWeight: 700 }}>{prompt}</span>
              <span
                style={{
                  display: 'inline-block',
                  width: caretW,
                  height: fontSize,
                  backgroundColor: brand.cyan,
                  marginLeft: 4,
                  opacity: caretBlinkOn ? 1 : 0,
                }}
              />
            </div>
          ) : (
            visibleEntries.map((entry, idx) => {
              const globalIdx = sliceStart + idx;
              const isLast = idx === visibleEntries.length - 1;
              const isError =
                entry.kind === 'out' &&
                /\b(err|error|fail|failed|404|500)\b/i.test(entry.text);
              const isHl =
                hl !== null &&
                (hl === `l${globalIdx + 1}` ||
                  hl === `line${globalIdx + 1}` ||
                  entry.text.toLowerCase().includes(hl));
              const dimOp =
                hl !== null
                  ? isHl
                    ? 1
                    : focusEval.opacityFor('__other__')
                  : 1;
              const outSpring =
                entry.kind === 'out'
                  ? enterSpringFast(frame, Math.round(entry.startS * fps), fps)
                  : 1;
              const outColor = isError ? brand.red : brand.mute;

              return (
                <div
                  key={entry.id}
                  style={{
                    padding: '4px 12px',
                    margin: '0 -12px',
                    borderRadius: 8,
                    backgroundColor: isHl ? hexToRgba(brand.cyan, 0.12) : 'transparent',
                    borderLeft: isHl ? `3.5px solid ${brand.cyan}` : '3.5px solid transparent',
                    opacity: outSpring * dimOp,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {entry.kind === 'cmd' ? (
                    <>
                      <span style={{ color: brand.cyan, fontWeight: 700 }}>{prompt}</span>
                      <span style={{ color: brand.ink, fontWeight: 600 }}>
                        <MarkedText
                          text={entry.text}
                          marks={marks}
                          brand={brand}
                          defaultColor={brand.ink}
                        />
                      </span>
                    </>
                  ) : (
                    <span style={{ color: outColor }}>
                      <MarkedText
                        text={entry.text}
                        marks={marks}
                        brand={brand}
                        defaultColor={outColor}
                      />
                    </span>
                  )}
                  {isLast && (entry.kind === 'cmd' || !entry.done) && (
                    <span
                      style={{
                        display: 'inline-block',
                        width: caretW,
                        height: fontSize * 0.95,
                        backgroundColor: brand.cyan,
                        marginLeft: 4,
                        verticalAlign: 'middle',
                        opacity: caretBlinkOn ? 1 : 0,
                      }}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
