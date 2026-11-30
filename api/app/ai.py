"""Optional AI layer on Groq (OpenAI-compatible API). Needs GROQ_API_KEY.

Guardrails:
* The rule parser runs first; AI is consulted only when rules don't understand.
* Every number the AI returns must also be found in the spoken text by our own
  number parser, or the AI answer is rejected.
* AI may add a safety flag but can never clear one. Quantities, scores and
  alerts are always computed in code.
"""

from __future__ import annotations

import json
import os
from typing import Any

import httpx

from . import dialog
from .numbers import find_numbers
from .parser import Parsed
from .textnorm import tokenize

BASE = os.getenv("GROQ_BASE_URL", "https://api.groq.com/openai/v1")
MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
STT_MODEL = os.getenv("GROQ_STT_MODEL", "whisper-large-v3")
TIMEOUT = float(os.getenv("GROQ_TIMEOUT", "20"))

STT_PROMPT = ("मिड-डे मील, हाजिरी: पहली 28, दूसरी 31, बालवाटिका। चावल, अरहर दाल, मूंग दाल, काला चना, सब्ज़ी, तेल, "
              "नमक, आटा, रोटी, खिचड़ी, पुलाव, सांभर। सवा, साढ़े, पौने, डेढ़, ढाई किलो, ग्राम, भगोना, कटोरी। "
              "ले लिया, आगे क्या, बचा, चखा, ठीक है, हाँ, नहीं।")


def key() -> str | None:
    k = os.getenv("GROQ_API_KEY", "").strip()
    return k if k and not k.startswith("your_") else None


def enabled() -> bool:
    return key() is not None


def _post(path: str, **kwargs: Any) -> dict:
    with httpx.Client(timeout=TIMEOUT) as c:
        r = c.post(f"{BASE}{path}", headers={"Authorization": f"Bearer {key()}"}, **kwargs)
        r.raise_for_status()
        return r.json()


def chat(messages: list[dict], schema: dict | None = None, tools: list[dict] | None = None,
         max_tokens: int = 1200) -> dict:
    body: dict[str, Any] = {"model": MODEL, "messages": messages, "max_tokens": max_tokens, "temperature": 0.2}
    if schema:
        body["response_format"] = {"type": "json_schema",
                                   "json_schema": {"name": "result", "strict": True, "schema": schema}}
    if tools:
        body["tools"] = tools
    return _post("/chat/completions", json=body)["choices"][0]["message"]


# ---------------------------------------------------------------- speech to text

def transcribe(audio: bytes, filename: str, lang: str = "hi") -> str:
    files = {"file": (filename, audio)}
    data = {"model": STT_MODEL, "language": lang, "prompt": STT_PROMPT if lang == "hi" else "", "temperature": "0",
            "response_format": "json"}
    return str(_post("/audio/transcriptions", files=files, data=data).get("text", "")).strip()


# ---------------------------------------------------------------- understanding

_NULLABLE_INT = {"type": ["integer", "null"]}
_NULLABLE_NUM = {"type": ["number", "null"]}
_NULLABLE_STR = {"type": ["string", "null"]}
UNDERSTAND_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["intent", "classes", "item", "qty", "unit", "dish", "sentiment", "issues", "danger", "hungry"],
    "properties": {
        "intent": {"type": "string", "enum": ["attendance", "correction", "confirm", "deny", "stock_receive",
                                              "stock_issue", "plan", "next_step", "repeat", "tasting", "leftover",
                                              "feedback", "help", "unknown"]},
        "classes": {"type": "array", "items": {
            "type": "object", "additionalProperties": False, "required": ["grade", "count"],
            "properties": {"grade": {"type": "integer"}, "count": {"type": "integer"}}}},
        "item": {"type": ["string", "null"], "enum": ["rice", "wheat", "turdal", "mungdal", "chana", "veg", "oil",
                                                      "salt", None]},
        "qty": _NULLABLE_NUM,
        "unit": {"type": ["string", "null"], "enum": ["kg", "g", "l", "katori", "bhagona", "balti", None]},
        "dish": {"type": ["string", "null"], "enum": ["rice", "pulse", "main", "veg", "roti", "food", None]},
        "sentiment": _NULLABLE_INT,
        "issues": {"type": "array", "items": {"type": "string", "enum": [
            "salty", "spicy", "undercooked", "burnt", "watery", "cold", "bland", "less_food", "hungry"]}},
        "danger": {"type": "array", "items": {"type": "string", "enum": [
            "insect", "lizard", "smell", "rotten", "sick", "stomach"]}},
        "hungry": {"type": ["boolean", "null"]},
    },
}

SYSTEM_UNDERSTAND = """You convert one spoken sentence from an Indian government school kitchen into JSON.
Speakers: teacher (attendance per class, tasting, stock received), cook (taking out stock, steps, leftovers),
parent (feedback about the school meal). Speech is Hindi, English or mixed and may be mis-transcribed.
Grades: 0 = Bal Vatika, 1-8 = classes. Only use numbers that are actually spoken. If unsure, intent = "unknown".
danger = food-safety words only (insects, lizard, bad smell, rotten, vomiting/illness, stomach pain).
sentiment: 1 good, 0 mixed/neutral, -1 bad. Never invent data."""


def _numbers_ok(text: str, values: list[float]) -> bool:
    spoken = {round(s.value, 2) for s in find_numbers(tokenize(text))}
    return all(round(v, 2) in spoken for v in values)


def understand(text: str, role: str, context: dict) -> Parsed | None:
    if not enabled():
        return None
    try:
        msg = chat([{"role": "system", "content": SYSTEM_UNDERSTAND},
                    {"role": "user", "content": json.dumps({"speaker": role, "context": context, "said": text},
                                                           ensure_ascii=False)}],
                   schema=UNDERSTAND_SCHEMA, max_tokens=600)
        data = json.loads(msg.get("content") or "{}")
    except Exception as exc:  # network, quota, bad JSON → stay with rules
        print("AI understand failed:", exc)
        return None
    if data.get("intent") in (None, "unknown"):
        return None
    classes = {int(c["grade"]): int(c["count"]) for c in data.get("classes", []) if 0 <= c["grade"] <= 8}
    nums = list(classes.values()) + ([data["qty"]] if data.get("qty") is not None else [])
    if not _numbers_ok(text, nums):
        print("AI answer rejected: numbers not in speech", nums)
        return None
    p = Parsed(intent=data["intent"], text=text, classes=classes, class_order=list(classes), item=data.get("item"),
               qty=data.get("qty"), unit=data.get("unit"), dish=data.get("dish"), sentiment=data.get("sentiment"),
               issues=list(data.get("issues", [])), danger=list(data.get("danger", [])), hungry=data.get("hungry"),
               source="ai", confidence=0.8)
    if p.qty is not None and p.unit in (None, "kg", "g", "l"):
        p.qty_kg = p.qty / 1000 if p.unit == "g" else p.qty
    if p.danger and role in ("teacher", "cook"):
        p.intent, p.tasting = "tasting", "hold"
    elif p.intent == "tasting":
        p.tasting = "issue" if (p.issues or p.sentiment == -1) else "ok"
    if role == "parent":
        p.intent = "feedback"
    return p


# ---------------------------------------------------------------- parent call voice

# Demo switch: recordings use the deterministic rules reply so a take can be reproduced exactly.
CALL_REPLY_AI = True


def call_reply(call: dict, said: str, parsed: Parsed, lang: str) -> str | None:
    """One warm, specific acknowledgement sentence (the next question is fixed)."""
    if not enabled() or not CALL_REPLY_AI:
        return None
    try:
        msg = chat([{"role": "system", "content": (
            "You are Annapurna, a warm voice assistant calling a parent about today's school mid-day meal. "
            f"Reply in {'simple spoken Hindi (Devanagari)' if lang == 'hi' else 'simple English'} with ONE short "
            "sentence (max 18 words) that shows you understood what they said. Do not ask a question. "
            "Do not promise anything specific. No emojis.")},
            {"role": "user", "content": json.dumps({"parent_said": said, "understood": {
                "dish": parsed.dish, "issues": parsed.issues, "sentiment": parsed.sentiment}}, ensure_ascii=False)}],
            max_tokens=400)
        text = (msg.get("content") or "").strip().strip('"')
        return text if 0 < len(text) < 220 else None
    except Exception as exc:
        print("AI call reply failed:", exc)
        return None


# ---------------------------------------------------------------- Ask Annapurna (tools over real data)

TOOLS = [
    {"type": "function", "function": {
        "name": "get_today", "description": "Today's meal: attendance, dish, quantities, tasting, leftovers, % eaten, "
        "nutrition per child, parent feedback summary, Food Truth Score, alerts, stock balances.",
        "parameters": {"type": "object", "properties": {}, "required": []}}},
    {"type": "function", "function": {
        "name": "get_history", "description": "Daily rows for the last N school days: date, dish, children fed, "
        "fraction eaten, Food Truth Score, parent calls, positive calls, hungry reports, tasting status, alerts.",
        "parameters": {"type": "object", "properties": {"days": {"type": "integer", "minimum": 1, "maximum": 60}},
                       "required": ["days"]}}},
    {"type": "function", "function": {
        "name": "get_registers", "description": "Recent register entries: stock received/issued, tasting entries, "
        "parent feedback (with issues), attendance by class.",
        "parameters": {"type": "object", "properties": {}, "required": []}}},
]

SYSTEM_ASK = """You are Annapurna, the voice assistant of a government school's PM POSHAN mid-day meal.
A head teacher or block officer asks a question by voice. Use the tools to look up real data, then answer in
at most 2 short spoken sentences (under 35 words) {lang}. Use exact numbers from the tools, rounded naturally.
Talk only about today unless the question asks about other days. If data is missing, say so. Never guess. No markdown, lists, emojis, symbols like ≈, or brackets — it is read aloud."""


def ask(question: str, lang: str, tool_impl: dict) -> dict:
    if not enabled():
        return {"answer": None, "error": "key_not_set", "tools": []}
    messages: list[dict] = [
        {"role": "system", "content": SYSTEM_ASK.format(
            lang="in simple Hindi (Devanagari)" if lang == "hi" else "in simple English")},
        {"role": "user", "content": question}]
    used: list[str] = []
    try:
        for _ in range(4):
            msg = chat(messages, tools=TOOLS, max_tokens=1500)
            calls = msg.get("tool_calls") or []
            if not calls:
                return {"answer": (msg.get("content") or "").strip(), "error": None, "tools": used}
            messages.append({"role": "assistant", "content": msg.get("content") or "", "tool_calls": calls})
            for call in calls:
                name = call["function"]["name"]
                args = json.loads(call["function"].get("arguments") or "{}")
                used.append(name)
                result = tool_impl[name](**args) if name in tool_impl else {"error": "unknown tool"}
                messages.append({"role": "tool", "tool_call_id": call["id"], "name": name,
                                 "content": json.dumps(result, ensure_ascii=False, default=str)[:12000]})
        return {"answer": None, "error": "too_many_steps", "tools": used}
    except Exception as exc:
        print("AI ask failed:", exc)
        return {"answer": None, "error": "ai_failed", "tools": used}


def briefing(snapshot: dict, history: list[dict], lang: str) -> str | None:
    if not enabled():
        return None
    facts = {k: snapshot.get(k) for k in ("date", "dish", "attendance", "tasting", "eaten", "score", "alerts", "tip")}
    facts["feedback"] = {k: snapshot["feedback"][k] for k in ("calls", "positive", "negative", "hungry", "urgent",
                                                              "issues")}
    facts["last_7_days"] = history[-7:]
    try:
        msg = chat([{"role": "system", "content": (
            "Write a 30-second spoken daily briefing for a school head teacher about today's mid-day meal, "
            f"{'in simple Hindi (Devanagari)' if lang == 'hi' else 'in simple English'}. 4-5 short sentences. "
            "Use only the numbers given; say percentages as whole numbers. Start with the most important alert "
            "if any. End with one practical action for tomorrow. No markdown, no emojis.")},
            {"role": "user", "content": json.dumps(facts, ensure_ascii=False, default=str)}], max_tokens=900)
        return (msg.get("content") or "").strip() or None
    except Exception as exc:
        print("AI briefing failed:", exc)
        return None


# Register hooks with the dialog engine.
dialog.AI_UNDERSTAND = understand
dialog.AI_CALL_REPLY = call_reply
