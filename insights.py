"""Weekly analytics for Stack Animated. Run: ~/lorevid-audio-lab/.venv/bin/python insights.py

Maps published scripts (scripts/done/*.json) to YouTube Analytics, then writes (private repo, never here):
  ~/stack-animated-research/auto/insights.json, notes/insights.md, auto/learnings.txt
On a network/API failure it prints a message and exits 0 without touching the previous files."""
import datetime as dt
import glob
import json
import os
import re
import sys
from statistics import mean

HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.expanduser("~/stack-animated-research")
OUT_JSON = f"{RES}/auto/insights.json"
OUT_MD = f"{RES}/notes/insights.md"
OUT_LEARN = f"{RES}/auto/learnings.txt"
CHANNEL = "UClxNCy5mLkUTwAt2IOZEtmw"
NOW = dt.datetime.now(dt.timezone.utc)
TODAY = NOW.date()
MIN_AGE_H = 48
MIN_VIDEOS = 3
BASE = ["views", "estimatedMinutesWatched", "averageViewDuration", "averageViewPercentage",
        "subscribersGained", "likes", "comments"]
IMPR = ["videoThumbnailImpressions", "videoThumbnailImpressionsClickRate"]
QUESTION = ("how", "why", "what", "when")


class Fail(Exception):
    pass


def load_scripts():
    vids = []
    for p in sorted(glob.glob(f"{HERE}/scripts/done/*.json")):
        try:
            d = json.load(open(p))
        except Exception:
            continue
        pub = d.get("published") or {}
        if not pub.get("video_id") or not pub.get("publish_at"):
            continue
        at = dt.datetime.fromisoformat(pub["publish_at"].replace("Z", "+00:00"))
        lines = d.get("lines") or []
        first = lines[0] if lines else ""
        hook = first.get("text", "") if isinstance(first, dict) else str(first)
        title = d.get("title", "")
        q = title.strip().lower().startswith(QUESTION) and title.strip().endswith("?")
        vids.append({
            "script_id": d.get("id") or os.path.basename(p)[:-5], "video_id": pub["video_id"],
            "publish_at": pub["publish_at"], "_at": at, "format": d.get("format"), "title": title,
            "title_style": "question" if q else "statement", "hook": hook,
            "music_mood": d.get("music_mood"), "playlist": d.get("playlist"), "tags": d.get("tags") or [],
        })
    return vids


def clients():
    sys.path.insert(0, HERE)
    os.chdir(HERE)
    import upload  # reuse its credential/client patterns (no OAuth flow is started)
    yt, an = upload.channel_client(), upload.analytics_client()
    if not an:
        raise Fail("no analytics-capable credentials")
    return yt, an


def query(an, start, end, metrics, filters=None, dims=None, sort=None, limit=None):
    from googleapiclient.errors import HttpError
    kw = dict(ids="channel==MINE", startDate=str(start), endDate=str(end), metrics=",".join(metrics))
    if filters: kw["filters"] = filters
    if dims: kw["dimensions"] = dims
    if sort: kw["sort"] = sort
    if limit: kw["maxResults"] = limit
    try:
        return an.reports().query(**kw).execute()
    except HttpError as e:
        if e.resp.status in (400, 403):  # unsupported metric/filter combo: skip gracefully
            return None
        raise Fail(f"HTTP {e.resp.status}")
    except Exception as e:
        raise Fail(type(e).__name__)


def row_dict(res):
    if not res or not res.get("rows"):
        return {}
    names = [h["name"] for h in res["columnHeaders"]]
    return dict(zip(names, res["rows"][0]))


def public_ids(yt, ids):
    """Subset of ids whose privacyStatus is public (best effort; falls back to all if the call fails)."""
    if not yt or not ids:
        return set(ids)
    try:
        r = yt.videos().list(part="status", id=",".join(ids)).execute()
        return {i["id"] for i in r.get("items", []) if i["status"]["privacyStatus"] == "public"}
    except Exception:
        return set(ids)


def collect(vids):
    yt, an = clients()
    live = [v for v in vids if v["_at"] <= NOW]
    pub = public_ids(yt, [v["video_id"] for v in live])
    live = [v for v in live if v["video_id"] in pub]
    out = []
    for v in live:
        start = v["_at"].date()
        rec = {k: v[k] for k in v if k != "_at"}
        rec["days_since_publish"] = (NOW - v["_at"]).days
        rec["age_hours"] = round((NOW - v["_at"]).total_seconds() / 3600, 1)
        flt = f"video=={v['video_id']}"
        m = row_dict(query(an, start, TODAY, BASE, flt))
        rec["metrics"] = {k: m.get(k) for k in BASE if m.get(k) is not None}
        if v["format"] == "long":
            im = row_dict(query(an, start, TODAY, IMPR, flt))
            rec["metrics"].update({k: im[k] for k in IMPR if k in im})
        src = query(an, start, TODAY, ["views"], flt, "insightTrafficSourceType", "-views")
        rec["traffic_sources"] = {r[0]: r[1] for r in (src or {}).get("rows", [])}
        days = max(rec["age_hours"] / 24, 1)
        rec["views_per_day"] = round(rec["metrics"].get("views", 0) / days, 2)
        out.append(rec)
    # channel-wide
    year_ago = TODAY - dt.timedelta(days=365)
    long_ids = [v["video_id"] for v in vids if v["format"] == "long" and v["_at"] <= NOW]
    long_min = 0.0
    if long_ids:
        r = row_dict(query(an, year_ago, TODAY, ["estimatedMinutesWatched"],
                           "video==" + ",".join(long_ids)))
        long_min = r.get("estimatedMinutesWatched", 0) or 0
    ch = row_dict(query(an, year_ago, TODAY, ["subscribersGained", "subscribersLost"]))
    subs = None
    if yt:
        try:
            s = yt.channels().list(part="statistics", id=CHANNEL).execute()["items"][0]["statistics"]
            subs = int(s.get("subscriberCount", 0))
        except Exception:
            pass
    if subs is None and ch:
        subs = int((ch.get("subscribersGained") or 0) - (ch.get("subscribersLost") or 0))
    terms = query(an, TODAY - dt.timedelta(days=90), TODAY, ["views"],
                  "insightTrafficSourceType==YT_SEARCH", "insightTrafficSourceDetail", "-views", 25)
    terms = [{"term": r[0], "views": r[1]} for r in (terms or {}).get("rows", [])]
    return out, {"long_watch_hours_365d": round(long_min / 60, 2), "subscribers": subs,
                 "search_terms_90d": terms}


def avg(xs):
    xs = [x for x in xs if x is not None]
    return mean(xs) if xs else None


def group_stats(vs, key):
    g = {}
    for v in vs:
        g.setdefault(v.get(key) or "none", []).append(v)
    return {k: {"n": len(x), "avg_view_pct": avg([i["metrics"].get("averageViewPercentage") for i in x]),
                "views_per_day": avg([i["views_per_day"] for i in x])} for k, x in g.items()}


def analyse(vids, ch):
    ok = [v for v in vids if v["age_hours"] >= MIN_AGE_H and v["metrics"]]
    a = {"mature_videos": len(ok), "enough_data": len(ok) >= MIN_VIDEOS}
    if ok:
        pct = [v for v in ok if v["metrics"].get("averageViewPercentage") is not None]
        if pct:
            s = sorted(pct, key=lambda v: v["metrics"]["averageViewPercentage"])
            a["best_by_view_pct"], a["worst_by_view_pct"] = s[-1]["script_id"], s[0]["script_id"]
        s = sorted(ok, key=lambda v: v["views_per_day"])
        a["best_by_views_per_day"], a["worst_by_views_per_day"] = s[-1]["script_id"], s[0]["script_id"]
        for key in ("format", "title_style", "playlist", "music_mood"):
            a["by_" + key] = group_stats(ok, key)
    return a, ok


def learnings(ok, a, ch):
    if len(ok) < MIN_VIDEOS:
        return ["Not enough data yet: fewer than 3 public videos have 48h or more of analytics."]
    L = []
    allpct = avg([v["metrics"].get("averageViewPercentage") for v in ok])
    for key, label in (("format", "format"), ("title_style", "title style"),
                       ("playlist", "playlist"), ("music_mood", "music mood")):
        gs = {k: s for k, s in a.get("by_" + key, {}).items() if s["n"] >= 2 and s["avg_view_pct"] is not None}
        if len(gs) >= 2 and allpct:
            k, s = max(gs.items(), key=lambda kv: kv[1]["avg_view_pct"])
            L.append(f"By {label}, {k} held {s['avg_view_pct']:.0f}% average view vs {allpct:.0f}% overall ({s['n']} videos).")
        vp = {k: s for k, s in a.get("by_" + key, {}).items() if s["n"] >= 2 and s["views_per_day"] is not None}
        if len(vp) >= 2:
            k, s = max(vp.items(), key=lambda kv: kv[1]["views_per_day"])
            L.append(f"By {label}, {k} got the most views per day ({s['views_per_day']:.1f}, {s['n']} videos).")
    by = {v["script_id"]: v for v in ok}
    if a.get("best_by_view_pct") in by:
        b = by[a["best_by_view_pct"]]
        L.append(f"Best retention: \"{b['title']}\" at {b['metrics']['averageViewPercentage']:.0f}%.")
    if a.get("worst_by_view_pct") in by and a.get("worst_by_view_pct") != a.get("best_by_view_pct"):
        b = by[a["worst_by_view_pct"]]
        L.append(f"Weakest retention: \"{b['title']}\" at {b['metrics']['averageViewPercentage']:.0f}%.")
    t = [x["term"] for x in ch["search_terms_90d"][:5]]
    if t:
        L.append("Search terms bringing views: " + ", ".join(t) + ".")
    L.append(f"Long watch time last 365 days: {ch['long_watch_hours_365d']:.1f} of 4000 hours.")
    return L[:12]


def fmt(x, p=1, suf=""):
    return "-" if x is None else f"{x:.{p}f}{suf}"


def report(vids, a, ch, L):
    md = [f"# Stack Animated insights ({TODAY})", "",
          f"Public videos: {len(vids)}; with 48h+ of data: {a['mature_videos']}.", ""]
    if vids:
        md += ["| Video | Format | Age d | Views | Views/day | Watch min | AVD s | Avg view % | Subs | Likes | Comments | CTR |",
               "|---|---|---|---|---|---|---|---|---|---|---|---|"]
        for v in vids:
            m = v["metrics"]
            ctr = m.get("videoThumbnailImpressionsClickRate")
            md.append(f"| {v['title']} ({v['script_id']}) | {v['format']} | {v['days_since_publish']} | "
                      f"{m.get('views', 0)} | {v['views_per_day']} | {fmt(m.get('estimatedMinutesWatched'), 0)} | "
                      f"{fmt(m.get('averageViewDuration'), 0)} | {fmt(m.get('averageViewPercentage'), 1)} | "
                      f"{m.get('subscribersGained', 0)} | {m.get('likes', 0)} | {m.get('comments', 0)} | "
                      f"{fmt(ctr * 100 if ctr is not None else None, 1, '%')} |")
        md.append("")
        md.append("## Traffic sources per video")
        for v in vids:
            md.append(f"- {v['script_id']}: " + (", ".join(f"{k} {n}" for k, n in v["traffic_sources"].items()) or "no data"))
        md.append("")
    else:
        md += ["No public videos yet (first publish is scheduled from 2026-12-14).", ""]
    if a["enough_data"]:
        md.append("## Best and worst")
        for k in ("best_by_view_pct", "worst_by_view_pct", "best_by_views_per_day", "worst_by_views_per_day"):
            md.append(f"- {k.replace('_', ' ')}: {a.get(k, '-')}")
        for key in ("format", "title_style", "playlist", "music_mood"):
            md += ["", f"## By {key.replace('_', ' ')}"]
            for k, s in a.get("by_" + key, {}).items():
                md.append(f"- {k}: {s['n']} videos, avg view {fmt(s['avg_view_pct'], 1, '%')}, {fmt(s['views_per_day'], 1)} views/day")
        md.append("")
    else:
        md += ["Not enough data yet for best/worst or style comparisons (need 3 videos with 48h+ of data).", ""]
    md += ["## Top YouTube search terms (90 days)"]
    md += [f"- {t['term']}: {t['views']}" for t in ch["search_terms_90d"]] or ["- none yet"]
    md += ["", "## YPP progress",
           f"- Long-form watch hours, last 365 days: {ch['long_watch_hours_365d']:.1f} / 4000",
           f"- Subscribers: {ch['subscribers'] if ch['subscribers'] is not None else 'unknown'} / 1000", "",
           "## Learnings for the planner"] + [f"- {x}" for x in L]
    return "\n".join(md) + "\n"


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        f.write(text)
    os.replace(tmp, path)


def main():
    scripts = load_scripts()
    try:
        vids, ch = collect(scripts)
    except Fail as e:
        print(f"insights: could not reach YouTube ({e}); previous files left untouched")
        return
    except Exception as e:
        print(f"insights: network/API error ({type(e).__name__}); previous files left untouched")
        return
    a, ok = analyse(vids, ch)
    L = learnings(ok, a, ch)
    write(OUT_JSON, json.dumps({"generated": NOW.isoformat(timespec="seconds"), "videos": vids,
                                "summary": a, "channel": ch}, indent=1, default=str))
    write(OUT_MD, report(vids, a, ch, L))
    write(OUT_LEARN, "\n".join(L) + "\n")
    print(f"Scripts with a published id: {len(scripts)}; public now: {len(vids)}; 48h+ data: {a['mature_videos']}")
    print(f"Long watch hours (365d): {ch['long_watch_hours_365d']:.1f}/4000; subscribers: {ch['subscribers']}/1000")
    print(f"Search terms found: {len(ch['search_terms_90d'])}")
    print(f"Learnings: {len(L)} line(s); first: {L[0]}")
    print(f"Wrote {OUT_JSON}, {OUT_MD}, {OUT_LEARN}")


if __name__ == "__main__":
    main()
