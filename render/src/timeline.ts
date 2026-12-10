import { interpolate, spring } from 'remotion';
import { EASE } from './theme';

export interface BrandInput {
  bg0?: string;
  bg1?: string;
  cyan?: string;
  blue?: string;
  violet?: string;
  amber?: string;
  ink?: string;
  mute?: string;
}

export interface SceneDef {
  kind: string;
  url?: string;
  nodes?: string[];
  labels?: Record<string, string>;
  show_all?: boolean;
  actors?: string[];
  lang?: string;
  source?: string;
  code?: Record<string, string>;
  columns?: string[];
  rows?: string[][];
  steps?: string[];
  prompt?: string;
  title?: string;
  text?: string;
  sub?: string;
  transition?: string;
  [key: string]: unknown;
}

export interface Chapter {
  start: number;
  title: string;
}

export type WordTiming = [number, number, string];

export interface TimelineLine {
  i: number;
  start: number;
  end: number;
  text: string;
  words: WordTiming[];
  scene: string | null;
  do: string[];
  sfx?: string | string[] | null;
}

export interface Timeline {
  id: string;
  format: 'short' | 'long';
  fps: number;
  width: number;
  height: number;
  duration: number;
  frames: number;
  title: string;
  brand: BrandInput;
  hook_text?: string | null;
  end_text?: string | null;
  thumbnail?: { text?: string | null } | null;
  scenes: Record<string, SceneDef>;
  chapters: Chapter[];
  lines: TimelineLine[];
}

export type CardColor = 'cyan' | 'amber' | 'violet';

export type DirectivePayload =
  | { type: 'type'; text: string }
  | { type: 'press'; key: string }
  | { type: 'focus'; targets: string[]; isAll: boolean }
  | { type: 'zoom'; target: string; scale?: number; isOut: boolean }
  | { type: 'pan'; target: string }
  | { type: 'title'; text: string; isOff: boolean }
  | {
      type: 'card';
      text: string;
      sub?: string;
      color: CardColor;
      style?: 'beat';
    }
  | {
      type: 'count';
      from: number;
      to: number;
      unit: string;
      at?: string;
      fmt?: 'odometer';
      decimals: number;
      separator: ',' | ' ' | '';
    }
  | { type: 'strike'; target: string; replacement?: string }
  | {
      type: 'mark';
      target: string;
      lineNum?: number;
      token?: string;
      color: CardColor;
      hold: boolean;
    }
  | { type: 'packet'; from: string; to: string; label?: string }
  | { type: 'arrow'; from: string; to: string; label?: string }
  | { type: 'lock'; target: string }
  | { type: 'badge'; text: string }
  | { type: 'code'; keyOrLang: string }
  | { type: 'fanout'; items: string[] }
  | { type: 'paint'; target: string }
  | { type: 'row'; cells: string[]; raw: string }
  | { type: 'step'; text: string }
  | { type: 'label'; target: string; text: string; rawText: string }
  | { type: 'clear'; target?: string };

export interface ParsedDirective {
  id: string;
  raw: string;
  startS: number;
  lineIndex: number;
  lineEndS: number;
  payload: DirectivePayload;
}

export interface SceneSegment {
  index: number;
  sceneId: string | null;
  scene: SceneDef | null;
  startS: number;
  endS: number;
  lines: TimelineLine[];
  directives: ParsedDirective[];
}

const warnedMessages = new Set<string>();

function warnOnce(key: string, message: string): void {
  if (!warnedMessages.has(key)) {
    warnedMessages.add(key);
    console.warn(message);
  }
}

function stripQuotes(s: string): string {
  const t = s.trim();
  if (
    (t.startsWith('"') && t.endsWith('"')) ||
    (t.startsWith("'") && t.endsWith("'"))
  ) {
    return t.slice(1, -1);
  }
  return t;
}

export function normalizeWordToken(s: string): string {
  return stripQuotes(s)
    .toLowerCase()
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

function findWordOnset(words: WordTiming[] | undefined, token: string): number | null {
  if (!words || words.length === 0) {
    return null;
  }
  const want = normalizeWordToken(token);
  if (!want) {
    return null;
  }

  for (const [start, , rawWord] of words) {
    if (normalizeWordToken(rawWord) === want) {
      return start;
    }
  }
  // Secondary match: strip possessive "'s" / "’s" (e.g. "dot-com's" -> "dot-com")
  for (const [start, , rawWord] of words) {
    const cleaned = normalizeWordToken(rawWord.replace(/['’]s\b/gi, ''));
    if (cleaned === want) {
      return start;
    }
  }
  return null;
}

function parseLinkArgs(body: string): { from: string; to: string; label?: string } | null {
  const m = body.trim().match(/^(\S+)\s*(?:->|-->|→)\s*(\S+?)(?:\s+label=(.+))?$/);
  if (!m || !m[1] || !m[2]) {
    return null;
  }
  return {
    from: m[1].trim(),
    to: m[2].trim(),
    label: m[3] ? stripQuotes(m[3]) : undefined,
  };
}

/**
 * Extracts trailing/embedded key=value options (quoted or unquoted up to the next key= or flag)
 * and bare flags, returning the remaining positional text.
 */
function extractKeyValues(
  input: string,
  knownKeys: string[],
  knownFlags: string[] = [],
): { clean: string; values: Record<string, string>; flags: Set<string> } {
  const values: Record<string, string> = {};
  const flags = new Set<string>();
  let remaining = input.trim();

  // Extract trailing bare flags first (e.g. `hold`)
  for (const fl of knownFlags) {
    const flagRe = new RegExp(`(?:^|\\s)${fl}(?:\\s|$)`, 'i');
    if (flagRe.test(remaining)) {
      flags.add(fl.toLowerCase());
      remaining = remaining.replace(new RegExp(`\\s*\\b${fl}\\b\\s*`, 'gi'), ' ').trim();
    }
  }

  if (knownKeys.length === 0) {
    return { clean: stripQuotes(remaining), values, flags };
  }

  const keysAlt = knownKeys.join('|');
  // Match key="...", key='...', or unquoted key=... stopping before the next ` key=`
  const kvRegex = new RegExp(
    `(?:^|\\s)(${keysAlt})=(?:"([^"]*)"|'([^']*)'|([\\s\\S]*?))(?=\\s+(?:${keysAlt})=|$)`,
    'gi',
  );

  const cleanParts: string[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = kvRegex.exec(remaining)) !== null) {
    if (match.index > lastIdx) {
      cleanParts.push(remaining.slice(lastIdx, match.index));
    }
    const key = (match[1] ?? '').toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    values[key] = val.trim();
    lastIdx = kvRegex.lastIndex;
  }
  if (lastIdx < remaining.length) {
    cleanParts.push(remaining.slice(lastIdx));
  }

  const clean = stripQuotes(cleanParts.join(' ').replace(/\s+/g, ' ').trim());
  return { clean, values, flags };
}

function parseColor(raw: string | undefined, fallback: CardColor = 'cyan'): CardColor {
  const low = (raw ?? '').trim().toLowerCase();
  if (low === 'amber' || low === 'yellow') return 'amber';
  if (low === 'violet' || low === 'purple') return 'violet';
  if (low === 'cyan') return 'cyan';
  return fallback;
}

function countDecimals(numStr: string): number {
  const m = numStr.trim().match(/\.(\d+)/);
  return m?.[1] ? m[1].length : 0;
}

function parseNumberValue(numStr: string): number {
  const cleaned = numStr.replace(/[\s,]+/g, '');
  return Number(cleaned);
}

function parseCountArgs(arg: string): Extract<DirectivePayload, { type: 'count' }> | null {
  const { clean, values } = extractKeyValues(arg, ['at', 'fmt']);
  // Allow space thousands separators (`1 000 000`) by only consuming space+3-digits inside the number
  const numPat = '([+-]?\\d+(?:[.,]\\d+|(?:\\s\\d{3})+)*(?:\\.\\d+)?)';
  const m = clean.match(new RegExp(`^${numPat}\\s*(?:->|-->|→)\\s*${numPat}(?:\\s+(.+))?$`));
  if (!m || !m[1] || !m[2]) {
    return null;
  }
  const fromRaw = m[1].trim();
  const toRaw = m[2].trim();
  const unit = (m[3] ?? '').trim();

  const from = parseNumberValue(fromRaw);
  const to = parseNumberValue(toRaw);
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    return null;
  }

  const fmt = values.fmt?.toLowerCase() === 'odometer' ? 'odometer' : undefined;
  const decimals = fmt === 'odometer'
    ? 0
    : Math.max(countDecimals(fromRaw), countDecimals(toRaw));

  let separator: ',' | ' ' | '' = '';
  if (/\d\s\d{3}/.test(toRaw)) {
    separator = ' ';
  } else if (/\d,\d{3}/.test(toRaw)) {
    separator = ',';
  }

  return {
    type: 'count',
    from,
    to,
    unit,
    at: values.at || undefined,
    fmt,
    decimals,
    separator,
  };
}

export function parseRowChainItems(raw: string, cells: string[]): string[] {
  const source = raw.trim();
  if (/(?:->|-->|→)/.test(source)) {
    return source
      .split(/\s*(?:->|-->|→)\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return cells.map((c) => c.trim()).filter(Boolean);
}

export function parseDirectiveString(
  raw: string,
  line: TimelineLine,
  k: number,
  n: number,
  fps = 30,
  isSegmentStartLine = false,
): ParsedDirective | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  let body = trimmed;
  let startS = line.start + (k * (line.end - line.start)) / Math.max(n, 1);

  const wordMatch = trimmed.match(/\s*@word=("[^"]+"|'[^']+'|\S+)\s*$/i);
  if (wordMatch && wordMatch[1] !== undefined) {
    body = trimmed.slice(0, wordMatch.index).trim();
    const onset = findWordOnset(line.words, wordMatch[1]);
    if (onset !== null) {
      const leadS = onset - 3 / fps;
      startS = isSegmentStartLine && onset <= line.start + 0.02
        ? Math.max(line.start, leadS)
        : Math.max(0, leadS);
    } else {
      warnOnce(
        `word:${line.i}:${wordMatch[1]}`,
        `[timeline] @word=${wordMatch[1]} not matched in line ${line.i}; using even split`,
      );
    }
  } else {
    const offsetMatch = trimmed.match(/\s*@(\d+(?:\.\d+)?)\s*$/);
    if (offsetMatch && offsetMatch[1] !== undefined) {
      const offset = Number(offsetMatch[1]);
      if (Number.isFinite(offset) && offset >= 0) {
        startS = line.start + offset;
        body = trimmed.slice(0, offsetMatch.index).trim();
      }
    }
  }

  const lower = body.toLowerCase();
  let payload: DirectivePayload | null = null;

  if (lower === 'clear' || lower.startsWith('clear:')) {
    const target = body.includes(':') ? body.slice(body.indexOf(':') + 1).trim() : undefined;
    payload = { type: 'clear', target: target || undefined };
  } else {
    const colonIdx = body.indexOf(':');
    if (colonIdx === -1) {
      warnOnce(`unknown:${raw}`, `[timeline] Unknown directive ignored: "${raw}"`);
      return null;
    }
    const cmd = body.slice(0, colonIdx).trim().toLowerCase();
    const arg = body.slice(colonIdx + 1).trim();

    switch (cmd) {
      case 'type':
        payload = { type: 'type', text: arg };
        break;
      case 'press':
        payload = { type: 'press', key: (arg || 'enter').toLowerCase() };
        break;
      case 'focus':
      case 'highlight': {
        const tokens = arg
          .split(/[\s,]+/)
          .map((t) => t.trim())
          .filter(Boolean);
        if (tokens.length > 0) {
          const isAll =
            tokens.length === 1 &&
            /^(all|none|clear|off)$/i.test(tokens[0]!);
          payload = { type: 'focus', targets: isAll ? [] : tokens, isAll };
        }
        break;
      }
      case 'zoom': {
        if (/^out$/i.test(arg)) {
          payload = { type: 'zoom', target: 'out', isOut: true };
        } else {
          const scaleMatch = arg.match(/^(.*?)\s+x(\d+(?:\.\d+)?)\s*$/i);
          if (scaleMatch && scaleMatch[1]) {
            payload = {
              type: 'zoom',
              target: scaleMatch[1].trim(),
              scale: Number(scaleMatch[2]),
              isOut: false,
            };
          } else if (arg) {
            payload = { type: 'zoom', target: arg, isOut: false };
          }
        }
        break;
      }
      case 'pan':
        if (arg) {
          payload = { type: 'pan', target: arg };
        }
        break;
      case 'title': {
        const isOff = /^(off|none|clear)$/i.test(arg);
        if (arg) {
          payload = { type: 'title', text: isOff ? '' : stripQuotes(arg), isOff };
        }
        break;
      }
      case 'card': {
        const { clean, values } = extractKeyValues(arg, ['sub', 'color', 'style']);
        if (clean) {
          const words = clean.split(/\s+/).filter(Boolean);
          if (words.length > 4) {
            warnOnce(
              `card-words:${clean}`,
              `[timeline] card text has ${words.length} words (max 4 recommended): "${clean}"`,
            );
          }
          payload = {
            type: 'card',
            text: clean,
            sub: values.sub || undefined,
            color: parseColor(values.color, 'cyan'),
            style: values.style?.toLowerCase() === 'beat' ? 'beat' : undefined,
          };
        }
        break;
      }
      case 'count': {
        const parsed = parseCountArgs(arg);
        if (parsed) {
          payload = parsed;
        }
        break;
      }
      case 'strike': {
        const swap = arg.match(/^(.+?)\s*(?:->|-->|→)\s*(.+)$/);
        if (swap && swap[1] && swap[2]) {
          payload = {
            type: 'strike',
            target: stripQuotes(swap[1]),
            replacement: stripQuotes(swap[2]),
          };
        } else if (arg) {
          payload = { type: 'strike', target: stripQuotes(arg) };
        }
        break;
      }
      case 'mark': {
        const { clean, values, flags } = extractKeyValues(arg, ['color'], ['hold']);
        if (clean) {
          const codeTok = clean.match(/^L(\d+):([\s\S]+)$/i);
          if (codeTok && codeTok[1] && codeTok[2]) {
            payload = {
              type: 'mark',
              target: clean,
              lineNum: Number(codeTok[1]),
              token: codeTok[2].trim(),
              color: parseColor(values.color, 'amber'),
              hold: flags.has('hold'),
            };
          } else {
            payload = {
              type: 'mark',
              target: clean,
              color: parseColor(values.color, 'amber'),
              hold: flags.has('hold'),
            };
          }
        }
        break;
      }
      case 'packet': {
        const link = parseLinkArgs(arg);
        if (link) {
          payload = { type: 'packet', ...link };
        }
        break;
      }
      case 'arrow': {
        const link = parseLinkArgs(arg);
        if (link) {
          payload = { type: 'arrow', ...link };
        }
        break;
      }
      case 'lock':
        payload = { type: 'lock', target: arg || 'connection' };
        break;
      case 'badge':
        if (arg) {
          payload = { type: 'badge', text: stripQuotes(arg) };
        }
        break;
      case 'code':
        if (arg) {
          payload = { type: 'code', keyOrLang: arg };
        }
        break;
      case 'fanout': {
        const items = arg
          .split(/[\s,]+/)
          .map((item) => item.trim())
          .filter(Boolean);
        if (items.length > 0) {
          payload = { type: 'fanout', items };
        }
        break;
      }
      case 'paint':
        payload = { type: 'paint', target: arg || 'page' };
        break;
      case 'row': {
        const cells = arg.split('|').map((c) => c.trim());
        if (cells.length > 0 && arg) {
          payload = { type: 'row', cells, raw: arg };
        }
        break;
      }
      case 'step':
        if (arg) {
          payload = { type: 'step', text: stripQuotes(arg) };
        }
        break;
      case 'label': {
        const parts = arg.match(/^(\S+)(?:\s+([\s\S]+))?$/);
        if (parts && parts[1]) {
          payload = {
            type: 'label',
            target: parts[1],
            text: (parts[2] ?? '').trim(),
            rawText: arg,
          };
        }
        break;
      }
      default:
        break;
    }
  }

  if (!payload) {
    warnOnce(
      `malformed:${raw}`,
      `[timeline] Unknown or malformed directive ignored: "${raw}"`,
    );
    return null;
  }

  return {
    id: `L${line.i}-D${k}`,
    raw,
    startS,
    lineIndex: line.i,
    lineEndS: line.end,
    payload,
  };
}

export function buildSceneSegments(timeline: Timeline): SceneSegment[] {
  const lines = timeline.lines ?? [];
  if (lines.length === 0) {
    return [];
  }
  const fps = typeof timeline.fps === 'number' && timeline.fps > 0 ? timeline.fps : 30;

  const segments: SceneSegment[] = [];
  for (const line of lines) {
    const prev = segments[segments.length - 1];
    const sceneId = line.scene ?? null;
    if (!prev || prev.sceneId !== sceneId) {
      const scene = sceneId && timeline.scenes ? (timeline.scenes[sceneId] ?? null) : null;
      segments.push({
        index: segments.length,
        sceneId,
        scene,
        startS: line.start,
        endS: line.end,
        lines: [line],
        directives: [],
      });
    } else {
      prev.endS = Math.max(prev.endS, line.end);
      prev.lines.push(line);
    }
  }

  const last = segments[segments.length - 1];
  if (last && timeline.duration > last.endS) {
    last.endS = timeline.duration;
  }

  for (const seg of segments) {
    const parsed: ParsedDirective[] = [];
    for (let li = 0; li < seg.lines.length; li++) {
      const line = seg.lines[li]!;
      const list = Array.isArray(line.do) ? line.do : [];
      const n = list.length;
      for (let k = 0; k < n; k++) {
        const d = parseDirectiveString(list[k] ?? '', line, k, n, fps, li === 0);
        if (d) {
          parsed.push(d);
        }
      }
    }
    seg.directives = parsed.sort((a, b) => a.startS - b.startS);
  }

  return segments;
}

function isSceneRebuildDirective(p: DirectivePayload, sceneKind?: string): boolean {
  switch (p.type) {
    case 'type':
    case 'packet':
    case 'arrow':
    case 'code':
    case 'paint':
    case 'fanout':
    case 'lock':
      return true;
    case 'row':
      return sceneKind?.toLowerCase() === 'table';
    case 'step':
      return sceneKind?.toLowerCase() === 'steps';
    default:
      return false;
  }
}

export interface DirectiveWindow {
  active: ParsedDirective[];
  clearedOpacity: number;
  clearedItems: ParsedDirective[];
  stageCleared: boolean;
  clearedFadeAlpha: number;
}

export function evaluateDirectivesAt(
  segment: SceneSegment,
  timeS: number,
  fps: number,
): DirectiveWindow {
  const past = segment.directives.filter((d) => d.startS <= timeS);
  let lastClearIdx = -1;
  for (let i = past.length - 1; i >= 0; i--) {
    if (past[i]?.payload.type === 'clear') {
      lastClearIdx = i;
      break;
    }
  }

  if (lastClearIdx === -1) {
    return {
      active: past,
      clearedOpacity: 0,
      clearedItems: [],
      stageCleared: false,
      clearedFadeAlpha: 1,
    };
  }

  const clearDirective = past[lastClearIdx]!;
  const isMidSegmentClear = clearDirective.startS > segment.startS + 0.05;
  const elapsedFrames = (timeS - clearDirective.startS) * fps;
  const clearedOpacity = isMidSegmentClear ? clamp01(1 - elapsedFrames / 8) : 0;
  const active = past.slice(lastClearIdx + 1);
  const hasRebuilt = active.some((d) =>
    isSceneRebuildDirective(d.payload, segment.scene?.kind),
  );
  const stageCleared = isMidSegmentClear && !hasRebuilt;
  const clearedFadeAlpha = stageCleared ? clearedOpacity : 1;

  return {
    active,
    clearedOpacity,
    clearedItems: isMidSegmentClear && clearedOpacity > 0 ? past.slice(0, lastClearIdx) : [],
    stageCleared,
    clearedFadeAlpha,
  };
}

export function checkTimelinePacing(timeline: Timeline): void {
  const segments = buildSceneSegments(timeline);
  const isShort = timeline.format === 'short';
  const hardMax = isShort ? 3.5 : 6.0;
  const targetAvg = isShort ? 2.0 : 4.0;
  const changeTimes: number[] = [];

  for (const seg of segments) {
    if (seg.index > 0) {
      changeTimes.push(seg.startS);
    }
    for (const d of seg.directives) {
      changeTimes.push(d.startS);
    }
  }

  const sorted = [...changeTimes].sort((a, b) => a - b);
  const firstDirective = segments[0]?.directives[0]?.startS;
  if (firstDirective === undefined || firstDirective > 1.0) {
    warnOnce(
      `pace-first:${timeline.id}`,
      `[pacing] ${timeline.id}: first change at ${(firstDirective ?? timeline.duration).toFixed(2)}s (> 1.0s target)`,
    );
  }

  const points = [0, ...sorted, timeline.duration];
  let maxGap = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const gap = b - a;
    if (gap > maxGap) maxGap = gap;
    if (gap > hardMax && (isShort || a < 60)) {
      warnOnce(
        `pace-gap:${timeline.id}:${a.toFixed(1)}`,
        `[pacing] ${timeline.id}: gap ${gap.toFixed(2)}s at ${a.toFixed(1)}s exceeds hard max ${hardMax}s`,
      );
    }
  }
  const avg = timeline.duration / Math.max(1, sorted.length);
  if (avg > targetAvg) {
    warnOnce(
      `pace-avg:${timeline.id}`,
      `[pacing] ${timeline.id}: average change interval ${avg.toFixed(2)}s > ${targetAvg}s`,
    );
  }
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function easeInOutCubic(t: number): number {
  return EASE.inOut(clamp01(t));
}

export function enterSpring(frame: number, startFrame: number, fps: number): number {
  if (frame < startFrame) {
    return 0;
  }
  return spring({
    frame: frame - startFrame,
    fps,
    config: { damping: 200, stiffness: 220, mass: 0.9 },
    durationInFrames: 14,
  });
}

export function enterSpringFast(frame: number, startFrame: number, fps: number): number {
  if (frame < startFrame) {
    return 0;
  }
  return spring({
    frame: frame - startFrame,
    fps,
    config: { damping: 200, stiffness: 320, mass: 0.6 },
    durationInFrames: 6,
  });
}

export function fadeOutAlpha(
  frame: number,
  endFrame: number,
  fadeFrames = 8,
): number {
  return interpolate(frame, [endFrame - fadeFrames, endFrame], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
}

export function typedSubstring(
  text: string,
  timeS: number,
  startS: number,
  charsPerSec = 18,
): { visible: string; done: boolean } {
  const elapsed = Math.max(0, timeS - startS);
  const count = Math.min(text.length, Math.floor(elapsed * charsPerSec));
  return {
    visible: text.slice(0, count),
    done: count >= text.length,
  };
}
