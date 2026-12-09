"""Audio and final assembly: per-line padding, narration concat, UI sound effects, and the final mux of the
rendered (silent) animation with narration, music bed and SFX.

Ported from lorevid video.py (pad_audio, concat_audio, sfx, the audio half of render). lorevid's picture code
(beat clips, Ken Burns, wiki framing) does not apply: here the animation engine renders the whole picture track.
"""
import os
import subprocess

VOICE_FX = (
    "highpass=f=80,"
    "equalizer=f=3000:t=q:w=1.5:g=2.0,"
    "equalizer=f=7000:t=q:w=2.0:g=-2.5,"
    "acompressor=threshold=-18dB:ratio=3:attack=10:release=120"
)


def run(cmd):
    if cmd[0] in ("ffmpeg", "ffprobe"):
        cmd = [cmd[0], "-hide_banner", "-loglevel", "error", *cmd[1:]]
    p = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if p.returncode:
        raise RuntimeError(f"{cmd[0]} failed:\n" + p.stderr[-2000:])


def pad_audio(wav, seconds, out):
    run(["ffmpeg", "-y", "-i", wav, "-af", f"{VOICE_FX},apad=whole_dur={seconds:.3f},aresample=48000", "-ac", "2", out])


def concat_audio(wavs, out):
    lst = out + ".concat.txt"
    with open(lst, "w", encoding="utf-8") as f:
        f.writelines(f"file '{os.path.abspath(w)}'\n" for w in wavs)
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c:a", "pcm_s16le", out])
    os.remove(lst)


# Tech explainers use small UI sounds (a soft pop when a box appears, a tick per packet hop, a whoosh on a scene
# change) instead of lorevid's cinematic hits and risers. All synthesized, so there is nothing to license.
SFX = {
    "pop": ("aevalsrc=0.6*sin(2*PI*(900-500*t)*t)*exp(-30*t):s=48000:d=0.18", "volume=0.5"),
    "tick": ("aevalsrc=0.5*sin(2*PI*2200*t)*exp(-90*t):s=48000:d=0.06", "volume=0.35"),
    "whoosh": ("anoisesrc=d=0.35:c=pink:r=48000", "bandpass=f=1200:w=800,afade=t=in:d=0.15,afade=t=out:st=0.15:d=0.20,volume=0.3"),
    "error": ("aevalsrc=0.4*sin(2*PI*180*t)*exp(-6*t)+0.3*sin(2*PI*190*t)*exp(-6*t):s=48000:d=0.35", "volume=0.45"),
    "ding": ("aevalsrc=0.5*sin(2*PI*1320*t)*exp(-7*t)+0.25*sin(2*PI*1980*t)*exp(-9*t):s=48000:d=0.6", "volume=0.4"),
}


def sfx(kind, out):
    if os.path.exists(out) and os.path.getsize(out) > 100:
        return out
    src, af = SFX.get(kind, SFX["pop"])
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    run(["ffmpeg", "-y", "-f", "lavfi", "-i", src, "-af", f"{af},aformat=channel_layouts=stereo", out])
    return out


def mux(video, narration, out, duration, fmt, music=None, sfx_events=()):
    """video: the engine's silent render. music: music.bed() output, already leveled under the voice.
    sfx_events: [(seconds, wav, volume)]. Loudness targets: -14 LUFS Shorts, -16 long (as lorevid)."""
    cmd = ["ffmpeg", "-y", "-i", video, "-i", narration]
    fc, mix, n = [], [], 2
    if music and os.path.exists(music):
        cmd += ["-i", music]
        fc.append("[1:a]asplit=2[narr][sc]")
        fc.append(f"[{n}:a][sc]sidechaincompress=threshold=0.06:ratio=2.5:attack=30:release=350:makeup=1[mus]")
        mix += ["[narr]", "[mus]"]
        n += 1
    else:
        mix.append("[1:a]")
    for k, (t, path, vol) in enumerate(sfx_events):
        if t >= duration or not os.path.exists(path):
            continue
        ms = max(0, int(round(t * 1000)))
        cmd += ["-i", path]
        fc.append(f"[{n}:a]volume={vol:.2f},adelay={ms}|{ms},aformat=channel_layouts=stereo[s{k}]")
        mix.append(f"[s{k}]")
        n += 1
    target = -14 if fmt == "short" else -16
    head = f"{''.join(mix)}amix=inputs={len(mix)}:duration=first:normalize=0," if len(mix) > 1 else f"{mix[0]}"
    fc.append(f"{head}loudnorm=I={target}:TP=-1.5,aresample=48000,atrim=0:{duration:.3f},asetpts=PTS-STARTPTS[a]")
    cmd += ["-filter_complex", ";".join(fc), "-map", "0:v", "-map", "[a]", "-c:v", "copy",
            "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out]
    run(cmd)
