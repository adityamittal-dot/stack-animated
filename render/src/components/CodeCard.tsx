import React from 'react';
import {
  BrandPalette,
  DIM,
  FONT_MONO,
  RADII,
  cyanGlow,
  hexToRgba,
  highlightCodeLines,
} from '../theme';
import { clamp01 } from '../timeline';
import { MarkState } from './StageOverlays';

interface CodeCardProps {
  code: string;
  lang: string;
  brand: BrandPalette;
  title?: string;
  highlightedLines?: Set<number>; // 1-indexed
  dimLineOpacity?: number;
  marks?: MarkState[];
  typingCaretLine?: number;
  showCaret?: boolean;
  caretBlinkOn?: boolean;
  focused?: boolean;
  focusRingProgress?: number;
  fontSize?: number;
  headerFontSize?: number;
  lineNumberFontSize?: number;
  maxLines?: number;
  condenseWrapper?: boolean;
  compact?: boolean;
  lineNumbers?: boolean;
  scale?: number;
  opacity?: number;
  style?: React.CSSProperties;
}

export function prepareDisplayCode(
  source: string,
  maxLines?: number,
  condenseWrapper?: boolean,
): { code: string; startLineNumber: number; origLineNumbers: number[] } {
  const split = source.split('\n');
  let pairs = split.map((text, i) => ({ text, origLine: i + 1 }));
  let startLineNumber = 1;

  if (condenseWrapper && maxLines && pairs.length > maxLines) {
    const trimmed = pairs.filter((ln) => {
      const t = ln.text.trim().toLowerCase();
      return t !== '<!doctype html>' && t !== '<html>' && t !== '</html>';
    });
    if (trimmed.length > 0 && trimmed.length < pairs.length) {
      const indents = trimmed
        .filter((l) => l.text.trim().length > 0)
        .map((l) => l.text.match(/^ */)?.[0].length ?? 0);
      const minIndent = indents.length > 0 ? Math.min(...indents) : 0;
      pairs = trimmed.map((l) => ({
        text: l.text.slice(minIndent),
        origLine: l.origLine,
      }));
    }
  }

  if (maxLines && pairs.length > maxLines) {
    pairs = [...pairs.slice(0, maxLines - 1), { text: '  ...', origLine: -1 }];
  }

  return {
    code: pairs.map((p) => p.text).join('\n'),
    startLineNumber,
    origLineNumbers: pairs.map((p) => p.origLine),
  };
}

function renderMarkedLineTokens(
  tokens: Array<{ content: string; color: string }>,
  lineMarks: MarkState[],
  brand: BrandPalette,
): React.ReactNode {
  if (tokens.length === 0) return ' ';
  if (lineMarks.length === 0) {
    return tokens.map((tok, tIdx) => (
      <span key={tIdx} style={{ color: tok.color }}>
        {tok.content}
      </span>
    ));
  }

  const fullText = tokens.map((t) => t.content).join('');
  const lowFull = fullText.toLowerCase();
  const matched = lineMarks.find((m) => {
    const tok = (m.token ?? m.target).trim().toLowerCase();
    return tok.length > 0 && lowFull.includes(tok);
  });

  if (!matched) {
    return tokens.map((tok, tIdx) => (
      <span key={tIdx} style={{ color: tok.color }}>
        {tok.content}
      </span>
    ));
  }

  const needle = (matched.token ?? matched.target).trim();
  const hitStart = lowFull.indexOf(needle.toLowerCase());
  const hitEnd = hitStart + needle.length;
  const bgAlpha = 0.85 * matched.opacity;
  const flipped = matched.wipeProgress > 0.35 && matched.opacity > 0.45;

  // Map character ranges across tokens
  let pos = 0;
  const beforeNodes: React.ReactNode[] = [];
  const hitNodes: React.ReactNode[] = [];
  const afterNodes: React.ReactNode[] = [];

  tokens.forEach((tok, tIdx) => {
    const tStart = pos;
    const tEnd = pos + tok.content.length;
    pos = tEnd;

    if (tEnd <= hitStart) {
      beforeNodes.push(
        <span key={`b-${tIdx}`} style={{ color: tok.color }}>
          {tok.content}
        </span>,
      );
    } else if (tStart >= hitEnd) {
      afterNodes.push(
        <span key={`a-${tIdx}`} style={{ color: tok.color }}>
          {tok.content}
        </span>,
      );
    } else {
      const localPreEnd = Math.max(0, hitStart - tStart);
      const localHitEnd = Math.min(tok.content.length, hitEnd - tStart);
      if (localPreEnd > 0) {
        beforeNodes.push(
          <span key={`bp-${tIdx}`} style={{ color: tok.color }}>
            {tok.content.slice(0, localPreEnd)}
          </span>,
        );
      }
      if (localHitEnd > localPreEnd) {
        hitNodes.push(
          <span
            key={`h-${tIdx}`}
            style={{ color: flipped ? brand.bg0 : tok.color, fontWeight: flipped ? 800 : undefined }}
          >
            {tok.content.slice(localPreEnd, localHitEnd)}
          </span>,
        );
      }
      if (localHitEnd < tok.content.length) {
        afterNodes.push(
          <span key={`ap-${tIdx}`} style={{ color: tok.color }}>
            {tok.content.slice(localHitEnd)}
          </span>,
        );
      }
    }
  });

  return (
    <>
      {beforeNodes}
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
        <span style={{ position: 'relative' }}>{hitNodes}</span>
      </span>
      {afterNodes}
    </>
  );
}

export const CodeCard: React.FC<CodeCardProps> = ({
  code,
  lang,
  brand,
  title,
  highlightedLines,
  dimLineOpacity = DIM.textOpacity,
  marks = [],
  typingCaretLine,
  showCaret = false,
  caretBlinkOn = true,
  focused = false,
  focusRingProgress,
  fontSize = 22,
  headerFontSize,
  lineNumberFontSize,
  maxLines,
  condenseWrapper = false,
  compact = false,
  lineNumbers = true,
  scale = 1,
  opacity = 1,
  style,
}) => {
  const prepared = React.useMemo(
    () => prepareDisplayCode(code, maxLines, condenseWrapper),
    [code, maxLines, condenseWrapper],
  );
  const tokenLines = React.useMemo(
    () => highlightCodeLines(prepared.code, lang),
    [prepared.code, lang],
  );
  const hasLineHighlight = Boolean(highlightedLines && highlightedLines.size > 0);
  const lineHeight = Math.round(fontSize * (compact ? 1.32 : 1.45));
  const ringP = focusRingProgress ?? (focused ? 1 : 0);
  const isFocused = ringP > 0.05;

  const resolvedHeaderSize =
    headerFontSize ?? (fontSize >= 32 ? 34 : fontSize >= 24 ? 26 : 15);
  const resolvedBadgeSize =
    headerFontSize ?? (fontSize >= 32 ? 34 : fontSize >= 24 ? 26 : 14);
  const resolvedLineNumSize =
    lineNumberFontSize ?? (fontSize >= 32 ? 34 : fontSize >= 24 ? 26 : Math.max(13, fontSize - 4));
  const dotSize = resolvedHeaderSize >= 30 ? 14 : resolvedHeaderSize >= 22 ? 12 : 11;
  const numColW = Math.max(38, Math.round(resolvedLineNumSize * 1.5));

  return (
    <div
      style={{
        backgroundColor: '#0B1228',
        borderRadius: RADII.card,
        border: `2.5px solid ${isFocused ? brand.cyan : '#24325B'}`,
        boxShadow: isFocused ? cyanGlow(0.95 * ringP) : undefined,
        overflow: 'hidden',
        transform: `scale(${scale})`,
        opacity: clamp01(opacity),
        display: 'flex',
        flexDirection: 'column',
        ...style,
      }}
    >
      {/* Header strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: compact
            ? (resolvedHeaderSize >= 24 ? '10px 18px' : '8px 14px')
            : (resolvedHeaderSize >= 24 ? '14px 22px' : '12px 18px'),
          backgroundColor: brand.surface,
          borderBottom: '2px solid #1E294D',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span
            style={{
              width: dotSize,
              height: dotSize,
              borderRadius: 999,
              backgroundColor: '#2B3A66',
            }}
          />
          <span
            style={{
              width: dotSize,
              height: dotSize,
              borderRadius: 999,
              backgroundColor: '#2B3A66',
            }}
          />
          <span
            style={{
              width: dotSize,
              height: dotSize,
              borderRadius: 999,
              backgroundColor: '#2B3A66',
            }}
          />
          {title && (
            <span
              style={{
                marginLeft: 10,
                fontFamily: FONT_MONO,
                fontSize: resolvedHeaderSize,
                fontWeight: 600,
                color: brand.mute,
              }}
            >
              {title}
            </span>
          )}
        </div>
        <div
          style={{
            padding: resolvedBadgeSize >= 24 ? '4px 16px' : '3px 10px',
            borderRadius: 999,
            backgroundColor: hexToRgba(brand.cyan, 0.12),
            border: `1.5px solid ${hexToRgba(brand.cyan, 0.45)}`,
            fontFamily: FONT_MONO,
            fontSize: resolvedBadgeSize,
            fontWeight: 700,
            color: brand.cyan,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
          }}
        >
          {lang}
        </div>
      </div>

      {/* Code lines */}
      <div
        style={{
          padding: compact ? '12px 14px' : '16px 18px',
          fontFamily: FONT_MONO,
          fontSize,
          lineHeight: `${lineHeight}px`,
          color: brand.ink,
          display: 'flex',
          flexDirection: 'column',
          gap: compact ? 2 : 3,
        }}
      >
        {tokenLines.map((tokens, idx) => {
          const lineNum = prepared.startLineNumber + idx;
          const origNum = prepared.origLineNumbers[idx] ?? lineNum;
          const isHl = highlightedLines?.has(lineNum) ?? false;
          const lineOpacity = hasLineHighlight ? (isHl ? 1 : dimLineOpacity) : 1;
          const isTypingLine = showCaret && typingCaretLine === lineNum;
          const lineMarks = marks.filter(
            (m) =>
              m.lineNum === undefined ||
              m.lineNum === lineNum ||
              m.lineNum === origNum,
          );

          return (
            <div
              key={lineNum}
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '2px 10px',
                margin: '0 -10px',
                borderRadius: 8,
                backgroundColor: isHl ? hexToRgba(brand.cyan, 0.12) : 'transparent',
                borderLeft: isHl ? `3px solid ${brand.cyan}` : '3px solid transparent',
                opacity: lineOpacity,
                whiteSpace: 'pre',
              }}
            >
              {lineNumbers && (
                <span
                  style={{
                    width: numColW,
                    flexShrink: 0,
                    color: isHl ? brand.cyan : hexToRgba(brand.mute, 0.55),
                    fontSize: resolvedLineNumSize,
                    userSelect: 'none',
                  }}
                >
                  {lineNum}
                </span>
              )}
              <span style={{ minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {renderMarkedLineTokens(tokens, lineMarks, brand)}
                {isTypingLine && (
                  <span
                    style={{
                      display: 'inline-block',
                      width: fontSize >= 30 ? 3.5 : 2.5,
                      height: fontSize * 0.95,
                      backgroundColor: brand.cyan,
                      marginLeft: 3,
                      verticalAlign: 'middle',
                      opacity: caretBlinkOn ? 1 : 0,
                    }}
                  />
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
