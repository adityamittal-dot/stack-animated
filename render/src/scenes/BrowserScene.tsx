import React from 'react';
import {
  BrowserWindow,
  FanoutItemState,
  resolveSnippetForKey,
} from '../components/Browser';
import { getActiveMarks, getStruckOpacity } from '../components/StageOverlays';
import {
  clamp01,
  enterSpring,
  enterSpringFast,
  typedSubstring,
} from '../timeline';
import {
  SceneRenderProps,
  evaluateFocusState,
} from './SceneTypes';
import { computeStageClearance } from './sceneLayout';

export const BrowserScene: React.FC<SceneRenderProps> = ({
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
  const sceneUrl = typeof scene?.url === 'string' ? scene.url : '';
  const hasFutureTypeInUnstarted = segment.directives.some(
    (d) => d.payload.type === 'type' && d.startS <= segment.startS + 0.5,
  );

  // Latest active type directive (strictly from activeDirectives so `clear:` resets it)
  let activeType: { text: string; startS: number } | null = null;
  for (const d of activeDirectives) {
    if (d.payload.type === 'type') {
      activeType = { text: d.payload.text, startS: d.startS };
    }
  }

  let urlText = sceneUrl;
  let showCaret = false;
  if (activeType) {
    const typed = typedSubstring(activeType.text, timeS, activeType.startS, 18);
    urlText = typed.visible;
    showCaret =
      !typed.done || timeS - activeType.startS < activeType.text.length / 18 + 1.2;
  } else if (hasFutureTypeInUnstarted && activeDirectives.length === 0) {
    urlText = '';
    showCaret = true;
  }

  const caretBlinkOn = Math.floor(frame / 10) % 2 === 0;

  let enterFlash = 0;
  for (let i = activeDirectives.length - 1; i >= 0; i--) {
    const d = activeDirectives[i]!;
    if (d.payload.type === 'press') {
      const dt = timeS - d.startS;
      if (dt >= 0 && dt <= 0.6) {
        enterFlash = dt < 0.15 ? dt / 0.15 : clamp01(1 - (dt - 0.15) / 0.45);
      }
      break;
    }
  }

  const focusEval = evaluateFocusState(
    activeDirectives,
    frame,
    fps,
    zoomFocusTarget,
  );
  const urlFocused =
    focusEval.isFocused('url') ||
    focusEval.isFocused('address') ||
    focusEval.isFocused('bar');
  const viewportFocused =
    focusEval.isFocused('viewport') ||
    focusEval.isFocused('page') ||
    focusEval.isFocused('code');
  const browserFocused =
    focusEval.isFocused('browser') || focusEval.isFocused('window');

  const urlRing = Math.max(
    focusEval.ringFor('url'),
    focusEval.ringFor('address'),
    focusEval.ringFor('bar'),
  );
  const vpRing = Math.max(
    focusEval.ringFor('viewport'),
    focusEval.ringFor('page'),
    focusEval.ringFor('code'),
  );
  const browserRing = Math.max(
    focusEval.ringFor('browser'),
    focusEval.ringFor('window'),
  );

  // When focusing whole browser frame, neither url nor viewport should dim
  const urlOpacity = browserFocused
    ? 1
    : urlFocused
      ? 1
      : focusEval.hasActiveFocus
        ? focusEval.opacityFor('url')
        : 1;
  const viewportOpacity = browserFocused
    ? 1
    : viewportFocused
      ? 1
      : focusEval.hasActiveFocus
        ? focusEval.opacityFor('viewport')
        : 1;

  const locked = activeDirectives.some((d) => d.payload.type === 'lock');
  const marks = getActiveMarks(activeDirectives, frame, fps, brand);
  const struckOp = getStruckOpacity(activeDirectives, 'browser', frame, fps);

  let incomingTransfer:
    | { from: string; label?: string; progress: number }
    | undefined;
  for (let i = activeDirectives.length - 1; i >= 0; i--) {
    const d = activeDirectives[i]!;
    if (d.payload.type === 'arrow' || d.payload.type === 'packet') {
      incomingTransfer = {
        from: d.payload.from,
        label: d.payload.label,
        progress: clamp01((timeS - d.startS) / 0.75),
      };
      break;
    }
  }

  let codeCard: { code: string; lang: string; progress: number } | undefined;
  for (let i = activeDirectives.length - 1; i >= 0; i--) {
    const d = activeDirectives[i]!;
    if (d.payload.type === 'code') {
      const snippet = resolveSnippetForKey(d.payload.keyOrLang, scene?.code);
      codeCard = {
        code: snippet.code,
        lang: snippet.lang,
        progress: enterSpring(frame, Math.round(d.startS * fps), fps),
      };
      break;
    }
  }

  const fanoutItems: FanoutItemState[] = [];
  for (const d of activeDirectives) {
    if (d.payload.type === 'fanout') {
      const items = d.payload.items;
      const lineDur = Math.max(1.2, d.lineEndS - d.startS);
      const stagger = Math.min(0.48, (lineDur * 0.65) / Math.max(1, items.length));
      items.forEach((label, idx) => {
        const itemStartFrame = Math.round((d.startS + idx * stagger) * fps);
        fanoutItems.push({
          label,
          progress: enterSpring(frame, itemStartFrame, fps),
        });
      });
    }
  }

  let paintProgress = 0;
  for (let i = activeDirectives.length - 1; i >= 0; i--) {
    const d = activeDirectives[i]!;
    if (d.payload.type === 'paint') {
      paintProgress = clamp01((timeS - d.startS) / 1.45);
      break;
    }
  }

  const clearance = computeStageClearance(segment, scene, isVertical, heroMode);
  const isShort = isVertical && !heroMode;
  const winW = isShort
    ? Math.min(980, width)
    : heroMode
      ? width - 24
      : Math.min(1480, width - 60);
  const winH = isShort
    ? Math.max(420, height - clearance.topReserve - clearance.bottomReserve - 16)
    : heroMode
      ? height - 24
      : Math.max(420, height - clearance.topReserve - clearance.bottomReserve - 18);

  const enterP = enterSpringFast(frame, Math.round(segment.startS * fps), fps);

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
          transform: `scale(${0.94 + 0.06 * enterP})`,
          opacity: enterP * struckOp,
        }}
      >
        <BrowserWindow
          brand={brand}
          width={winW}
          height={winH}
          urlText={urlText}
          showCaret={showCaret}
          caretBlinkOn={caretBlinkOn}
          enterFlash={enterFlash}
          urlFocused={urlFocused}
          viewportFocused={viewportFocused}
          browserFocused={browserFocused}
          urlFocusProgress={urlRing}
          viewportFocusProgress={vpRing}
          browserFocusProgress={browserRing}
          urlOpacity={urlOpacity}
          viewportOpacity={viewportOpacity}
          locked={locked}
          marks={marks}
          incomingTransfer={incomingTransfer}
          codeCard={codeCard}
          fanoutItems={fanoutItems}
          paintProgress={paintProgress}
          isVertical={isVertical}
          heroMode={heroMode}
        />
      </div>
    </div>
  );
};
