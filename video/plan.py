"""Pass 1 — plan the video.

Runs the golden school day through the real API, captures every exact reply Annapurna gives,
generates every voice line with Sarvam Bulbul, measures durations, and writes manifest.json.
The day is reset afterwards so pass 2 (record.mjs) reproduces the same replies on camera.

Usage: python video/plan.py   (app must be running on http://localhost:3000)
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_preview" / "video"
AUDIO = OUT / "audio"
API = "http://localhost:3000/api"
SCRIPT = json.loads((ROOT / "video" / "script.json").read_text(encoding="utf-8"))
ENV = dict(l.split("=", 1) for l in (ROOT / ".env").read_text().splitlines() if re.match(r"^[A-Z_]+=", l))

# role -> (speaker, model, language, pace)
VOICES = {
    "annapurna": ("aparna_hi_customer", "bulbul:v4-flash", "hi-IN", 1.08),
    "teacher": ("simran_hi_conversation", "bulbul:v4-flash", "hi-IN", 1.35),
    "cook": ("kavya", "bulbul:v3", "hi-IN", 1.0),
    "parent": ("ratan", "bulbul:v3", "hi-IN", 1.0),
    "narrator": ("rohan", "bulbul:v3", "en-IN", 1.12),
}


def tts(text: str, role: str, name: str) -> dict:
    speaker, model, lang, pace = VOICES[role]
    f = AUDIO / f"{name}.mp3"
    meta = AUDIO / f"{name}.json"
    key = {"text": text, "speaker": speaker, "model": model, "pace": pace}
    if not (f.exists() and meta.exists() and json.loads(meta.read_text()) == key):
        r = httpx.post("https://api.sarvam.ai/text-to-speech", timeout=90,
                       headers={"api-subscription-key": ENV["SARVAM_API_KEY"].strip(), "Content-Type": "application/json"},
                       json={"text": text, "language_code": lang, "speaker": speaker, "model": model, "pace": pace,
                             "output_audio_codec": "mp3", "speech_sample_rate": 44100})
        r.raise_for_status()
        import base64
        f.write_bytes(base64.b64decode(r.json()["audios"][0]))
        meta.write_text(json.dumps(key))
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)]))
    return {"file": str(f), "dur": round(dur, 3), "role": role, "text": text}


def translate(lines: dict[str, str]) -> dict[str, str]:
    """English subtitles for Annapurna's replies (Groq)."""
    prompt = ("Translate each Hindi line to short, natural spoken English for video subtitles. Keep numbers as digits, "
              "keep 'kg'. Return ONLY a JSON object with the same keys.\n" + json.dumps(lines, ensure_ascii=False))
    r = httpx.post("https://api.groq.com/openai/v1/chat/completions", timeout=60,
                   headers={"Authorization": f"Bearer {ENV['GROQ_API_KEY'].strip()}"},
                   json={"model": "openai/gpt-oss-120b", "messages": [{"role": "user", "content": prompt}],
                         "response_format": {"type": "json_object"}, "temperature": 0})
    r.raise_for_status()
    return json.loads(r.json()["choices"][0]["message"]["content"])


def main() -> None:
    AUDIO.mkdir(parents=True, exist_ok=True)
    c = httpx.Client(base_url=API, timeout=60)
    c.post("/demo/flags", json={"ai_call_reply": False})
    c.post("/demo/reset")

    def say(role: str, text: str, sid: str) -> str:
        r = c.post("/converse", json={"session_id": sid, "role": role, "text": text, "lang": "hi"})
        r.raise_for_status()
        return r.json()["reply"]

    L = SCRIPT["lines"]
    replies: dict[str, str] = {}
    for k in ("t1", "t2", "t3"):
        replies[f"r_{k}"] = say("teacher", L[k]["hi"], "plan-teacher")
    for k in ("c1", "c3"):
        replies[f"r_{k}"] = say("cook", L[k]["hi"], "plan-cook")
    for line in SCRIPT["offcam"]["cook_rest"]:
        say("cook", line, "plan-cook")
    say("teacher", SCRIPT["offcam"]["tasting"], "plan-teacher-2")
    for k in ("c4", "c5"):
        replies[f"r_{k}"] = say("cook", L[k]["hi"], "plan-cook")
    # calls: the first one is on camera with voices; the rest run fast without audio
    replies["r_call_greet"] = c.post("/call/start", json={"session_id": "plan-call-1", "lang": "hi"}).json()["reply"]
    replies["r_p1a"] = say("parent", L["p1a"]["hi"], "plan-call-1")
    replies["r_p1b"] = say("parent", L["p1b"]["hi"], "plan-call-1")
    for i, (a, b) in enumerate(SCRIPT["offcam"]["calls_fast"]):
        c.post("/call/start", json={"session_id": f"plan-call-{i + 2}", "lang": "hi"})
        say("parent", a, f"plan-call-{i + 2}")
        say("parent", b, f"plan-call-{i + 2}")
    ask = c.post("/ask", json={"question": L["ask"]["hi"], "lang": "hi"}).json()
    if not ask.get("answer"):
        sys.exit(f"Ask Annapurna failed: {ask}")
    replies["r_ask"] = ask["answer"]
    snap = c.get("/today").json()

    print("Replies captured:")
    for k, v in replies.items():
        print(f"  {k}: {v}")

    manifest: dict = {"narration": {}, "lines": {}, "replies": {}, "ask_tools": ask.get("tools", []),
                      "summary": {"score": snap["score"]["total"], "eaten": snap["eaten"], "alerts": [a["en"] for a in snap["alerts"]]}}
    for k, text in SCRIPT["narration"].items():
        manifest["narration"][k] = {**tts(text, "narrator", k), "en": text}
    for k, line in L.items():
        manifest["lines"][k] = {**tts(line["hi"], line["role"], k), "en": line["en"]}
    subs = translate(replies)
    for k, text in replies.items():
        manifest["replies"][k] = {**tts(text, "annapurna", k), "en": subs.get(k, "")}

    total = sum(x["dur"] for grp in ("narration", "lines", "replies") for x in manifest[grp].values())
    manifest["speech_seconds"] = round(total, 1)
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    c.post("/demo/reset")
    print(f"\nTotal speech: {total:.1f}s across {sum(len(manifest[g]) for g in ('narration', 'lines', 'replies'))} clips")
    print("Summary after the planned day:", json.dumps(manifest["summary"], ensure_ascii=False))


if __name__ == "__main__":
    main()
