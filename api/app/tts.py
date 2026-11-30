"""Natural voices via Sarvam Bulbul (optional, SARVAM_API_KEY). Cached on disk: each line is paid for once."""

from __future__ import annotations

import base64
import hashlib
import os

import httpx

from .db import DATA_DIR

# role -> (speaker, model). Annapurna (assistant + calls) has one consistent voice.
VOICES = {
    "annapurna": ("aparna_hi_customer", "bulbul:v4-flash"),
    "teacher": ("simran_hi_conversation", "bulbul:v4-flash"),
    "cook": ("kavya", "bulbul:v3"),
    "parent": ("ratan", "bulbul:v3"),
    "narrator": ("rohan", "bulbul:v3"),
}
CACHE = DATA_DIR / "tts"


def key() -> str | None:
    k = os.getenv("SARVAM_API_KEY", "").strip()
    return k if k and not k.startswith("your_") else None


def enabled() -> bool:
    return key() is not None


def synthesize(text: str, role: str = "annapurna", lang: str = "hi-IN", pace: float = 1.0) -> bytes:
    speaker, model = VOICES.get(role, VOICES["annapurna"])
    h = hashlib.sha256(f"{speaker}|{model}|{lang}|{pace}|{text}".encode()).hexdigest()[:24]
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / f"{h}.mp3"
    if f.exists():
        return f.read_bytes()
    r = httpx.post("https://api.sarvam.ai/text-to-speech", timeout=60,
                   headers={"api-subscription-key": key() or "", "Content-Type": "application/json"},
                   json={"text": text[:2400], "language_code": lang, "speaker": speaker, "model": model, "pace": pace,
                         "output_audio_codec": "mp3", "speech_sample_rate": 24000})
    r.raise_for_status()
    audio = base64.b64decode(r.json()["audios"][0])
    f.write_bytes(audio)
    return audio
