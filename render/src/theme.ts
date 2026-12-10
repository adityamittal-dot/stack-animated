import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadJetBrainsMono } from '@remotion/google-fonts/JetBrainsMono';
import { createHighlighterCoreSync } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import type { LanguageRegistration, ThemeRegistration } from 'shiki/core';
import bashLang from 'shiki/langs/bash.mjs';
import cssLang from 'shiki/langs/css.mjs';
import goLang from 'shiki/langs/go.mjs';
import htmlLang from 'shiki/langs/html.mjs';
import httpLang from 'shiki/langs/http.mjs';
import jsLang from 'shiki/langs/javascript.mjs';
import jsonLang from 'shiki/langs/json.mjs';
import pythonLang from 'shiki/langs/python.mjs';
import rustLang from 'shiki/langs/rust.mjs';
import sqlLang from 'shiki/langs/sql.mjs';
import tsLang from 'shiki/langs/typescript.mjs';
import xmlLang from 'shiki/langs/xml.mjs';
import yamlLang from 'shiki/langs/yaml.mjs';

export interface BrandPalette {
  bg0: string;
  bg1: string;
  cyan: string;
  blue: string;
  violet: string;
  amber: string;
  ink: string;
  mute: string;
  red: string;
  surface: string;
  surfaceAlt: string;
  border: string;
}

export const DEFAULT_BRAND: BrandPalette = {
  bg0: '#070B18',
  bg1: '#121B3A',
  cyan: '#22D3EE',
  blue: '#3B82F6',
  violet: '#8B5CF6',
  amber: '#FBBF24',
  ink: '#E6EDF7',
  mute: '#8A97B4',
  red: '#EF4444',
  surface: '#0E1630',
  surfaceAlt: '#111C3B',
  border: '#2B3A66',
};

export type BrandInput = Partial<{
  bg0: string;
  bg1: string;
  cyan: string;
  blue: string;
  violet: string;
  amber: string;
  ink: string;
  mute: string;
}>;

export function resolveBrand(input?: BrandInput): BrandPalette {
  return {
    ...DEFAULT_BRAND,
    bg0: input?.bg0 ?? DEFAULT_BRAND.bg0,
    bg1: input?.bg1 ?? DEFAULT_BRAND.bg1,
    cyan: input?.cyan ?? DEFAULT_BRAND.cyan,
    blue: input?.blue ?? DEFAULT_BRAND.blue,
    violet: input?.violet ?? DEFAULT_BRAND.violet,
    amber: input?.amber ?? DEFAULT_BRAND.amber,
    ink: input?.ink ?? DEFAULT_BRAND.ink,
    mute: input?.mute ?? DEFAULT_BRAND.mute,
  };
}

const mono = loadJetBrainsMono('normal', {
  weights: ['400', '500', '600', '700', '800'],
  subsets: ['latin'],
});

const sans = loadInter('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

export const FONT_MONO = `${mono.fontFamily}, "JetBrains Mono", ui-monospace, monospace`;
export const FONT_SANS = `${sans.fontFamily}, "Inter", system-ui, sans-serif`;

export const RADII = {
  card: 18,
  inner: 12,
  pill: 999,
} as const;

export const STROKE = {
  normal: 2.5,
  thick: 3,
} as const;

/**
 * Solve cubic-bezier(x1, y1, x2, y2) at input progress t in [0, 1].
 */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const sampleX = (u: number) => ((1 - 3 * x2 + 3 * x1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u;
  const sampleDX = (u: number) => (3 * (1 - 3 * x2 + 3 * x1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;
  const sampleY = (u: number) => ((1 - 3 * y2 + 3 * y1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;

  return (t: number): number => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(u) - t;
      if (Math.abs(err) < 1e-5) break;
      const d = sampleDX(u);
      if (Math.abs(d) < 1e-6) break;
      u -= err / d;
    }
    if (u < 0 || u > 1) {
      let lo = 0;
      let hi = 1;
      u = t;
      for (let i = 0; i < 12; i++) {
        const x = sampleX(u);
        if (Math.abs(x - t) < 1e-5) break;
        if (t > x) lo = u;
        else hi = u;
        u = 0.5 * (lo + hi);
      }
    }
    return sampleY(u);
  };
}

export const EASE = {
  out: cubicBezier(0.22, 1, 0.36, 1),
  inOut: cubicBezier(0.65, 0, 0.35, 1),
  /** easeOutBack tuned to 1.08 overshoot (c1 = 1.5). */
  back: (t: number): number => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const c1 = 1.5;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
} as const;

export const DIM = {
  textOpacity: 0.35,
  decorativeOpacity: 0.2,
  desaturate: 0.15,
} as const;

export const FOCUS_RING = {
  strokeWidth: 2,
  glowPx: 16,
  glowOpacity: 0.6,
  scale: 1.04,
} as const;

export const MIN_LABEL = {
  longRatio: 0.03,
  shortRatio: 0.035,
  longFloorPx: 28,
  shortFloorPx: 34,
} as const;

export function focusGlow(intensity = 1): string {
  const a1 = (FOCUS_RING.glowOpacity * intensity).toFixed(2);
  const a2 = (0.3 * intensity).toFixed(2);
  return `0 0 ${FOCUS_RING.glowPx}px rgba(34, 211, 238, ${a1}), 0 0 6px rgba(34, 211, 238, ${a2})`;
}

export function cyanGlow(intensity = 1): string {
  const a1 = (0.38 * intensity).toFixed(2);
  const a2 = (0.22 * intensity).toFixed(2);
  return `0 0 28px rgba(34, 211, 238, ${a1}), 0 0 8px rgba(34, 211, 238, ${a2})`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean.charAt(0) + clean.charAt(0), 16);
    const g = parseInt(clean.charAt(1) + clean.charAt(1), 16);
    const b = parseInt(clean.charAt(2) + clean.charAt(2), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return hex;
}

const STACK_SHIKI_THEME: ThemeRegistration = {
  name: 'stack-animated-dark',
  type: 'dark',
  colors: {
    'editor.background': '#0B1228',
    'editor.foreground': '#E6EDF7',
  },
  tokenColors: [
    {
      scope: ['comment', 'punctuation.definition.comment'],
      settings: { foreground: '#6B7A99', fontStyle: 'italic' },
    },
    {
      scope: ['keyword', 'storage.type', 'storage.modifier', 'keyword.control'],
      settings: { foreground: '#8B5CF6' },
    },
    {
      scope: ['entity.name.tag', 'meta.tag.sgml.doctype', 'punctuation.definition.tag'],
      settings: { foreground: '#22D3EE' },
    },
    {
      scope: ['entity.other.attribute-name', 'variable.parameter', 'support.type.property-name'],
      settings: { foreground: '#3B82F6' },
    },
    {
      scope: ['string', 'string.quoted', 'constant.other.color'],
      settings: { foreground: '#FBBF24' },
    },
    {
      scope: ['constant.numeric', 'constant.language', 'constant.character'],
      settings: { foreground: '#67E8F9' },
    },
    {
      scope: ['entity.name.function', 'support.function', 'entity.name.type'],
      settings: { foreground: '#60A5FA' },
    },
    {
      scope: ['punctuation', 'meta.brace'],
      settings: { foreground: '#8A97B4' },
    },
  ],
};

const LANG_REGISTRATIONS: LanguageRegistration[] = [
  ...htmlLang,
  ...cssLang,
  ...jsLang,
  ...tsLang,
  ...pythonLang,
  ...sqlLang,
  ...bashLang,
  ...jsonLang,
  ...goLang,
  ...rustLang,
  ...yamlLang,
  ...httpLang,
  ...xmlLang,
];

const LANG_ALIASES: Record<string, string> = {
  html: 'html',
  htm: 'html',
  css: 'css',
  js: 'javascript',
  javascript: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  py: 'python',
  python: 'python',
  sql: 'sql',
  sh: 'bash',
  bash: 'bash',
  shell: 'bash',
  zsh: 'bash',
  json: 'json',
  go: 'go',
  golang: 'go',
  rs: 'rust',
  rust: 'rust',
  yml: 'yaml',
  yaml: 'yaml',
  http: 'http',
  xml: 'xml',
};

const highlighter = createHighlighterCoreSync({
  themes: [STACK_SHIKI_THEME],
  langs: LANG_REGISTRATIONS,
  engine: createJavaScriptRegexEngine(),
});

export interface CodeToken {
  content: string;
  color: string;
}

export function highlightCodeLines(source: string, lang: string): CodeToken[][] {
  const normalized = LANG_ALIASES[lang.trim().toLowerCase()] ?? '';
  if (!normalized) {
    return source.split('\n').map((line) => [{ content: line, color: DEFAULT_BRAND.ink }]);
  }
  try {
    const lines = highlighter.codeToTokensBase(source, {
      lang: normalized,
      theme: 'stack-animated-dark',
    });
    return lines.map((line) =>
      line.map((tok) => ({
        content: tok.content,
        color: tok.color ?? DEFAULT_BRAND.ink,
      })),
    );
  } catch {
    return source.split('\n').map((line) => [{ content: line, color: DEFAULT_BRAND.ink }]);
  }
}

export const DEFAULT_SNIPPETS: Record<string, { lang: string; code: string }> = {
  html: {
    lang: 'html',
    code: [
      '<!DOCTYPE html>',
      '<html>',
      '  <head>',
      '    <link rel="stylesheet" href="/app.css" />',
      '    <script src="/app.js"></script>',
      '  </head>',
      '  <body>',
      '    <h1>Example Domain</h1>',
      '    <img src="/hero.png" />',
      '  </body>',
      '</html>',
    ].join('\n'),
  },
  css: {
    lang: 'css',
    code: [
      'body {',
      '  background: #070B18;',
      '  color: #E6EDF7;',
      '  font-family: Inter, sans-serif;',
      '}',
    ].join('\n'),
  },
  js: {
    lang: 'javascript',
    code: [
      'const res = await fetch("/api/data");',
      'const payload = await res.json();',
      'renderView(payload);',
    ].join('\n'),
  },
  javascript: {
    lang: 'javascript',
    code: [
      'const res = await fetch("/api/data");',
      'const payload = await res.json();',
      'renderView(payload);',
    ].join('\n'),
  },
  ts: {
    lang: 'typescript',
    code: [
      'async function handle(req: Request): Promise<Response> {',
      '  const data = await db.query(req.url);',
      '  return Response.json(data);',
      '}',
    ].join('\n'),
  },
  typescript: {
    lang: 'typescript',
    code: [
      'async function handle(req: Request): Promise<Response> {',
      '  const data = await db.query(req.url);',
      '  return Response.json(data);',
      '}',
    ].join('\n'),
  },
  python: {
    lang: 'python',
    code: [
      'def lookup(cache, key):',
      '    if key in cache:',
      '        return cache[key]',
      '    return fetch_origin(key)',
    ].join('\n'),
  },
  py: {
    lang: 'python',
    code: [
      'def lookup(cache, key):',
      '    if key in cache:',
      '        return cache[key]',
      '    return fetch_origin(key)',
    ].join('\n'),
  },
  sql: {
    lang: 'sql',
    code: [
      'SELECT id, name, latency_ms',
      'FROM requests',
      'WHERE status = 200',
      'ORDER BY latency_ms ASC;',
    ].join('\n'),
  },
  json: {
    lang: 'json',
    code: [
      '{',
      '  "status": 200,',
      '  "protocol": "TLSv1.3",',
      '  "cached": true',
      '}',
    ].join('\n'),
  },
  http: {
    lang: 'http',
    code: [
      'GET / HTTP/1.1',
      'Host: example.com',
      'Accept: text/html',
    ].join('\n'),
  },
  bash: {
    lang: 'bash',
    code: [
      '$ dig +short example.com',
      '93.184.216.34',
    ].join('\n'),
  },
};
