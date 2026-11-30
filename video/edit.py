"""Pass 3 — edit the take into the final video.

Cuts take.mp4 into shots (using the black→white sync flash to map wall-clock events to video time),
speeds up the fast segment, places every voice clip on the timeline, burns English subtitles + role labels,
adds a soft music bed that ducks under speech, and normalises loudness for YouTube.

Usage: python video/edit.py   →   _preview/video/annapurna-voice-demo.mp4
"""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_preview" / "video"
TAKE = OUT / "take.mp4"
FINAL = OUT / "annapurna-voice-demo.mp4"
M = json.loads((OUT / "manifest.json").read_text(encoding="utf-8"))
E = json.loads((OUT / "events.json").read_text(encoding="utf-8"))
SCRIPT = json.loads((ROOT / "video" / "script.json").read_text(encoding="utf-8"))
SPEAKER = {"teacher": "TEACHER", "cook": "COOK", "parent": "PARENT", "annapurna": "ANNAPURNA"}

# ---- editorial decisions (keep the cut under 3:00 without re-filming)
DROP_SHOTS = {"day"}                       # the "09:40 · TEACHER" label already opens the day
CARD_LEN = {"title": 2.1}                  # seconds of a card to keep
HEAD_TRIM = {"questions": 0.5, "close": 0.6}
TAIL_KEEP = {"kitchen": 0.7, "leftover": 0.8, "dash": 1.1, "close": 1.0}   # seconds after the last voice
DEFAULT_TAIL = 0.3
DROP_AUDIO = {"r_t3", "r_p1b", "n_kitchen"}            # cut out (with their screen time) — the visuals speak for themselves
RING_CUT = 1.8                             # shorten the phone ringing before the call greeting
MAX_GAP, GAP_KEEP = 1.2, (0.45, 0.3)      # dead air longer than this inside a demo shot → keep only head/tail
DEMO = ["teacher", "kitchen", "leftover", "calls", "dash"]
STAGES = ["09:40  Attendance", "10:15  Cooking", "14:00  Leftovers", "18:30  Parent calls", "19:00  Report"]


def run(cmd: list[str]) -> str:
    return subprocess.run(cmd, check=True, capture_output=True, text=True).stderr


def sync_offset() -> float:
    """Video time of the black→white flash, minus its wall-clock time (seconds)."""
    log = run(["ffmpeg", "-hide_banner", "-i", str(TAKE), "-t", "90", "-vf", "blackdetect=d=0.3:pix_th=0.10", "-an", "-f", "null", "-"])
    # the sync flash is the ~2.5 s black page; skip the empty display shown before Chrome opens
    blacks = [(float(a), float(b)) for a, b in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", log)]
    flash = [b for a, b in blacks if b - a >= 2.0]
    if not flash:
        raise SystemExit("sync flash not found")
    m = type("M", (), {"group": lambda self, _: str(flash[-1])})()  # the flash is the last long black before content
    t_sync = next(e["t"] for e in E if e["type"] == "sync") / 1000
    return float(m.group(1)) - t_sync


def voice_dur(e: dict) -> float:
    grp = {"narr": "narration", "line": "lines", "reply": "replies"}[e["type"]]
    return M[grp][e["id"]]["dur"]


def segments() -> list[dict]:
    """Shots as lists of kept wall-clock intervals, after the editorial trims and jump cuts above."""
    segs, open_ = [], {}
    for e in E:
        if e["type"] == "shot_start":
            open_[e["id"]] = e
        elif e["type"] == "shot_end":
            s = open_.pop(e["id"])
            if e["id"] in DROP_SHOTS:
                continue
            a, b = s["t"] / 1000, e["t"] / 1000
            voices = [x for x in E if x["type"] in ("narr", "line", "reply") and x.get("shot") == e["id"]]
            cuts = []
            for v in voices:
                if v["id"] in DROP_AUDIO:
                    nxt = next((x["t"] / 1000 for x in voices if x["t"] > v["t"]), None)
                    cuts.append((v["t"] / 1000, nxt if nxt else b))
                if v["id"] == "r_call_greet" and RING_CUT:
                    cuts.append((v["t"] / 1000 - RING_CUT - 0.5, v["t"] / 1000 - 0.5))
            kept = [x for x in voices if x["id"] not in DROP_AUDIO]
            if e["id"] in CARD_LEN:
                b = min(b, a + CARD_LEN[e["id"]])
            elif kept:
                b = min(b, max(x["t"] / 1000 + voice_dur(x) for x in kept) + TAIL_KEEP.get(e["id"], DEFAULT_TAIL))
            a += HEAD_TRIM.get(e["id"], 0)
            if e["id"] in DEMO and kept:
                spans = sorted((x["t"] / 1000, x["t"] / 1000 + voice_dur(x)) for x in kept)
                for (s0, s1), (n0, _n1) in zip(spans, spans[1:]):
                    if n0 - s1 > MAX_GAP and not any(c0 <= s1 <= c1 for c0, c1 in cuts):
                        cuts.append((s1 + GAP_KEEP[0], n0 - GAP_KEEP[1]))
                        print(f"  trim {e['id']}: {n0 - s1 - sum(GAP_KEEP):.1f}s dead air")
            parts, cur = [], a
            for c0, c1 in sorted(cuts):
                if c0 > cur:
                    parts.append((cur, min(c0, b)))
                cur = max(cur, c1)
            if cur < b:
                parts.append((cur, b))
            segs.append({"id": e["id"], "parts": [p for p in parts if p[1] - p[0] > 0.05], "speed": s.get("speed", 1),
                         "label": s.get("label"), "card": s.get("card", False)})
    return segs


def ass_time(t: float) -> str:
    t = max(0.0, t)
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def chunks(text: str, limit: int = 74) -> list[str]:
    """Split a caption into readable chunks at sentence / clause boundaries."""
    parts = re.split(r"(?<=[.!?:])\s+|(?<=,)\s+", text.strip())
    out, cur = [], ""
    for p in parts:
        if cur and len(cur) + 1 + len(p) > limit:
            out.append(cur)
            cur = p
        else:
            cur = f"{cur} {p}".strip()
    if cur:
        out.append(cur)
    return out


def esc(s: str) -> str:
    return s.replace("{", "(").replace("}", ")").replace("\n", " ")


def make_sfx() -> dict[str, Path]:
    """Small synthesized UI sounds (no external assets): confirm tick, transition whoosh, phone ring, pick-up click."""
    src = {
        "tick": "aevalsrc='0.22*sin(2*PI*1568*t)*exp(-t*38)+0.12*sin(2*PI*2349*t)*exp(-t*55)':d=0.3",
        "whoosh": "anoisesrc=d=0.75:c=pink:a=0.35,bandpass=f=1400:w=1600,volume='0.9*pow(sin(PI*t/0.75),3)':eval=frame",
        # Indian-style double ring (425 Hz, 25 Hz cadence): 0.4 on · 0.2 off · 0.4 on · 2.0 off
        "ring": "aevalsrc='0.16*sin(2*PI*425*t)*(0.6+0.4*sin(2*PI*25*t))*(lt(mod(t,3),0.4)+between(mod(t,3),0.6,1.0))':d=9",
        "pickup": "anoisesrc=d=0.09:c=brown:a=0.5,lowpass=f=1800,volume='exp(-t*45)':eval=frame",
    }
    out = {}
    for k, s in src.items():
        f = OUT / f"sfx_{k}.wav"
        run(["ffmpeg", "-y", "-hide_banner", "-f", "lavfi", "-i", s, "-ar", "44100", "-ac", "2", str(f)])
        out[k] = f
    return out


def strip(timeline: list[dict]) -> list[str]:
    """Day-progress strip along the bottom: thin amber bar fills through the school day, active stage lit."""
    shots = {s["id"]: s for s in timeline}
    demo = [shots[i] for i in DEMO if i in shots]
    if not demo:
        return []
    t0, t1 = demo[0]["out"], demo[-1]["out"] + demo[-1]["len"]
    W, Y, H, n = 1920, 1034, 46, len(STAGES)
    seg = W / n
    rect = lambda x0, y0, x1, y1: f"m {x0:.0f} {y0:.0f} l {x1:.0f} {y0:.0f} l {x1:.0f} {y1:.0f} l {x0:.0f} {y1:.0f}"
    a, b = ass_time(t0), ass_time(t1)
    L = [f"Dialogue: 2,{a},{b},Draw,,0,0,0,,{{\\pos(0,0)\\1c&H1A1A1A&\\1a&H38&\\fad(300,300)\\p1}}{rect(0, Y, W, Y + H)}",
         f"Dialogue: 3,{a},{b},Draw,,0,0,0,,{{\\pos(0,0)\\1c&HFFFFFF&\\1a&HC8&\\fad(300,300)\\p1}}{rect(0, Y, W, Y + 4)}"]
    for i, s in enumerate(demo):
        sa, sb = s["out"], s["out"] + s["len"]
        x0, x1 = seg * i, seg * (i + 1)
        # filled part grows across this stage while it plays, then stays full
        L.append(f"Dialogue: 4,{ass_time(sa)},{ass_time(sb)},Draw,,0,0,0,,{{\\pos(0,0)\\1c&H46A9FF&\\clip(0,0,{x0:.0f},1080)"
                 f"\\t(0,{int((sb - sa) * 1000)},\\clip(0,0,{x1:.0f},1080))\\p1}}{rect(0, Y, W, Y + 4)}")
        for j, name in enumerate(STAGES):
            cx = seg * j + seg / 2
            col, alpha = ("&H46A9FF&", "&H00&") if j == i else ("&HFFFFFF&", "&H20&" if j < i else "&H90&")
            L.append(f"Dialogue: 5,{ass_time(sa)},{ass_time(sb)},Stage,,0,0,0,,{{\\pos({cx:.0f},{Y + H / 2 + 2:.0f})\\1c{col}\\1a{alpha}}}{name.upper()}")
    return L


def main() -> None:
    off = sync_offset()
    segs = segments()
    clips, cursor, timeline, pieces = [], 0.0, [], []
    n = 0
    for s in segs:
        seg_out = cursor
        for (p0, p1) in s["parts"]:
            f = OUT / f"seg_{n:02d}.mp4"
            n += 1
            run(["ffmpeg", "-y", "-hide_banner", "-ss", f"{p0 + off:.3f}", "-to", f"{p1 + off:.3f}", "-i", str(TAKE),
                 "-vf", "setpts=PTS-STARTPTS,fps=30", "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
                 "-pix_fmt", "yuv420p", str(f)])
            clips.append(f)
            pieces.append({"shot": s["id"], "start": p0, "end": p1, "out": cursor})
            cursor += p1 - p0
        timeline.append({**s, "out": seg_out, "len": cursor - seg_out, "speed": 1})
    total = cursor

    # ---- audio events → output timeline
    audio, subs = [], []
    fx = make_sfx()
    out_t = lambda e: next((p["out"] + max(0.0, e["t"] / 1000 - p["start"]) for p in pieces
                            if p["shot"] == e.get("shot") and p["start"] - 0.05 <= e["t"] / 1000 <= p["end"]), None)
    sfx = []
    for e in E:
        if e["type"] == "fx" and out_t(e) is not None:
            sfx.append((out_t(e), e["id"]))
        if e["type"] == "reply" and e["id"] not in DROP_AUDIO and out_t(e) is not None:
            sfx.append((out_t(e) - 0.08, "tick"))
    sfx = sorted(set(sfx))
    pick = next((a for a, k in sfx if k == "pickup"), None)
    for i, (a, k) in enumerate(sfx):
        if k == "ring" and pick:
            sfx[i] = (a, "ring", max(0.4, pick - a - 0.05))
    for s in timeline[1:]:
        if s["id"] in DEMO or s.get("card"):
            sfx.append((s["out"] - 0.35, "whoosh"))
    for e in E:
        if e["type"] not in ("narr", "line", "reply"):
            continue
        t = e["t"] / 1000
        if e["id"] in DROP_AUDIO:
            continue
        piece = next((x for x in pieces if x["shot"] == e.get("shot") and x["start"] - 0.05 <= t <= x["end"]), None)
        if not piece:
            continue
        at = piece["out"] + max(0.0, t - piece["start"])
        grp = {"narr": "narration", "line": "lines", "reply": "replies"}[e["type"]]
        clip = dict(M[grp][e["id"]])
        if e["type"] == "reply" and e["id"] in SCRIPT.get("reply_en", {}):
            clip["en"] = SCRIPT["reply_en"][e["id"]]  # hand-written subtitles
        audio.append((at, clip["file"], clip["dur"], e["type"]))
        if e["type"] == "narr":
            parts = chunks(clip["en"])
            weights = [len(p) for p in parts]
            acc = at
            for p, w in zip(parts, weights):
                d = clip["dur"] * w / sum(weights)
                subs.append(("Narr", acc, acc + d, esc(p)))
                acc += d
        else:
            who = SPEAKER["annapurna"] if e["type"] == "reply" else SPEAKER[SCRIPT["lines"][e["id"]]["role"]]
            text = clip["en"] or ""
            parts = chunks(text, 84) or [""]
            acc = at
            for p in parts:
                d = clip["dur"] * len(p) / max(1, len(text)) if len(parts) > 1 else clip["dur"]
                subs.append(("Dlg", acc, acc + max(d, 1.2), "{\\b1}" + who + "{\\b0}   " + esc(p)))
                acc += d

    # ---- subtitles, role labels, disclosure
    demo_ids = {"teacher", "kitchen", "leftover", "calls", "calls_fast", "dash"}
    lines = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1920", "PlayResY: 1080", "WrapStyle: 0", "",
             "[V4+ Styles]",
             "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
             "Style: Narr,Noto Sans,46,&H00FFFFFF,&H00FFFFFF,&H00000000,&H9A1A1A1A,0,0,0,0,100,100,0,0,3,18,0,2,140,140,96,1",
             "Style: Dlg,Noto Sans,44,&H0046A9FF,&H00FFFFFF,&H00000000,&H9A1A1A1A,0,0,0,0,100,100,0,0,3,18,0,2,140,140,96,1",
             "Style: Label,Noto Sans,30,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00CA4100,1,0,0,0,100,100,1,0,3,14,0,7,48,48,40,1",
             "Style: Note,Noto Sans,20,&H00FFFFFF,&H00FFFFFF,&H00000000,&H801A1A1A,0,0,0,0,100,100,0,0,3,8,0,7,48,48,96,1",
             "Style: Draw,Noto Sans,20,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1",
             "Style: Stage,DM Mono,24,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,1,0,1,0,0,5,0,0,0,1",
             "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
    for style, a, b, text in sorted(subs, key=lambda x: x[1]):
        lines.append(f"Dialogue: 0,{ass_time(a)},{ass_time(b)},{style},,0,0,0,,{text}")
    for s in timeline:
        if s.get("label"):
            lines.append(f"Dialogue: 1,{ass_time(s['out'] + 0.2)},{ass_time(s['out'] + s['len'] - 0.1)},Label,,0,0,0,,{{\\fad(250,200)}}{s['label']}")
        if s["id"] in demo_ids:
            lines.append(f"Dialogue: 1,{ass_time(s['out'])},{ass_time(s['out'] + s['len'])},Note,,0,0,0,,"
                         "Real app · real parser · demo voices generated with Sarvam Bulbul AI")
    lines += strip(timeline)
    (OUT / "subs.ass").write_text("\n".join(lines), encoding="utf-8")

    # ---- video: concat shots, burn subtitles
    (OUT / "concat.txt").write_text("".join(f"file '{c}'\n" for c in clips))
    run(["ffmpeg", "-y", "-hide_banner", "-f", "concat", "-safe", "0", "-i", str(OUT / "concat.txt"),
         "-vf", f"ass={OUT / 'subs.ass'}", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
         str(OUT / "video_only.mp4")])

    # ---- audio: voices at their times + soft music bed ducked under speech
    voice_in, filt = [], []
    for k, (at, f, _d, _t) in enumerate(audio):
        voice_in += ["-i", f]
        ms = int(at * 1000)
        filt.append(f"[{k}:a]aresample=44100,aformat=channel_layouts=stereo,adelay={ms}|{ms}[v{k}]")
    n = len(audio)
    for j, item in enumerate(sfx):
        a, k = item[0], item[1]
        voice_in += ["-i", str(fx[k])]
        ms = int(max(0, a) * 1000)
        trim = f"atrim=0:{item[2]:.2f},afade=t=out:st={max(0, item[2] - 0.15):.2f}:d=0.15," if len(item) > 2 else ""
        filt.append(f"[{n + j}:a]{trim}aresample=44100,aformat=channel_layouts=stereo,adelay={ms}|{ms}[x{j}]")
    filt.append("".join(f"[x{j}]" for j in range(len(sfx))) + f"amix=inputs={len(sfx)}:normalize=0,apad=whole_dur={total:.2f}[fx]")
    filt.append("".join(f"[v{k}]" for k in range(n)) + f"amix=inputs={n}:normalize=0:dropout_transition=0,apad=whole_dur={total:.2f}[voice]")
    # music: gentle A-major pad with slow swell, low-passed, very quiet; ducks whenever someone speaks
    swell = next(s["out"] for s in timeline if s["id"] == "close") + 1.0
    music = (f"aevalsrc='0.05*sin(2*PI*110*t)+0.035*sin(2*PI*164.81*t)+0.03*sin(2*PI*220*t)+0.02*sin(2*PI*277.18*t)"
             f"+0.015*sin(2*PI*329.63*t)':s=44100:d={total:.2f},volume='0.55+0.45*sin(2*PI*t/16)':eval=frame,"
             f"lowpass=f=900,aecho=0.8:0.7:120|240:0.25|0.18,aformat=channel_layouts=stereo,afade=t=in:d=2,"
             f"volume='if(gt(t,{swell:.2f}),0.55+0.9*min(1,(t-{swell:.2f})/1.5),0.55)':eval=frame,afade=t=out:st={total - 2.2:.2f}:d=2.2[music]")
    filt.append(music)
    filt.append("[voice]asplit=2[vmix][vkey]")
    filt.append("[music][vkey]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400[duck]")
    filt.append("[vmix][duck][fx]amix=inputs=3:normalize=0,loudnorm=I=-15:TP=-1.5:LRA=11[aout]")
    (OUT / "audio_graph.txt").write_text(";\n".join(filt))
    run(["ffmpeg", "-y", "-hide_banner", *voice_in, "-filter_complex_script", str(OUT / "audio_graph.txt"),
         "-map", "[aout]", "-c:a", "pcm_s16le", "-ar", "48000", str(OUT / "audio.wav")])

    run(["ffmpeg", "-y", "-hide_banner", "-i", str(OUT / "video_only.mp4"), "-i", str(OUT / "audio.wav"),
         "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
         "-movflags", "+faststart", str(FINAL)])
    print(f"Final: {FINAL}  ({total:.1f}s, {len(timeline)} shots, {len(audio)} voice clips)")
    for s in timeline:
        print(f"  {s['out']:6.1f}s  {s['id']:11s} {s['len']:5.1f}s")


if __name__ == "__main__":
    main()
