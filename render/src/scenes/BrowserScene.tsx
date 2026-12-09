import React from 'react';
import {
  BrowserWindow,
  FanoutItemState,
  resolveSnippetForKey,
} from '../components/Browser';
import {
  clamp01,
  enterSpring,
  typedSubstring,
} from '../timeline';
import {
  SceneBadges,
  SceneRenderProps,
  getLatestHighlight,
} from './SceneTypes';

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
}) => {
  const sceneUrl = typeof scene?.url === 'string' ? scene.url : '';
  const hasAnyTypeInSegment = segment.directives.some(
    (d) => d.payload.type === 'type',
  );

  // Latest active type directive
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
    showCaret = !typed.done || timeS - activeType.startS < activeType.text.length / 18 + 1.2;
  } else if (hasAnyTypeInSegment) {
    // Wait with blinking caret until first type: begins
    urlText = '';
    showCaret = true;
  }

  const caretBlinkOn = Math.floor(frame / 10) % 2 === 0;

  // Latest press directive (brief 0.55s flash)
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

  const hl = getLatestHighlight(activeDirectives)?.toLowerCase() ?? null;
  const urlFocused = hl === 'url' || hl === 'address' || hl === 'bar';
  const viewportFocused = hl === 'viewport' || hl === 'page';
  const dimUrl = Boolean(hl && !urlFocused);
  const dimViewport = Boolean(hl && !viewportFocused);

  const locked = activeDirectives.some((d) => d.payload.type === 'lock');

  // Latest incoming arrow/packet (e.g., arrow: server -> browser label=HTML)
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

  // Latest code directive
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

  // Fanout items (staggered ~0.45s apart)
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

  // Paint progress (top-down over 1.5s)
  let paintProgress = 0;
  for (let i = activeDirectives.length - 1; i >= 0; i--) {
    const d = activeDirectives[i]!;
    if (d.payload.type === 'paint') {
      paintProgress = clamp01((timeS - d.startS) / 1.45);
      break;
    }
  }

  const hasBadges = activeDirectives.some((d) => d.payload.type === 'badge');
  const isShort = isVertical && !heroMode;
  const winW = isShort
    ? Math.min(976, width)
    : heroMode
      ? width - 24
      : Math.min(1440, width - 60);
  const winH = isShort
    ? Math.min(1010, height - (hasBadges ? 90 : 10))
    : heroMode
      ? height - 24
      : Math.min(820, height - (hasBadges ? 84 : 20));

  const enterP = enterSpring(frame, Math.round(segment.startS * fps), fps);

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: hasBadges ? (isShort ? 78 : 58) : 0,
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
      <div
        style={{
          transform: `scale(${0.92 + 0.08 * enterP})`,
          opacity: enterP,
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
          dimUrl={dimUrl}
          dimViewport={dimViewport}
          locked={locked}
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
