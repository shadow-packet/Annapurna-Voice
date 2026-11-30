"""Export the video's voice clips for the in-app guided demo.

Reads _preview/video/manifest.json (from plan.py) + video/script.json and writes:
  web/public/demo/<id>.mp3     small mono MP3s (same Sarvam voices as the video)
  web/src/demo/clips.json      id → role, text, English subtitle, duration

Usage: python video/export_demo.py
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
M = json.loads((ROOT / "_preview" / "video" / "manifest.json").read_text(encoding="utf-8"))
S = json.loads((ROOT / "video" / "script.json").read_text(encoding="utf-8"))
AUDIO = ROOT / "web" / "public" / "demo"
DATA = ROOT / "web" / "src" / "demo" / "clips.json"


def main() -> None:
    AUDIO.mkdir(parents=True, exist_ok=True)
    DATA.parent.mkdir(parents=True, exist_ok=True)
    out: dict[str, dict] = {}
    for grp in ("narration", "lines", "replies"):
        for cid, c in M[grp].items():
            role = c.get("role") or S.get("lines", {}).get(cid, {}).get("role", "narrator")
            en = c.get("en", "")
            if grp == "lines":
                en = S["lines"][cid]["en"]
            if grp == "replies":
                en = S.get("reply_en", {}).get(cid, en)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", c["file"], "-ac", "1", "-ar", "24000", "-b:a", "48k", str(AUDIO / f"{cid}.mp3")], check=True)
            out[cid] = {"role": role, "text": c["text"], "en": en, "dur": round(c["dur"], 2)}
    DATA.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    size = sum(f.stat().st_size for f in AUDIO.glob("*.mp3"))
    print(f"{len(out)} clips → {AUDIO} ({size / 1e6:.2f} MB), {DATA}")


if __name__ == "__main__":
    main()
