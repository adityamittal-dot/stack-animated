"""Stack Animated pipeline: script JSON -> narration + word timings -> timeline.json -> animation render ->
music/SFX mux -> YouTube upload (scheduled) -> ntfy alert -> scripts/done/.

Usage:
  python pipeline.py scripts/queue/<id>.json [--upload] [--no-move]

Structure follows lorevid's pipeline.py. What changed for this channel:
- No picture sourcing. The animation engine renders the whole picture track from timeline.json, which carries every
  line's start/end, word timings and scene directives. The engine is plugged in through render/render.sh
  (args: timeline.json out.mp4). Without it, a plain "slate" render (brand background + the line's text) lets the
  rest of the pipeline run end to end.
- Descriptions list the script's sources: technical accuracy is the channel's promise (docs/CHANNEL.md).
- Upload category is Education (upload.py).
"""
import argparse
import glob
import json
import os
import re
import subprocess
import zlib
from datetime import datetime, timedelta, timezone

import requests

import mix
import music as music_lib
import tts
import upload

REPO_DIR = os.path.dirname(os.path.abspath(__file__))
FPS = 30
SIZE = {"short": (1080, 1920), "long": (1920, 1080)}
BRAND = {"bg0": "#070B18", "bg1": "#121B3A", "cyan": "#22D3EE", "blue": "#3B82F6", "violet": "#8B5CF6",
         "amber": "#FBBF24", "ink": "#E6EDF7", "mute": "#8A97B4"}
MISSING_TERMS = os.path.join(REPO_DIR, "data", "pronounce_missing.md")


def notify(msg, click=None):
    topic = os.getenv("NTFY_TOPIC")
    if not topic:
        return
    headers = {"Title": "Stack Animated"}
    if click:
        headers["Click"] = click
    try:
        requests.post(f"https://ntfy.sh/{topic}", data=msg.encode(), headers=headers, timeout=15)
    except Exception as e:
        print(f"notify failed: {e}", flush=True)


def fmt_time(seconds):
    s = int(round(seconds))
    h, m, sec = s // 3600, s % 3600 // 60, s % 60
    return f"{h}:{m:02d}:{sec:02d}" if h else f"{m}:{sec:02d}"


def load_channel():
    with open(os.path.join(REPO_DIR, "channel.json"), encoding="utf-8") as f:
        return json.load(f)


def note_unknown_terms(script_id, lines):
    terms = sorted({t for line in lines for t in tts.unknown_names(line.get("text", ""))})
    if not terms:
        return
    print(f"  terms without a pronunciation entry (the voice guessed): {', '.join(terms)}", flush=True)
    seen = set()
    if os.path.exists(MISSING_TERMS):
        with open(MISSING_TERMS, encoding="utf-8") as f:
            seen = {ln[2:].split(" (")[0] for ln in f if ln.startswith("- ")}
    new = [t for t in terms if t not in seen]
    if not new:
        return
    os.makedirs(os.path.dirname(MISSING_TERMS), exist_ok=True)
    fresh = not os.path.exists(MISSING_TERMS)
    with open(MISSING_TERMS, "a", encoding="utf-8") as f:
        if fresh:
            f.write("# Terms the voice had to guess\n\nAdd each to pronounce.json, then delete its line here.\n\n")
        f.writelines(f"- {t} ({script_id})\n" for t in new)


def narrate(script, work, cfg):
    """TTS per line (cached), padded to its slot. Returns (narration.wav, timeline lines, total seconds)."""
    fmt = script.get("format", "short")
    speed = cfg.get("speed", {}).get(fmt, 1.0)
    voice = tts.voice_from_channel(cfg)
    os.makedirs(os.path.join(work, "audio"), exist_ok=True)
    padded, out_lines, t = [], [], 0.0
    for i, line in enumerate(script["lines"]):
        mult, pause = tts.DELIVERY.get(line.get("delivery", "normal"), tts.DELIVERY["normal"])
        pause *= cfg.get("pause_scale", {}).get(fmt, 1.0)
        wav = os.path.join(work, "audio", f"{i:04d}.wav")
        cache = wav + ".words.json"
        if os.path.exists(wav) and os.path.exists(cache):
            with open(cache, encoding="utf-8") as f:
                words = json.load(f)
        else:
            words = tts.speak_line(line["text"], wav, speed=speed * mult, voice=voice)
            with open(cache, "w", encoding="utf-8") as f:
                json.dump(words, f)
        seg = tts.duration(wav) + pause + float(line.get("hold", 0))
        pw = os.path.join(work, "audio", f"{i:04d}.pad.wav")
        if not os.path.exists(pw):
            mix.pad_audio(wav, seg, pw)
        padded.append(pw)
        out_lines.append({
            "i": i, "start": round(t, 3), "end": round(t + seg, 3), "text": line["text"],
            "words": [[round(s + t, 3), round(e + t, 3), w] for s, e, w in words],
            "scene": line.get("scene"), "do": line.get("do", []), "sfx": line.get("sfx"),
        })
        t += seg
    narration = os.path.join(work, "narration.wav")
    if not os.path.exists(narration):
        mix.concat_audio(padded, narration)
    return narration, out_lines, t


def write_timeline(script, lines, total, work):
    fmt = script.get("format", "short")
    w, h = SIZE[fmt]
    chapters = [{"start": lines[c["line"]]["start"], "title": c["title"]}
                for c in script.get("chapters", []) if c.get("line", -1) < len(lines)]
    tl = {"id": script["id"], "format": fmt, "fps": FPS, "width": w, "height": h, "duration": round(total, 3),
          "frames": int(round(total * FPS)), "brand": BRAND, "title": script.get("title", ""),
          "thumbnail": script.get("thumbnail"), "hook_text": script.get("hook_text"), "end_text": script.get("end_text"),
          "scenes": script.get("scenes", {}), "chapters": chapters, "lines": lines}
    path = os.path.join(work, "timeline.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(tl, f, indent=1, ensure_ascii=False)
    return path, tl


def _ass_time(s):
    return f"{int(s // 3600)}:{int(s % 3600 // 60):02d}:{s % 60:05.2f}"


def slate_render(tl, out):
    """Placeholder picture track until render/render.sh exists: brand background, the spoken line in the middle."""
    w, h = tl["width"], tl["height"]
    ass = out + ".ass"
    size = 64 if tl["format"] == "short" else 56
    with open(ass, "w", encoding="utf-8") as f:
        f.write(f"[Script Info]\nScriptType: v4.00+\nPlayResX: {w}\nPlayResY: {h}\nWrapStyle: 0\n\n[V4+ Styles]\n"
                "Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, Alignment, "
                "MarginL, MarginR, MarginV, BorderStyle, Outline, Shadow\n"
                f"Style: L,JetBrains Mono,{size},&H00F7EDE6,&H00180B07,&H00000000,1,5,120,120,0,1,0,0\n\n"
                "[Events]\nFormat: Layer, Start, End, Style, Text\n")
        for ln in tl["lines"]:
            txt = ln["text"].replace("{", "(").replace("}", ")")
            f.write(f"Dialogue: 0,{_ass_time(ln['start'])},{_ass_time(ln['end'])},L,{txt}\n")
    mix.run(["ffmpeg", "-y", "-f", "lavfi", "-i", f"color=c=0x070B18:s={w}x{h}:r={tl['fps']}:d={tl['duration']:.3f}",
             "-vf", f"subtitles={ass}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", out])
    os.remove(ass)


def render_picture(timeline_path, tl, work):
    out = os.path.join(work, "picture.mp4")
    if os.path.exists(out):
        return out
    engine = os.path.join(REPO_DIR, "render", "render.sh")
    if os.path.exists(engine):
        subprocess.run(["bash", engine, os.path.abspath(timeline_path), os.path.abspath(out)], check=True)
    else:
        print("  render/render.sh not found: using the slate placeholder", flush=True)
        slate_render(tl, out)
    return out


def sfx_events(lines, work):
    events = []
    for ln in lines:
        for item in ([ln["sfx"]] if isinstance(ln.get("sfx"), str) else ln.get("sfx") or []):
            kind, _, at = item.partition("@")             # "pop" or "tick@0.8" (seconds into the line)
            events.append((ln["start"] + float(at or 0), mix.sfx(kind, os.path.join(work, "sfx", f"{kind}.wav")), 0.5))
    return events


def build_description(script, cfg, fmt, chapters, tracks):
    blocks = [script.get("description", "").strip()]
    if fmt == "long" and chapters:
        blocks.append("Chapters:\n" + "\n".join(f"{fmt_time(c['start'])} {c['title']}" for c in chapters))
    if fmt == "short" and script.get("related_long"):
        rl = find_published(script["related_long"])
        if rl:
            blocks.insert(0, f"Full video: {rl['url']}")
    if script.get("sources"):
        blocks.append("Sources:\n" + "\n".join(f"- {u}" for u in script["sources"]))
    blocks.append(music_lib.credit(tracks))
    blocks.append(cfg.get("description_footer", ""))
    if script.get("hashtags"):
        blocks.append(" ".join(script["hashtags"]))
    return "\n\n".join(b for b in blocks if b)


def find_published(script_id):
    for path in glob.glob(os.path.join(REPO_DIR, "scripts", "done", "*.json")):
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        if d.get("id") == script_id and d.get("published", {}).get("video_id"):
            return {"url": f"https://youtu.be/{d['published']['video_id']}", "title": d.get("title", "")}
    return None


def run(script_path, upload_flag=False, no_move=False):
    with open(script_path, encoding="utf-8") as f:
        script = json.load(f)
    cfg = load_channel()
    sid, fmt = script["id"], script.get("format", "short")
    work = os.path.join(REPO_DIR, "output", sid)
    os.makedirs(work, exist_ok=True)
    seed = zlib.crc32(sid.encode()) % 1_000_000

    print(f"[{sid}] 1/5 narration ({len(script['lines'])} lines)", flush=True)
    narration, lines, total = narrate(script, work, cfg)
    try:
        note_unknown_terms(sid, script["lines"])
    except Exception as e:
        print(f"  pronunciation check skipped ({e})", flush=True)
    if fmt == "short" and total > 180:
        raise ValueError(f"Short runs {total:.1f}s, over YouTube's 180 s limit")

    print(f"[{sid}] 2/5 timeline + picture ({fmt_time(total)})", flush=True)
    tl_path, tl = write_timeline(script, lines, total, work)
    picture = render_picture(tl_path, tl, work)

    print(f"[{sid}] 3/5 music + mix", flush=True)
    tracks = []
    try:
        day = datetime.strptime(sid[:10], "%Y-%m-%d").toordinal() if re.match(r"\d{4}-\d\d-\d\d", sid) else seed
        bed, tracks = music_lib.bed(script.get("music_mood", "focus"), work, total, narration, fmt, seed=seed,
                                    rotation=day * 2 + (fmt == "long"))
    except Exception as e:
        print(f"  music bed failed ({e}); no music", flush=True)
        bed = None
    final = os.path.join(work, "final.mp4")
    if not os.path.exists(final):
        mix.mux(picture, narration, final, total, fmt, music=bed, sfx_events=sfx_events(lines, work))
    srt = None
    if fmt == "long":
        srt = os.path.join(work, "captions.srt")
        tts.write_srt([w for ln in lines for w in ln["words"]], srt)
    thumb = os.path.join(work, "thumbnail.jpg") if fmt == "long" else None  # rendered by the engine (render.sh)
    if thumb and not os.path.exists(thumb):
        thumb = None

    description = build_description(script, cfg, fmt, tl["chapters"], tracks)
    with open(os.path.join(work, "meta.json"), "w", encoding="utf-8") as f:
        json.dump({"id": sid, "title": script.get("title"), "description": description, "duration": total},
                  f, indent=2, ensure_ascii=False)
    print(f"[{sid}] 4/5 rendered {final}", flush=True)
    if not upload_flag:
        return final

    print(f"[{sid}] 5/5 upload", flush=True)
    mode = os.getenv("PUBLISH_MODE") or cfg.get("publish", {}).get("mode", "schedule")
    publish_at, privacy = None, "private"
    if mode == "schedule":
        taken = []
        for path in glob.glob(os.path.join(REPO_DIR, "scripts", "done", "*.json")):
            with open(path, encoding="utf-8") as f:
                pat = json.load(f).get("published", {}).get("publish_at")
            if pat:
                taken.append(pat)
        m = re.match(r"(\d{4}-\d{2}-\d{2})-", sid)
        publish_at = upload.next_slot(fmt, cfg, taken, min_date=m.group(1) if m else None)
    elif mode == "public":
        privacy = "public"
    comment = script.get("comment")
    vid = upload.upload(video=final, meta={"title": script["title"], "description": description,
                                           "tags": script.get("tags", [])},
                        publish_at=publish_at, privacy=privacy, thumb=thumb, srt=srt,
                        playlist=script.get("playlist"),
                        comment=comment if privacy == "public" else None)
    script["published"] = {"video_id": vid, "publish_at": publish_at, "url": f"https://youtu.be/{vid}",
                           "comment": comment, "comment_posted": privacy == "public"}
    with open(script_path, "w", encoding="utf-8") as f:
        json.dump(script, f, indent=2, ensure_ascii=False)
    if not no_move:
        os.makedirs(os.path.join(REPO_DIR, "scripts", "done"), exist_ok=True)
        os.replace(script_path, os.path.join(REPO_DIR, "scripts", "done", f"{sid}.json"))
    studio = f"https://studio.youtube.com/video/{vid}/edit"
    when = privacy
    if publish_at:
        ist = datetime.fromisoformat(publish_at.replace("Z", "+00:00")).astimezone(timezone(timedelta(hours=5, minutes=30)))
        when = "scheduled " + ist.strftime("%Y-%m-%d %H:%M IST")
    notify(f"{'Short' if fmt == 'short' else 'Long'} {when} | {script['title']}\n{studio}", click=studio)
    return final


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("--upload", action="store_true")
    ap.add_argument("--no-move", action="store_true")
    a = ap.parse_args()
    try:
        run(a.script, a.upload, a.no_move)
    except Exception as e:
        if os.getenv("FINAL_ATTEMPT", "1") != "0":
            notify(f"Run failed for {os.path.basename(a.script)}: {str(e)[:300]}")
        raise
