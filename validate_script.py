"""Gate every script before it renders (render.yml moves a failing one to scripts/rejected/ with the log).

Usage: python validate_script.py scripts/backlog/<id>.json [...]

Includes Kit v3 visual-change-rate lint, card/zoom limits,
@word= validation, and count-target fact checking.
"""
import json
import os
import re
import sys

import music
import mix

REPO_DIR = os.path.dirname(os.path.abspath(__file__))
DELIVERY_MODES = {
    "normal": (1.0, 0.18),
    "punch": (1.04, 0.10),
    "reveal": (0.95, 0.45),
    "aside": (1.06, 0.10),
    "slow": (0.92, 0.35),
}
DELIVERY = set(DELIVERY_MODES.keys())
ID_RE = re.compile(r"^\d{4}-\d{2}-\d{2}-(L|Ls\d|S\d)$")
REQUIRED = ["id", "format", "title", "topic", "description", "tags", "playlist", "music_mood", "sources", "lines"]

CHANGE_VERBS = {
    "type", "press", "focus", "highlight", "zoom", "pan", "title", "card",
    "count", "strike", "mark", "packet", "arrow", "lock", "badge", "code",
    "fanout", "paint", "row", "step", "label", "clear", "chip", "x", "check",
    "replace", "sweep", "roadmap", "tick", "list", "park", "unpark", "inset",
    "ghost", "commit", "source", "parts", "part", "strip", "cell",
}
IDLE_VERBS = {"flow", "ambient", "tilt"}

UNITS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
    "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19,
}
TENS = {
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50,
    "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
}
SCALES = {
    "hundred": 100, "thousand": 1000, "million": 1_000_000,
    "billion": 1_000_000_000, "trillion": 1_000_000_000_000,
}


def normalize_word(w):
    return re.sub(r"^[^a-z0-9]+|[^a-z0-9]+$", "", w.strip().strip("\"'").lower())


def extract_numbers_from_text(text):
    """Extract numeric values from both digits and English number words in text."""
    nums = set()
    # Digit literals (e.g. 200, 1,000, 1.3, 4.5)
    for m in re.finditer(r"(?<![A-Za-z0-9.])(\d+(?:,\d{3})*(?:\.\d+)?)(?![A-Za-z0-9.])", text):
        try:
            nums.add(float(m.group(1).replace(",", "")))
        except ValueError:
            pass

    # Word numbers (including hyphenated like "three-way", "twenty-one")
    tokens = [re.sub(r"^[^a-z]+|[^a-z]+$", "", tok.lower()) for tok in re.split(r"[\s\-]+", text)]
    current = 0
    total = 0
    in_num = False

    def flush():
        nonlocal current, total, in_num
        if in_num:
            nums.add(float(total + current))
        current = 0
        total = 0
        in_num = False

    for tok in tokens:
        if not tok:
            flush()
            continue
        if tok == "and" and in_num:
            continue
        if tok in UNITS:
            current += UNITS[tok]
            in_num = True
        elif tok in TENS:
            current += TENS[tok]
            in_num = True
        elif tok == "hundred":
            current = (current if current else 1) * 100
            in_num = True
        elif tok in SCALES and tok != "hundred":
            scale = SCALES[tok]
            total += (current if current else 1) * scale
            current = 0
            in_num = True
        else:
            flush()
    flush()
    return nums


def parse_count_target(arg):
    """Return target float value from `count: <from> -> <to> ...` or None."""
    cleaned = re.sub(r'\s+(?:at|fmt)=(?:"[^"]*"|\'[^\']*\'|\S+)', "", arg, flags=re.IGNORECASE).strip()
    m = re.match(
        r"^([+-]?\d+(?:[.,]\d+|(?:\s\d{3})+)*(?:\.\d+)?)\s*(?:->|-->|→)\s*([+-]?\d+(?:[.,]\d+|(?:\s\d{3})+)*(?:\.\d+)?)",
        cleaned,
    )
    if not m:
        return None
    try:
        return float(re.sub(r"[\s,]+", "", m.group(2)))
    except ValueError:
        return None


def extract_card_words(arg):
    cleaned = re.sub(r'\s+(?:sub|color|style)=(?:"[^"]*"|\'[^\']*\'|[\s\S]*?)(?=\s+(?:sub|color|style)=|$)', "", arg, flags=re.IGNORECASE)
    cleaned = cleaned.strip().strip("\"'")
    return [w for w in cleaned.split() if w]


def estimate_timings(lines, fmt, cfg, timeline_path=None):
    """Return list of (start, end, words_list) per line using timeline.json if matching, else WPM estimate."""
    if timeline_path and os.path.exists(timeline_path):
        try:
            with open(timeline_path, encoding="utf-8") as f:
                tl = json.load(f)
            tl_lines = tl.get("lines") or []
            if len(tl_lines) == len(lines) and all(
                (tl_lines[i].get("text") or "").strip() == (lines[i].get("text") or "").strip()
                for i in range(len(lines))
            ):
                return [
                    (float(ln["start"]), float(ln["end"]), ln.get("words") or [])
                    for ln in tl_lines
                ], "timeline"
        except (OSError, ValueError, KeyError):
            pass

    wpm = 180.0 if fmt == "short" else 170.0
    pause_scale = float(cfg.get("pause_scale", {}).get(fmt, 1.0))
    out = []
    t = 0.0
    for ln in lines:
        txt = (ln.get("text") or "").strip()
        raw_words = txt.split()
        n_words = max(1, len(raw_words))
        speech_s = n_words / (wpm / 60.0)
        _, base_pause = DELIVERY_MODES.get(ln.get("delivery", "normal"), DELIVERY_MODES["normal"])
        pause_s = base_pause * pause_scale + float(ln.get("hold", 0))
        seg_s = speech_s + pause_s
        # Synthesize even word timings within speech_s
        word_dur = speech_s / n_words
        synth_words = [
            [t + idx * word_dur, t + (idx + 1) * word_dur, w]
            for idx, w in enumerate(raw_words)
        ]
        out.append((t, t + seg_s, synth_words))
        t += seg_s
    return out, "wpm_estimate"


def lint_pacing(s, cfg, errs, warns, timeline_path=None):
    fmt = s["format"]
    lines = s["lines"]
    timings, source_kind = estimate_timings(lines, fmt, cfg, timeline_path)
    total_dur = timings[-1][1] if timings else 0.0

    change_times = []
    directive_change_times = []
    card_times = []
    zoom_times = []
    prev_scene = None

    for i, ln in enumerate(lines):
        start_s, end_s, words = timings[i]
        text = ln.get("text", "")
        scene_id = ln.get("scene")
        if i > 0 and scene_id != prev_scene:
            change_times.append(start_s)
        prev_scene = scene_id

        do_list = ln.get("do") or []
        n = len(do_list)
        for k, raw in enumerate(do_list):
            raw_str = str(raw).strip()
            if not raw_str:
                continue
            d_time = start_s + (k * (end_s - start_s)) / max(n, 1)
            body = raw_str

            wm = re.search(r'\s*@word=("[^"]+"|\'[^\']+\'|\S+)\s*$', raw_str, re.IGNORECASE)
            if wm:
                body = raw_str[:wm.start()].strip()
                want = normalize_word(wm.group(1))
                matched_start = None
                for ws, _we, wtext in words:
                    nw = normalize_word(wtext)
                    nw_poss = normalize_word(re.sub(r"['’]s\b", "", wtext, flags=re.IGNORECASE))
                    if nw == want or nw_poss == want:
                        matched_start = float(ws)
                        break
                if matched_start is not None:
                    d_time = max(0.0, matched_start - 0.1)
                else:
                    warns.append(f"line {i}: @word={wm.group(1)} did not match any word in text")
            else:
                om = re.search(r"\s*@(\d+(?:\.\d+)?)\s*$", raw_str)
                if om:
                    body = raw_str[:om.start()].strip()
                    d_time = start_s + float(om.group(1))

            low = body.lower()
            if low == "clear" or low.startswith("clear:"):
                cmd, arg = "clear", ""
            elif ":" in body:
                cmd, arg = body.split(":", 1)
                cmd = cmd.strip().lower()
                arg = arg.strip()
            else:
                warns.append(f"line {i}: unknown directive syntax {raw_str!r}")
                continue

            if cmd in IDLE_VERBS:
                continue
            if cmd not in CHANGE_VERBS:
                warns.append(f"line {i}: unknown directive verb {cmd!r}")
                continue

            change_times.append(d_time)
            directive_change_times.append(d_time)

            if cmd == "card":
                card_times.append(d_time)
                c_words = extract_card_words(arg)
                if len(c_words) > 4:
                    warns.append(f"line {i}: card text has {len(c_words)} words (max 4): {arg!r}")

            if cmd == "zoom" and not re.match(r"^out$", arg, re.IGNORECASE):
                zoom_times.append(d_time)

            if cmd == "count":
                target_val = parse_count_target(arg)
                if target_val is None:
                    errs.append(f"line {i}: malformed count directive {raw_str!r}")
                else:
                    spoken_nums = extract_numbers_from_text(text)
                    if not any(abs(target_val - v) < 1e-6 for v in spoken_nums):
                        errs.append(
                            f"line {i}: count target {target_val:g} does not match any number in line text {text!r}"
                        )

    # First change <= 1.0 s from t=0
    first_change = min(directive_change_times) if directive_change_times else None
    if first_change is None or first_change > 1.0 + 1e-6:
        val_str = f"{first_change:.2f}s" if first_change is not None else "none"
        errs.append(f"first visual change at {val_str} (must be <= 1.0s from t=0)")

    # Gap checks
    sorted_changes = sorted(change_times)
    points = [0.0]
    for pt in sorted_changes:
        if pt - points[-1] > 1e-4 and pt < total_dur:
            points.append(pt)
    if total_dur - points[-1] > 1e-4:
        points.append(total_dur)

    gaps = [(points[j], points[j + 1] - points[j]) for j in range(len(points) - 1)]
    max_gap = max((g for _, g in gaps), default=0.0)
    avg_gap = total_dur / max(1, len(sorted_changes))
    hard_max = 3.5 if fmt == "short" else 6.0
    target_avg = 2.0 if fmt == "short" else 4.0

    for g_start, g_len in gaps:
        if g_len > hard_max + 1e-6:
            msg = f"visual gap of {g_len:.2f}s at t={g_start:.2f}s exceeds hard max {hard_max:.1f}s"
            if fmt == "short" or g_start < 60.0:
                errs.append(msg)
            else:
                warns.append(msg)

    if avg_gap > target_avg + 1e-6:
        warns.append(f"average visual-change gap {avg_gap:.2f}s exceeds target <= {target_avg:.1f}s")

    # Card rate limits
    card_min_gap = 4.0 if fmt == "short" else 20.0
    card_sorted = sorted(card_times)
    for j in range(len(card_sorted) - 1):
        if card_sorted[j + 1] - card_sorted[j] < card_min_gap - 1e-6:
            errs.append(
                f"cards at {card_sorted[j]:.2f}s and {card_sorted[j + 1]:.2f}s violate min {card_min_gap:.0f}s spacing"
            )

    # Zoom rate limits
    zoom_min_gap = 3.0 if fmt == "short" else 6.0
    zoom_sorted = sorted(zoom_times)
    for j in range(len(zoom_sorted) - 1):
        if zoom_sorted[j + 1] - zoom_sorted[j] < zoom_min_gap - 1e-6:
            errs.append(
                f"zooms at {zoom_sorted[j]:.2f}s and {zoom_sorted[j + 1]:.2f}s violate min {zoom_min_gap:.0f}s spacing"
            )

    report = {
        "source": source_kind,
        "duration": total_dur,
        "changes": len(sorted_changes),
        "first_change": first_change,
        "avg_gap": avg_gap,
        "max_gap": max_gap,
        "cards": len(card_sorted),
        "zooms": len(zoom_sorted),
    }
    return report


def check(path, use_timeline=True):
    errs, warns = [], []
    try:
        with open(path, encoding="utf-8") as f:
            s = json.load(f)
    except (OSError, ValueError) as e:
        return [f"cannot read JSON: {e}"], [], None
    with open(os.path.join(REPO_DIR, "channel.json"), encoding="utf-8") as f:
        cfg = json.load(f)

    for k in REQUIRED:
        if not s.get(k):
            errs.append(f"missing {k}")
    if errs:
        return errs, warns, None
    sid, fmt = s["id"], s["format"]
    if not ID_RE.match(sid):
        errs.append(f"id {sid!r} must look like 2026-12-14-L, 2026-12-14-Ls1 or 2026-12-14-S1")
    if os.path.basename(path) != f"{sid}.json":
        errs.append("file name must be <id>.json")
    if fmt not in ("short", "long"):
        errs.append("format must be short or long")
        return errs, warns, None
    if len(s["title"]) > 70:
        errs.append(f"title is {len(s['title'])} chars (max 70; it gets cut on mobile)")
    if s["playlist"] not in cfg["playlists"]:
        errs.append(f"playlist must be one of {cfg['playlists']}")
    if s["music_mood"] not in music.MOODS:
        errs.append(f"music_mood must be one of {music.MOODS}")
    teaser = re.compile(r"\b(next|upcoming|tomorrow'?s?|coming)\s+(short|video|episode|part)\b|\bin the next (short|video|one)\b", re.I)
    for where in ("comment", "description"):
        if teaser.search(str(s.get(where) or "")):
            errs.append(f"{where} promises a next video: nothing guarantees it exists, so drop the teaser")
    if any(teaser.search(str(ln.get("text", ""))) for ln in s["lines"]):
        errs.append("narration promises a next video: nothing guarantees it exists, so drop the teaser")
    urls = [u for u in s["sources"] if str(u).startswith("http")]
    need = 3 if fmt == "long" else 2
    if len(urls) < need:
        errs.append(f"needs {need}+ source URLs (official docs, RFCs, papers, engineering blogs)")

    lines = s["lines"]
    lim = cfg["limits"][fmt]
    words = sum(len(ln.get("text", "").split()) for ln in lines)
    if not lim["min_lines"] <= len(lines) <= lim["max_lines"]:
        errs.append(f"{len(lines)} lines (allowed {lim['min_lines']}-{lim['max_lines']})")
    if not lim["min_words"] <= words <= lim["max_words"]:
        errs.append(f"{words} words (allowed {lim['min_words']}-{lim['max_words']})")
    scenes = s.get("scenes") or {}
    banned = [p.lower() for p in cfg.get("banned_phrases", [])]
    for i, ln in enumerate(lines):
        t = ln.get("text", "").strip()
        if not t:
            errs.append(f"line {i}: empty text")
            continue
        n = len(t.split())
        if n > 32:
            errs.append(f"line {i}: {n} words; split it (one breath, one animation step)")
        if ln.get("delivery", "normal") not in DELIVERY:
            errs.append(f"line {i}: delivery must be one of {sorted(DELIVERY)}")
        if not 0 <= float(ln.get("hold", 0)) <= 4:
            errs.append(f"line {i}: hold must be 0-4 seconds")
        if ln.get("scene") and scenes and ln["scene"] not in scenes:
            errs.append(f"line {i}: scene {ln['scene']!r} is not defined in scenes")
        for item in ([ln["sfx"]] if isinstance(ln.get("sfx"), str) else ln.get("sfx") or []):
            if item.split("@")[0] not in mix.SFX:
                errs.append(f"line {i}: sfx {item!r} unknown (use {sorted(mix.SFX)})")
        low = t.lower()
        for p in banned:
            if p in low:
                errs.append(f"line {i}: banned phrase {p!r}")
    if lines and len(lines[0].get("text", "").split()) > 20:
        errs.append("line 0 (the hook) must be 20 words or fewer")

    if fmt == "long":
        ch = s.get("chapters") or []
        if len(ch) < 3:
            errs.append("long videos need 3+ chapters (YouTube chapters need the first at 0:00)")
        elif ch[0].get("line") != 0:
            errs.append("the first chapter must start at line 0")
        if not s.get("thumbnail", {}).get("text"):
            warns.append("no thumbnail.text")
    else:
        if s.get("chapters"):
            errs.append("Shorts have no chapters")
        if re.search(r"-Ls\d$", sid) and not s.get("related_long"):
            errs.append("a Short cut from a long (-Ls#) needs related_long")

    notes = os.path.join(REPO_DIR, "notes", f"{sid}.md")
    if not os.path.exists(notes):        # a draft keeps its notes next to it
        notes = os.path.splitext(path)[0] + ".md"
    if not os.path.exists(notes):
        errs.append(f"notes not found: notes/{sid}.md (needs ## Sources and ## Fact check)")
    else:
        with open(notes, encoding="utf-8") as f:
            body = f.read()
        for sec in ("## Sources", "## Fact check"):
            if sec not in body:
                errs.append(f"notes/{sid}.md is missing {sec}")

    tl_path = os.path.join(REPO_DIR, "output", sid, "timeline.json") if use_timeline else None
    report = lint_pacing(s, cfg, errs, warns, timeline_path=tl_path)
    return errs, warns, report


def main():
    args = sys.argv[1:]
    use_timeline = True
    if "--no-timeline" in args:
        use_timeline = False
        args = [a for a in args if a != "--no-timeline"]

    bad = 0
    for p in args:
        errs, warns, report = check(p, use_timeline=use_timeline)
        if report:
            fc = f"{report['first_change']:.2f}s" if report["first_change"] is not None else "none"
            print(
                f"{p}: pacing ({report['source']}): dur={report['duration']:.1f}s "
                f"changes={report['changes']} first={fc} avg_gap={report['avg_gap']:.2f}s "
                f"max_gap={report['max_gap']:.2f}s cards={report['cards']} zooms={report['zooms']}"
            )
        for w in warns:
            print(f"{p}: warning: {w}")
        for e in errs:
            print(f"{p}: {e}")
        bad |= bool(errs)
        if not errs:
            print(f"{p}: ok")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
