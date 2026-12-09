import { interpolate, spring } from 'remotion';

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
  prompt?: string;
  title?: string;
  text?: string;
  sub?: string;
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
  scenes: Record<string, SceneDef>;
  chapters: Chapter[];
  lines: TimelineLine[];
}

export type DirectivePayload =
  | { type: 'type'; text: string }
  | { type: 'press'; key: string }
  | { type: 'highlight'; target: string }
  | { type: 'packet'; from: string; to: string; label?: string }
  | { type: 'arrow'; from: string; to: string; label?: string }
  | { type: 'lock'; target: string }
  | { type: 'badge'; text: string }
  | { type: 'code'; keyOrLang: string }
  | { type: 'fanout'; items: string[] }
  | { type: 'paint'; target: string }
  | { type: 'row'; cells: string[] }
  | { type: 'step'; text: string }
  | { type: 'label'; target: string; text: string; rawText: string }
  | { type: 'clear' };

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

const warnedUnknown = new Set<string>();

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

export function parseDirectiveString(
  raw: string,
  line: TimelineLine,
  k: number,
  n: number,
): ParsedDirective | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  let body = trimmed;
  let startS = line.start + (k * (line.end - line.start)) / Math.max(n, 1);

  const offsetMatch = trimmed.match(/\s*@(\d+(?:\.\d+)?)\s*$/);
  if (offsetMatch && offsetMatch[1] !== undefined) {
    const offset = Number(offsetMatch[1]);
    if (Number.isFinite(offset) && offset >= 0) {
      startS = line.start + offset;
      body = trimmed.slice(0, offsetMatch.index).trim();
    }
  }

  const lower = body.toLowerCase();
  let payload: DirectivePayload | null = null;

  if (lower === 'clear' || lower.startsWith('clear:')) {
    payload = { type: 'clear' };
  } else {
    const colonIdx = body.indexOf(':');
    if (colonIdx === -1) {
      if (!warnedUnknown.has(raw)) {
        warnedUnknown.add(raw);
        console.warn(`[timeline] Unknown directive ignored: "${raw}"`);
      }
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
      case 'highlight':
        if (arg) {
          payload = { type: 'highlight', target: arg };
        }
        break;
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
        if (cells.length > 0) {
          payload = { type: 'row', cells };
        }
        break;
      }
      case 'step':
        if (arg) {
          payload = { type: 'step', text: arg };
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
    if (!warnedUnknown.has(raw)) {
      warnedUnknown.add(raw);
      console.warn(`[timeline] Unknown or malformed directive ignored: "${raw}"`);
    }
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
    for (const line of seg.lines) {
      const list = Array.isArray(line.do) ? line.do : [];
      const n = list.length;
      for (let k = 0; k < n; k++) {
        const d = parseDirectiveString(list[k] ?? '', line, k, n);
        if (d) {
          parsed.push(d);
        }
      }
    }
    seg.directives = parsed.sort((a, b) => a.startS - b.startS);
  }

  return segments;
}

export interface DirectiveWindow {
  active: ParsedDirective[];
  clearedOpacity: number;
  clearedItems: ParsedDirective[];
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
    return { active: past, clearedOpacity: 0, clearedItems: [] };
  }

  const clearDirective = past[lastClearIdx]!;
  const elapsedFrames = (timeS - clearDirective.startS) * fps;
  const clearedOpacity = clamp01(1 - elapsedFrames / 8);
  return {
    active: past.slice(lastClearIdx + 1),
    clearedOpacity,
    clearedItems: clearedOpacity > 0 ? past.slice(0, lastClearIdx) : [],
  };
}

export function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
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
