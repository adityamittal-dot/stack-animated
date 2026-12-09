import React from 'react';
import {
  BrandPalette,
  FONT_MONO,
  RADII,
  cyanGlow,
  hexToRgba,
  highlightCodeLines,
} from '../theme';
import { clamp01 } from '../timeline';

interface CodeCardProps {
  code: string;
  lang: string;
  brand: BrandPalette;
  title?: string;
  highlightedLines?: Set<number>; // 1-indexed
  typingCaretLine?: number;
  showCaret?: boolean;
  caretBlinkOn?: boolean;
  focused?: boolean;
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
): { code: string; startLineNumber: number } {
  let rawLines = source.split('\n');
  let startLineNumber = 1;

  if (condenseWrapper && maxLines && rawLines.length > maxLines) {
    const trimmed = rawLines.filter((ln) => {
      const t = ln.trim().toLowerCase();
      return t !== '<!doctype html>' && t !== '<html>' && t !== '</html>';
    });
    if (trimmed.length > 0 && trimmed.length < rawLines.length) {
      // Dedent by minimum common leading spaces across non-empty lines
      const indents = trimmed
        .filter((l) => l.trim().length > 0)
        .map((l) => l.match(/^ */)?.[0].length ?? 0);
      const minIndent = indents.length > 0 ? Math.min(...indents) : 0;
      rawLines = trimmed.map((l) => l.slice(minIndent));
    }
  }

  if (maxLines && rawLines.length > maxLines) {
    rawLines = [...rawLines.slice(0, maxLines - 1), '  ...'];
  }

  return { code: rawLines.join('\n'), startLineNumber };
}

export const CodeCard: React.FC<CodeCardProps> = ({
  code,
  lang,
  brand,
  title,
  highlightedLines,
  typingCaretLine,
  showCaret = false,
  caretBlinkOn = true,
  focused = false,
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
        border: `2.5px solid ${focused ? brand.cyan : '#24325B'}`,
        boxShadow: focused ? cyanGlow(0.95) : undefined,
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
          padding: compact ? '12px 18px' : '18px 22px',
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
          const isHl = highlightedLines?.has(lineNum) ?? false;
          const lineOpacity = hasLineHighlight ? (isHl ? 1 : 0.45) : 1;
          const isTypingLine = showCaret && typingCaretLine === lineNum;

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
                {tokens.length === 0 ? ' ' : tokens.map((tok, tIdx) => (
                  <span key={tIdx} style={{ color: tok.color }}>
                    {tok.content}
                  </span>
                ))}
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
