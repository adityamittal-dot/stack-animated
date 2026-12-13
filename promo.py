#!/usr/bin/env python3
"""Deterministic promo generator for Stack Animated: dev.to article drafts and X posts.

No LLM calls, stdlib only. Narration text is copied through unchanged (whitespace aside).

  python promo.py build [--all]   write promo/<id>.md and promo/<id>.x.txt for published-in-the-past scripts
  python promo.py devto <id>      post promo/<id>.md to dev.to as a DRAFT (needs DEVTO_API_KEY)
"""
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DONE = ROOT / "scripts" / "done"
OUT = ROOT / "promo"
CHANNEL = "https://www.youtube.com/@StackAnimated"
PARA_CHARS = 480  # soft cap per paragraph
PARA_LINES = 4


def _ws(s):
    return re.sub(r"\s+", " ", s).strip()


def _first_sentence(s):
    s = _ws(s)
    m = re.search(r"[.!?](?=\s|$)", s)
    return s[: m.end()] if m else s


def _trim(s, n):
    if len(s) <= n:
        return s
    cut = s[: n - 3].rsplit(" ", 1)[0].rstrip(",;:-")
    return cut + "..."


def _tags(script):
    seen, singles, multis = set(), [], []
    for t in script.get("tags", []):
        words = re.findall(r"[a-z0-9]+", t.lower())
        norm = "".join(words)
        if not norm or norm in seen or len(norm) > 25:
            continue
        seen.add(norm)
        (singles if len(words) == 1 else multis).append(norm)
    return (singles + multis)[:4]


def _url(script):
    return script.get("published", {}).get("url", "")


def _paragraphs(texts):
    paras, cur, size = [], [], 0
    for t in texts:
        if cur and (len(cur) >= PARA_LINES or size + len(t) > PARA_CHARS):
            paras.append(" ".join(cur))
            cur, size = [], 0
        cur.append(t)
        size += len(t) + 1
    if cur:
        paras.append(" ".join(cur))
    return paras


def article(script):
    title = _ws(script["title"])
    url = _url(script)
    intro = _first_sentence(script.get("description", "")) or title
    desc = _trim(intro, 150)
    lines = [_ws(l["text"]) for l in script["lines"]]
    chapters = {}
    for c in script.get("chapters") or []:
        chapters[c["line"]] = _ws(c["title"])
    for i, l in enumerate(script["lines"]):
        if l.get("chapter"):
            chapters[i] = _ws(l["chapter"]) if isinstance(l["chapter"], str) else chapters.get(i, "")
    is_short = script.get("format") == "short"

    fm = ["---", "title: " + json.dumps(title, ensure_ascii=False), "published: false",
          "description: " + json.dumps(desc, ensure_ascii=False)]
    tags = _tags(script)
    if tags:
        fm.append("tags: " + ", ".join(tags))
    fm.append("---")

    out = fm + ["", "# " + title, "", intro, ""]
    if url:
        out += ["Watch the animated version: " + url, ""]

    if is_short or not chapters:
        out += [p + "\n" for p in _paragraphs(lines)]
    else:
        starts = sorted(chapters)
        if starts[0] != 0:
            starts.insert(0, 0)
        for k, s in enumerate(starts):
            e = starts[k + 1] if k + 1 < len(starts) else len(lines)
            if s in chapters and chapters[s]:
                out += ["## " + chapters[s], ""]
            out += [p + "\n" for p in _paragraphs(lines[s:e])]

    srcs = []
    for c in script.get("claims", []):
        u = c.get("source")
        if u and u not in srcs:
            srcs.append(u)
    if srcs:
        out += ["## Sources", ""] + ["- " + u for u in srcs] + [""]
    out += ["---", "",
            "Stack Animated makes animated software explainers. Subscribe on YouTube: " + CHANNEL, ""]
    return "\n".join(out).replace("\n\n\n", "\n\n")


def x_post(script):
    url = _url(script)
    hook = _first_sentence(script["lines"][0]["text"])
    room = 279 - len(url) - 2
    hook = _trim(hook, room)
    return hook + "\n\n" + url


def _load_done():
    for f in sorted(DONE.glob("*.json")):
        yield f.stem, json.loads(f.read_text())


def _is_past(script):
    p = script.get("published", {}).get("publish_at")
    if not p:
        return False
    return datetime.fromisoformat(p.replace("Z", "+00:00")) <= datetime.now(timezone.utc)


def build(all_=False):
    OUT.mkdir(exist_ok=True)
    for sid, s in _load_done():
        if not _url(s) or not (all_ or _is_past(s)):
            continue
        md = OUT / (sid + ".md")
        if md.exists():
            continue
        md.write_text(article(s), encoding="utf-8")
        x = OUT / (sid + ".x.txt")
        if not x.exists():
            x.write_text(x_post(s) + "\n", encoding="utf-8")
        print("new: " + sid)


def devto(sid):
    key = os.environ.get("DEVTO_API_KEY")
    if not key:
        print("DEVTO_API_KEY not set: skipped")
        return 0
    body = (OUT / (sid + ".md")).read_text(encoding="utf-8")
    # Safety: never publish publicly from code.
    body = re.sub(r"(?m)^published:.*$", "published: false", body, count=1)
    req = urllib.request.Request(
        "https://dev.to/api/articles",
        data=json.dumps({"article": {"body_markdown": body}}).encode(),
        headers={"api-key": key, "Content-Type": "application/json", "User-Agent": "stack-animated-promo"},
        method="POST")
    with urllib.request.urlopen(req, timeout=30) as r:
        res = json.load(r)
    print("dev.to draft created: " + str(res.get("url") or res.get("id")))
    return 0


def main(argv):
    if len(argv) >= 2 and argv[1] == "build":
        build("--all" in argv)
        return 0
    if len(argv) >= 3 and argv[1] == "devto":
        return devto(argv[2])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
