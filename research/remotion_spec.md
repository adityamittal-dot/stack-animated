# Task: build the Remotion renderer for Stack Animated (render/)

Work ONLY inside /home/aditya/stack-animated/render (create it). Do not edit other files, do not git commit, and do
not install anything globally. When done, print a short summary of the files and the test results.

## Context
Stack Animated is a faceless YouTube channel of animated explainers on how software works. A Python pipeline
(pipeline.py, already written) makes the narration and writes `output/<id>/timeline.json`, then calls
`bash render/render.sh <abs timeline.json> <abs out.mp4>`, which must render the SILENT picture track (the
pipeline muxes the audio itself). For long videos, render.sh must also write `thumbnail.jpg` next to out.mp4.

A real timeline to test with: /home/aditya/stack-animated/output/2026-12-16-S1/timeline.json (a 59.6 s Short,
1080x1920). Its script is /home/aditya/stack-animated/examples/2026-12-16-S1.json. Read both first.

## Stack
- Remotion 4.0.549 exactly (remotion, @remotion/cli, @remotion/google-fonts, @remotion/shapes if useful; all pinned
  to 4.0.549), React 19, TypeScript, `shiki` for code highlighting. npm, a package-lock.json, and `"type": "module"`
  only if it works with the Remotion CLI.
- Fonts: JetBrains Mono (labels, code, captions) and Inter (body) via @remotion/google-fonts.
- Composition "Main": calculateMetadata reads the props (the timeline) and sets width, height, fps and
  durationInFrames (= timeline.frames). Composition "Thumbnail": a 1280x720 still.
- render.sh: `npx remotion render src/index.ts Main "$2" --props="$1" --codec=h264 --crf=18 --muted
  --concurrency=<cores>`. For long timelines, also `npx remotion still src/index.ts Thumbnail <dir>/thumbnail.jpg
  --props="$1"`. It runs from any cwd (cd to the script's directory first) and fails loudly.
- Must run headless on GitHub Actions ubuntu-24.04 (4 cores) and on this Arch Linux machine.
- Fully deterministic: no Math.random or Date; use remotion's random(seed).

## timeline.json (input, exact shape)
```
{ id, format: "short"|"long", fps: 30, width, height, duration (s), frames, title,
  brand: {bg0,bg1,cyan,blue,violet,amber,ink,mute},
  hook_text?: string, end_text?: string,
  scenes: { <sceneId>: { kind: string, ...params } },
  chapters: [{start (s), title}],
  lines: [{ i, start, end (s), text, words: [[start, end, word]...] (absolute s), scene: sceneId|null,
            do: [directive strings], sfx }] }
```

## Visual identity (follow exactly)
- Background bg0 #070B18 with a soft radial glow of bg1 #121B3A behind the active content and a faint dot grid
  (ink at ~4% opacity, 48 px spacing). Text ink #E6EDF7, secondary mute #8A97B4. Accents: cyan #22D3EE (primary,
  active/focus), blue #3B82F6, violet #8B5CF6, amber #FBBF24 (warnings, cache, callouts). Red only for errors.
- Flat 2D vector, rounded rectangles (radius 16-20), 2-3 px strokes, no gradients except the background glow, no
  drop shadows except a soft cyan glow on the focused element. Labels in JetBrains Mono.
- Good tech explainers almost never hard-cut. A scene BUILDS UP: elements
  enter one by one as the narrator names them, stay on screen, and the focus moves (highlight, dim the rest).
  Copy that.

## Motion rules
- Entrances: spring (damping ~200, ~12-15 frames) scale 0.9 -> 1 plus fade. Exits: 8-frame fade.
- Packets/messages: a small rounded pill with a label travels along a path between nodes over ~0.6-1.0 s with
  ease-in-out; a faint trail; the arrow/path draws itself first if not already drawn.
- Focus: the element being talked about gets a cyan outline glow; others dim to ~45% opacity when a directive asks.
- Scene change (when line.scene changes): 10-frame crossfade with a slight 40 px slide. Within a scene, never cut.
- Subtle camera: the whole scene may scale 1.0 -> 1.03 slowly over a long scene; no shaky or fast zooms.

## Directives (line.do)
Each line has a list of directives. Directive k of n starts at
`line.start + k * (line.end - line.start) / max(n,1)` unless it ends with `@<seconds>` (offset from line start).
Directives are additive: state persists for the rest of the scene. Parse robustly; unknown directives log a
warning and are ignored (never crash). Grammar (implement all):
- `type: <text>`: type text into the current browser's URL bar or the terminal, ~18 chars/s with a caret.
- `press: enter`: brief key-press flash on the input.
- `highlight: <element id>`: cyan focus glow on that element, dim others.
- `packet: <a> -> <b> [label=<text>]`: a message pill travels from node a to node b.
- `arrow: <a> -> <b> label=<text>`: in a sequence scene, a labeled horizontal arrow appears at the next row.
- `lock: <target>`: a padlock icon appears on the connection/target, cyan.
- `badge: <text>`: a pill badge pops in near the top of the scene (amber).
- `code: <lang or snippet key>`: a code card appears with highlighted code (shiki, a dark theme adapted to the brand).
  If the scene defines `code: {<key>: "<source>"}`, use it; otherwise show a short generic snippet for that language.
- `fanout: <a b c>`: several small labeled pills fan out from the browser/node (one per token), staggered.
- `paint: page`: the browser viewport fills in with a stylised page (header bar, text lines, image block) top-down.
- `row: <col1 | col2 | ...>`: in a table scene, add a row.
- `step: <text>`: in a list/steps scene, add a numbered step.
- `label: <element> <text>`: put/replace a caption under an element.
- `clear`: remove everything in the current scene.

## Scene kinds (scenes[id].kind) — layout must work in BOTH 1080x1920 and 1920x1080
- `browser` {url}: a browser window (tab strip, URL bar showing `url`, viewport). Elements: `url`, `viewport`.
- `network` {nodes: [ids], labels?: {id: text}}: nodes laid out left->right (16:9) or top->bottom/zig-zag (9:16)
  as rounded boxes with icons chosen by id keywords (browser/client -> window icon, server -> rack, resolver/dns ->
  globe, db/database -> cylinder, cache -> lightning, root/com/ns -> server variants, lb -> split arrows,
  user -> person). Nodes appear when first referenced by a directive OR all at scene start if `show_all: true`.
- `sequence` {actors: [ids]}: two or more vertical lifelines with headers; `arrow` directives add rows downward.
- `code` {lang, source}: a full code card; `highlight: L3` highlights line 3; `type: <text>` types new lines.
- `table` {columns: [...]}: a database table; `row:` adds rows; `highlight: row2` focuses a row.
- `terminal` {prompt}: a terminal window; `type:` types commands; `label:` prints output lines.
- `steps` {title}: a numbered list that builds with `step:` directives.
- `title` {text, sub}: big title card (used for chapter openers in long videos).
- unknown kind: render an empty scene plus the line text in mute color.

## Captions and overlays
- Short (9:16): word-level captions from line.words, max 3 words per chunk, centered at ~72% height, JetBrains Mono
  Bold ~64 px, ink with a dark outline; the active word in cyan. Keep the diagram area in the top ~62%.
- hook_text: big two-line headline at the top during the first 2.6 s (Short only), pops in.
- end_text: during the last 3 s, a pill "Next: ..." at the bottom-center.
- Long (16:9): no burned captions (YouTube captions are uploaded separately). At each chapter start, a small
  chapter lower-third (mono, cyan bar) for 2.5 s.
- Always: tiny "STACK ANIMATED" wordmark, mute color, 40% opacity, top-left corner (16:9) or top-center (9:16).

## Thumbnail composition (1280x720)
bg0 background with the glow, the video's main scene drawn large on the right 55% (for the test, a network diagram
from the first network scene), and 2-4 huge words from the title on the left in JetBrains Mono ExtraBold,
one word in cyan. Use `thumbnail.text` from the script, or the title if it is missing. The text is sized to fit its column.

## Code quality
- src/ split into: index.ts, Root.tsx, Main.tsx, timeline.ts (types + directive parser + timing helpers),
  theme.ts, scenes/*.tsx, components/*.tsx (Node, Packet, Arrow, Browser, CodeCard, Captions, Lifeline, Pill ...).
- Strict TypeScript; `npx tsc --noEmit` must pass.

## Tests you must run and report
1. `npx tsc --noEmit` passes.
2. `bash render.sh /home/aditya/stack-animated/output/2026-12-16-S1/timeline.json ~/stack-animated-research/remotion-test/S1.mp4`
   succeeds; report the render time and output duration (ffprobe).
3. Render stills at frames 30, 300, 700, 900, 1300, 1700 with `npx remotion still` into the same folder, LOOK at
   each with read_file, and fix anything ugly, overlapping, off-screen or empty. Iterate until they look like a
   polished, professional explainer frame.
4. Make a 16:9 copy of the timeline (format long, 1920x1080, add a chapters entry at 0 "Intro") in the test folder,
   render 2 stills and the thumbnail, and check the layout.

---

## Kit v3 Extensions (implemented)

### Shared Constants & Timing (`theme.ts`, `timeline.ts`)
- **Easing**: `EASE.out` (`cubic-bezier(0.22, 1, 0.36, 1)`), `EASE.inOut` (`cubic-bezier(0.65, 0, 0.35, 1)`), `EASE.back` (`easeOutBack`, 1.08 overshoot).
- **Focus & Dimming**: `DIM` (`0.35` text-bearing opacity, `0.20` decorative opacity, `0.15` desaturation on non-focused vectors); `FOCUS_RING` (`2 px` cyan border, `16 px` glow at 60% opacity, `scale 1.04`).
- **Minimum Label Floor**: `MIN_LABEL` (`3.0%` frame height in 16:9, `3.5%` target in 9:16 with `34 px` minimum floor for secondary chips/badges).
- **`@word=<token>` timing suffix**: Anchors directive start to the first matching spoken token in `line.words` (case-insensitive, stripping outer punctuation and `'s`), leading the audio onset by 3 frames (`onset - 3 / fps`). Falls back to even-split timing and warns if no word matches. Existing `@<seconds>` suffix unchanged.

### New & Extended Directives
- **Universal scene base layout**: Every scene kind renders its declared nodes/actors/shell at idle opacity within 6 frames of scene start.
- **`zoom: <element> [x<scale>]` / `zoom: out`**: Virtual `<Camera>` stage wrapper interpolates `{cx, cy, scale}` using `EASE.inOut` over 24 frames (36 frames for `scale > 2.0`, 20 frames when re-targeting while zoomed or zooming out). Default target scale fits element to 62% viewport width (16:9) or 78% (9:16), clamped to `[1.25, 2.6]`. Auto-restores 12 frames before scene crossfade; un-focused elements dim to `DIM`.
- **`pan: <element>`**: Camera translation only (`scale` unchanged) over 20 frames `EASE.inOut`.
- **`focus: <element...>` / `focus: all` (and `highlight:` alias)**: Multi-target focus. Non-focused items dim to `DIM` over 10 frames `EASE.out`; focused items get `FOCUS_RING` + `scale 1.04` over 12 frames. `focus: all` (or `none`/`clear`/`off`) restores in 10 frames. In `browser` scenes, `focus: browser` focuses the full browser frame without dimming URL/viewport.
- **`title: <text>` / `title: off` (and `step:` outside `steps` scenes)**: Persistent topic title bar (`TitleBar`). 16:9 top-left (`x=4%`, `y=4.5%`), 9:16 top-center under the wordmark. Supports `*word*` cyan accent and `N. <text>` amber list numbering; draws a 2 px cyan underline over 14 frames and swaps titles with a 10-frame cross-slide overlap. Falls back to active `chapters[].title` if no explicit title is set.
- **`card: <text> [sub=<text>] [color=cyan|amber|violet] [style=beat]`**: Centered keyword card (`0.85 -> 1.0` `EASE.back` over 10 frames + 6-frame fade; holds until line end or 36 frames min, then 8-frame fade out). `style=beat` drops stage background to 0.15 opacity for 24-36 frames with 4-frame entry and 14% height text.
- **`count: <from> -> <to> <unit> [at=<element>] [fmt=odometer]`**: Tabular-nums counter tween (30 frames Shorts, 45 frames Longs, `EASE.out`), preserving thousands separators (`,` or space) and decimals, unit at 60% size in mute, ending with a 6-frame `1.0 -> 1.06 -> 1.0` amber lock pulse. `fmt=odometer` rolls integer digits vertically over 20 frames staggered 3 frames right-to-left.
- **`strike: <element> [-> <text>]`**: Draws a 3 px error-red line left-to-right across the target over 10 frames, dims the target to `0.4` over the next 8 frames, and optionally cross-swaps to replacement `<text>`.
- **`mark: <token or element> [color=amber|cyan|violet] [hold]`**: Amber (85% opacity) highlighter wipe (`0 -> 100%` width over 9 frames) behind matching text, flipping text color to `bg0` for contrast, and fading out over 8 frames at line end unless `hold` is set. Supports `L<n>:<token>` inside `CodeCard`.
- **Cross-scene `row:`, `label:`, `badge:`, and `clear: stage`**:
  - `row: a -> b -> c` outside `table` scenes renders a staggered (4 frames/chip) horizontal pill chain in the lower diagram area, replacing any previous chain.
  - `label: <text>` renders as a muted caption chip under the diagram (unless `<target>` matches a node/actor ID in `network`/`sequence`, or stdout in `terminal`), replacing any previous label.
  - `badge:` always displays across all scene kinds; when > 2 badges are active, the oldest fades out over 8 frames.
  - `clear: stage` works across all scene kinds: at scene start it resets initial state cleanly; mid-scene it fades pre-clear visuals out over 8 frames and clears the base stage until rebuilt.
- **Network label collision & fade (`NetworkScene`)**: Edge labels offset perpendicular along edge normals; finished packet labels fade out after arrival/replacement; 2D AABB collision pass nudges visible edge/packet labels along edge normals away from node boxes and sibling labels.
- **Short 9:16 frame budget & caption pop**: Wordmark + `TitleBar` at top (`y < 178`), diagram stage spans `y ≈ 178..1278`, Short captions sit at `72%` (`y ≈ 1382`) with `1.15 -> 1.0` 5-frame chunk entry pop, `EndPill` sits above `y = 1632`, and bottom 15% (`y > 1632`) remains empty.

### Lint & Pacing Validation (`validate_script.py` & `checkTimelinePacing`)
- `validate_script.py` parses directives and computes visual-change cadence using `output/<id>/timeline.json` when matching, or WPM estimation (~200 wpm Shorts, ~170 wpm Longs) when no timeline exists.
- Enforces: first visual change `<= 1.0 s`, hard max gap (`3.5 s` Short anywhere; `6.0 s` Long in first 60 s, warn after), target avg gap (`<= 2.0 s` Short, `<= 4.0 s` Long), card spacing (`>= 4 s` Short / `>= 20 s` Long) + `<= 4` words warning, zoom spacing (`>= 3 s` Short / `>= 6 s` Long), and `count:` target matching a spoken digit or number word in `line.text`.

### Known limits (seen in real renders, 2026-12-10)
- What fits on screen: 5 steps in a `steps` scene (4 with a `label:`), 6 table rows, about 15 lines in a `code` scene. Use
  `clear: stage` or a second scene for more.
- `strike:` on a code line or a table row is drawn in the wrong place. Use `highlight:` there; `strike:` is fine on nodes and actors.
- `lock:` draws a "TLS ENCRYPTED" band in a sequence scene: use it only for encryption.
- `clear: stage` on the first line of a scene also removes the first step.
- `zoom:` on a corner node of a network scene can leave the stage empty: use `focus:`. Zoom out before another element is discussed.
- `step:` and `title:` texts need no number of their own: steps are numbered, and chapters have their own counter.
- A table without rows shows "waiting for rows...": add the first row on the first line of the scene.
- `end_text` promises a next video: use it only if that video exists.
- (2026-12-14, Short renders) A centred `card:` covers a sequence or network diagram behind it: in a busy scene use `label:` or
  `mark:` instead, or `clear: stage` first. More than 2 `badge:`s at once wrap onto a second row and overlap the stage.
- A bottom `label:` stays until replaced: when the narration moves to the next step, replace or clear it, or it contradicts the voice.
- When the narration and `title:` move to a new part, move `focus:` too; a focus left on the old element looks wrong.
- Leave no line without a visual change for more than ~5 s in a long (a `badge:` alone does not count as a change).
