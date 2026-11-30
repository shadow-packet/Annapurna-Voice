"""Annapurna Voice API. Also serves the built web app (one container, one port)."""

from __future__ import annotations

import base64
import csv
import io
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlmodel import Session

from . import actions, ai, dialog, services as svc, tts
from .menu import DISHES
from .block import block_view
from .db import engine, get_session, init_db
from .parser import parse
from .seed import seed, simulate_calls

WEB_DIST = Path(os.getenv("WEB_DIST", Path(__file__).resolve().parent.parent.parent / "web" / "dist"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    with Session(engine) as s:
        seed(s)
    port = os.getenv("PUBLIC_PORT", os.getenv("PORT", "3000"))
    print(f"\n  ✅ Annapurna Voice is ready → open http://localhost:{port}\n", flush=True)
    yield


app = FastAPI(title="Annapurna Voice", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

Role = Literal["teacher", "cook", "parent", "officer"]
Lang = Literal["hi", "en"]


class ConverseIn(BaseModel):
    session_id: str = Field(min_length=1, max_length=80)
    role: Role
    text: str = Field(max_length=600)
    lang: Lang = "hi"


class ParseIn(BaseModel):
    text: str = Field(max_length=600)
    role: Role = "teacher"
    pending: str | None = None
    call_stage: int | None = None


class CallIn(BaseModel):
    session_id: str = Field(min_length=1, max_length=80)
    lang: Lang = "hi"


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.get("/api/today")
def today(s: Session = Depends(get_session)) -> dict:
    return svc.snapshot(s)


@app.get("/api/history")
def history(days: int = 30, s: Session = Depends(get_session)) -> list[dict]:
    return svc.history(s, min(max(days, 1), 90))


@app.get("/api/registers")
def registers(s: Session = Depends(get_session)) -> dict:
    return svc.registers(s)


@app.get("/api/block")
def block(s: Session = Depends(get_session)) -> dict:
    return block_view(s)


EXPORTS = {
    "attendance": ["date", "dish", "total", "counts"],
    "stock": ["date", "ts", "en", "kind", "qty_kg", "planned_kg", "said"],
    "tasting": ["date", "status", "note", "at"],
    "feedback": ["date", "ts", "dish", "sentiment", "issues", "hungry", "urgent", "said", "source"],
}


@app.get("/api/export/{name}.csv")
def export_csv(name: str, s: Session = Depends(get_session)) -> Response:
    if name not in EXPORTS:
        raise HTTPException(404, "unknown register")
    rows = svc.registers(s, limit=500)[name]
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(EXPORTS[name])
    for r in rows:
        w.writerow([";".join(map(str, r[c])) if isinstance(r.get(c), list) else
                    (" ".join(f"{k}:{v}" for k, v in r[c].items()) if isinstance(r.get(c), dict) else r.get(c, ""))
                    for c in EXPORTS[name]])
    return Response("\ufeff" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="annapurna-{name}-register.csv"'})


@app.post("/api/converse")
def converse(body: ConverseIn, s: Session = Depends(get_session)) -> dict:
    if not body.text.strip():
        raise HTTPException(400, "empty text")
    return dialog.handle(s, body.session_id, body.role, body.text.strip(), body.lang).as_dict()


@app.post("/api/parse")
def parse_only(body: ParseIn) -> dict:
    return parse(body.text, role=body.role if body.role != "officer" else "teacher", pending=body.pending,
                 call_stage=body.call_stage).to_dict()


@app.post("/api/call/start")
def call_start(body: CallIn, s: Session = Depends(get_session)) -> dict:
    dish = DISHES[svc.get_day(s).dish]
    return dialog.start_call(body.session_id, body.lang, dish.hi if body.lang == "hi" else dish.en).as_dict()


@app.get("/api/calls/plan")
def calls_plan(n: int = 5, s: Session = Depends(get_session)) -> list[dict]:
    return actions.call_plan(s, min(max(n, 1), 10))


class DoneIn(BaseModel):
    id: str = Field(min_length=1, max_length=120)


@app.post("/api/actions/done")
def action_done(body: DoneIn, s: Session = Depends(get_session)) -> dict:
    actions.mark_done(s, svc.today(), body.id)
    return svc.snapshot(s)


class TtsIn(BaseModel):
    text: str = Field(min_length=1, max_length=2400)
    role: Literal["annapurna", "teacher", "cook", "parent", "narrator"] = "annapurna"
    lang: Literal["hi-IN", "en-IN"] = "hi-IN"


@app.post("/api/tts")
def speak(body: TtsIn) -> Response:
    if not tts.enabled():
        raise HTTPException(503, "SARVAM_API_KEY not set")
    try:
        return Response(tts.synthesize(body.text, body.role, body.lang), media_type="audio/mpeg")
    except httpx.HTTPError as exc:
        raise HTTPException(502, f"tts failed: {exc}") from exc


@app.post("/api/demo/reset")
def demo_reset(s: Session = Depends(get_session)) -> dict:
    svc.reset_day(s)
    dialog.reset_states()
    return svc.snapshot(s)


class FlagsIn(BaseModel):
    ai_call_reply: bool = True


@app.post("/api/demo/flags")
def demo_flags(body: FlagsIn) -> dict:
    ai.CALL_REPLY_AI = body.ai_call_reply
    return {"ai_call_reply": ai.CALL_REPLY_AI}


@app.post("/api/demo/backdate")
def demo_backdate(s: Session = Depends(get_session)) -> dict:
    """Demo only: move today's event times onto the story schedule (09:40 attendance … 18:30 calls)."""
    svc.backdate_today(s)
    return svc.snapshot(s)


@app.post("/api/demo/simulate-calls")
def demo_calls(n: int = 6, s: Session = Depends(get_session)) -> dict:
    simulate_calls(s, min(max(n, 1), 8))
    return svc.snapshot(s)


# ---- providers, speech, AI ----------------------------------------------------

def _wispr_key() -> str | None:
    k = os.getenv("WISPR_API_KEY", "").strip()
    return k if k and not k.startswith("your_") else None


@app.get("/api/providers")
def providers() -> dict:
    return {
        "ai": {"groq": ai.enabled(), "model": ai.MODEL if ai.enabled() else None},
        "stt": {"browser": True, "groq": ai.enabled(), "wispr": _wispr_key() is not None,
                "groq_model": ai.STT_MODEL},
        "tts": {"browser": True, "sarvam": tts.enabled()},
    }


@app.post("/api/stt")
async def stt(audio: UploadFile = File(...), provider: str = Form("groq"), lang: str = Form("hi")) -> dict:
    data = await audio.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "audio too large")
    if provider == "wispr":
        if not _wispr_key():
            raise HTTPException(503, "WISPR_API_KEY not set")
        try:
            async with httpx.AsyncClient(timeout=30) as c:
                r = await c.post("https://platform-api.wisprflow.ai/api/v1/dash/api",
                                 headers={"Authorization": f"Bearer {_wispr_key()}"},
                                 json={"audio": base64.b64encode(data).decode(), "language": [lang],
                                       "context": {"app": {"type": "other"}, "dictionary_context": [
                                           "हाजिरी", "बालवाटिका", "अरहर", "भगोना", "कटोरी", "खिचड़ी"]}})
                r.raise_for_status()
                return {"text": r.json().get("text", ""), "provider": "wispr"}
        except httpx.HTTPError as exc:
            raise HTTPException(502, f"wispr failed: {exc}") from exc
    if not ai.enabled():
        raise HTTPException(503, "GROQ_API_KEY not set")
    try:
        return {"text": ai.transcribe(data, audio.filename or "speech.wav", lang), "provider": "groq"}
    except httpx.HTTPError as exc:
        raise HTTPException(502, f"groq stt failed: {exc}") from exc


class AskIn(BaseModel):
    question: str = Field(min_length=1, max_length=400)
    lang: Lang = "hi"


@app.post("/api/ask")
def ask_annapurna(body: AskIn, s: Session = Depends(get_session)) -> dict:
    tools = {
        "get_today": lambda: svc.snapshot(s),
        "get_history": lambda days=14: svc.history(s, min(max(int(days), 1), 60)),
        "get_registers": lambda: {k: v[:25] for k, v in svc.registers(s).items() if k != "voice"},
    }
    out = ai.ask(body.question, body.lang, tools)
    if out["answer"]:
        svc.log(s, "officer", body.question, "ask", out["answer"], "ai")
    return out


def _template_briefing(snap: dict, lang: str) -> str:
    a, sc = snap["attendance"], snap["score"]
    eaten = f"{round(snap['eaten'] * 100)}%" if snap["eaten"] is not None else None
    critical = [x for x in snap["alerts"] if x["severity"] == "critical"]
    if lang == "hi":
        parts = [f"आज {a['total']} बच्चों को {snap['dish']['hi']} परोसा गया।" if a["at"] else "आज की हाजिरी अभी नहीं आई।"]
        if critical:
            parts.append("ज़रूरी: " + critical[0]["hi"] + "।")
        if eaten:
            parts.append(f"बच्चों ने लगभग {eaten} खाना खाया।")
        if snap["feedback"]["calls"]:
            parts.append(f"{snap['feedback']['calls']} माता-पिता से बात हुई, {snap['feedback']['positive']} ने अच्छा बताया।")
        parts.append(f"आज का फ़ूड ट्रुथ स्कोर {sc['total']} है।")
        return " ".join(parts)
    parts = [f"Today {a['total']} children were served {snap['dish']['en']}." if a["at"] else "Attendance is not in yet."]
    if critical:
        parts.append("Important: " + critical[0]["en"] + ".")
    if eaten:
        parts.append(f"Children ate about {eaten} of the food.")
    if snap["feedback"]["calls"]:
        parts.append(f"{snap['feedback']['calls']} parents called back, {snap['feedback']['positive']} were happy.")
    parts.append(f"Today's Food Truth Score is {sc['total']}.")
    return " ".join(parts)


@app.get("/api/briefing")
def briefing(lang: Lang = "hi", s: Session = Depends(get_session)) -> dict:
    snap = svc.snapshot(s)
    text = ai.briefing(snap, svc.history(s, 14), lang)
    return {"text": text or _template_briefing(snap, lang), "source": "ai" if text else "template"}


# ---- web app (built React) ---------------------------------------------------
if (WEB_DIST / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path.startswith("api/"):
            raise HTTPException(404)
        f = WEB_DIST / path
        if path and f.is_file():
            return FileResponse(f)
        return FileResponse(WEB_DIST / "index.html")
