"""Gate every script before it renders (render.yml moves a failing one to scripts/rejected/ with the log).

Usage: python validate_script.py scripts/backlog/<id>.json [...]

Same role as lorevid's validate_script.py, with rules for an explainer channel instead of anime theories:
sources and a fact check are mandatory (accuracy is the promise), lines must sound spoken, Shorts stay one idea.
"""
import json
import os
import re
import sys

import music
import mix

REPO_DIR = os.path.dirname(os.path.abspath(__file__))
DELIVERY = {"normal", "punch", "reveal", "aside", "slow"}
ID_RE = re.compile(r"^\d{4}-\d{2}-\d{2}-(L|Ls\d|S\d)$")
REQUIRED = ["id", "format", "title", "topic", "description", "tags", "playlist", "music_mood", "sources", "lines"]


def check(path):
    errs, warns = [], []
    try:
        with open(path, encoding="utf-8") as f:
            s = json.load(f)
    except (OSError, ValueError) as e:
        return [f"cannot read JSON: {e}"], []
    with open(os.path.join(REPO_DIR, "channel.json"), encoding="utf-8") as f:
        cfg = json.load(f)

    for k in REQUIRED:
        if not s.get(k):
            errs.append(f"missing {k}")
    if errs:
        return errs, warns
    sid, fmt = s["id"], s["format"]
    if not ID_RE.match(sid):
        errs.append(f"id {sid!r} must look like 2026-12-14-L, 2026-12-14-Ls1 or 2026-12-14-S1")
    if os.path.basename(path) != f"{sid}.json":
        errs.append("file name must be <id>.json")
    if fmt not in ("short", "long"):
        errs.append("format must be short or long")
        return errs, warns
    if len(s["title"]) > 70:
        errs.append(f"title is {len(s['title'])} chars (max 70; it gets cut on mobile)")
    if s["playlist"] not in cfg["playlists"]:
        errs.append(f"playlist must be one of {cfg['playlists']}")
    if s["music_mood"] not in music.MOODS:
        errs.append(f"music_mood must be one of {music.MOODS}")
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
    if not os.path.exists(notes):
        errs.append(f"notes not found: notes/{sid}.md (needs ## Sources and ## Fact check)")
    else:
        with open(notes, encoding="utf-8") as f:
            body = f.read()
        for sec in ("## Sources", "## Fact check"):
            if sec not in body:
                errs.append(f"notes/{sid}.md is missing {sec}")
    return errs, warns


def main():
    bad = 0
    for p in sys.argv[1:]:
        errs, warns = check(p)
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
