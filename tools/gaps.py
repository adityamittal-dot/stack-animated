#!/usr/bin/env python3
"""Where the video buffer is thin: open slots, longs with Shorts left in them, recent videos to differ from. No AI, no tokens.

Cadence (same as the producer): one Short every day, longs on Mon/Wed/Fri. A long yields up to 2 Shorts ("from_long").
Reads only public repo files plus data/pipeline.json, which the local producer pushes so this sees its drafts too.

  python3 tools/gaps.py            JSON for an AI writer (compact)
  python3 tools/gaps.py --days 14  look further ahead (default 10)
"""
import argparse
import datetime as dt
import glob
import json
import os
import re

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LONG_DAYS = {0, 2, 4}
SHORTS_PER_LONG = 2
DIRS = ("done", "queue", "backlog", "incoming", "rejected", "failed")


def load(p):
    try:
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=10)
    a = ap.parse_args()
    scripts = {}
    for d in DIRS:
        for f in glob.glob(f"{REPO}/scripts/{d}/*.json"):
            s = load(f)
            if isinstance(s, dict) and s.get("lines"):
                scripts[os.path.basename(f)[:-5]] = {**s, "_where": d}
    pipe = load(f"{REPO}/data/pipeline.json") or {}
    for i, x in (pipe.get("drafts") or {}).items():          # the producer's work in progress (title + from_long only)
        scripts.setdefault(i, {"title": x.get("title"), "from_long": x.get("from_long"), "_where": "draft"})
    have = set(scripts) | set(pipe.get("claimed") or [])

    today = dt.datetime.now(dt.timezone.utc).date()
    slots = []
    for n in range(1, a.days + 1):
        day = today + dt.timedelta(days=n)
        if f"{day}-S1" not in have:
            slots.append({"id": f"{day}-S1", "format": "short"})
        if day.weekday() in LONG_DAYS and f"{day}-L" not in have:
            slots.append({"id": f"{day}-L", "format": "long"})

    kids = {}
    for i, s in scripts.items():
        if s.get("from_long"):
            kids.setdefault(s["from_long"], []).append(s.get("beat") or i)
    longs = [{"id": i, "title": s.get("title"), "where": s["_where"], "beats_used": kids.get(i, [])}
             for i, s in sorted(scripts.items()) if i.endswith("-L") and s.get("lines") and s["_where"] != "rejected"
             and len(kids.get(i, [])) < SHORTS_PER_LONG]

    full = [s for i, s in sorted(scripts.items()) if s.get("lines")]
    recent = [{"id": s.get("id"), "title": s.get("title"), "first_line": s["lines"][0].get("text"), "music_mood": s.get("music_mood"),
               "playlist": s.get("playlist"),
               "scenes": [v.get("kind") for v in (s.get("scenes") or {}).values() if isinstance(v, dict)]} for s in full[-10:]]
    playlists = {}
    for s in full:
        playlists[s.get("playlist")] = playlists.get(s.get("playlist"), 0) + 1
    out = {"today_utc": str(today), "open_slots": slots, "longs_with_shorts_left": longs,
           "playlist_counts": playlists, "all_titles": sorted({str(s.get("title")) for s in scripts.values() if s.get("title")}),
           "recent": recent, "held_or_rejected": [i for i, s in scripts.items() if s["_where"] in ("rejected", "failed")]}
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
