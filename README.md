# Annapurna Voice

**School mid-day meals, run by voice.** A voice-first web app for India's PM POSHAN scheme, built for every Indian language (Hindi + English + Hinglish in this prototype). Press **▶ Watch the demo** on the home page for a guided, voiced walkthrough of one school day.
The cook and the teacher just speak. Annapurna calculates exact quantities, keeps every register,
measures what children actually ate, and calls parents in the evening for honest feedback.

> Built for **India Runs on Voice** (Scaler × Wispr) — theme: **Healthcare access** (child nutrition).

```bash
docker compose up        # → http://localhost:3000  (no .env or keys needed)
```

---

## The problem

- PM POSHAN feeds **~11 crore children in ~10.35 lakh schools** every school day, cooked by
  **24 lakh+ cook-cum-helpers — over 90% women**, many with low literacy. *(Lok Sabha replies, 2025)*
- Norms are fixed per child per day — primary **450 kcal / 12 g protein** (100 g grains, 20 g pulses,
  50 g veg, 5 g oil); upper primary **700 kcal / 20 g protein** (150 / 30 / 75 / 7.5 g). But attendance
  changes daily, so the cook **guesses** quantities → under-serving or waste.
- Registers (attendance, stock, tasting) are on paper and filled late. Guidelines require **2–3 adults,
  including a teacher, to taste the food before serving** and to record it.
- **Nobody measures what children actually ate**, and children rarely complain at school.
  674 children fell ill from contaminated mid-day meals in five years (Govt. reply in Parliament, reported by Outlook India).

Typing and forms don't work in a kitchen: wet hands, eyes on the stove, low literacy. **Voice does.**

## The solution — one daily loop, all by voice

| Time | Who | Says (Hindi / English) | Annapurna does |
|---|---|---|---|
| 09:40 | Teacher | “पहली 28, दूसरी 31, …” → “नहीं, दूसरी 30” → “हाँ” | Reads every number back, takes corrections, saves attendance only after “हाँ”, builds the daily SMS report |
| 09:41 | — | — | Menu × PM POSHAN norms × headcount → exact kg, spoken as a cook would say it: “**सवा 28 किलो** चावल” |
| 10:15 | Cook (hands-free) | “आज क्या बनाना है?” · “ले लिया” · “चावल 27 किलो लिया” | Guides each ingredient, records stock issued, warns on deviation / low stock, speaks **yesterday's parent tip** (“दाल नमकीन थी — नमक कम डालें”) |
| 11:00 | Cook | “आगे क्या?” | Scaled cooking steps (litres of water, wash-before-cut) |
| 12:20 | Teacher | “खाना चखा, ठीक है” · “दाल से **बदबू** आ रही है” → “जांच हो गई, ठीक है” | Tasting register. A quality/safety complaint puts **that dish on hold for inspection**, informs the head teacher and asks to keep a sample; the teacher closes it by voice (“found fine” or “food replaced”), and the outcome is logged |
| 14:00 | Cook | “आधा भगोना चावल बचा” → “हाँ” | Leftovers → % eaten → kcal & protein actually delivered per child vs norm |
| 18:30 | Parent (call) | “दाल अच्छी थी पर थोड़ी नमकीन” · “हाँ पेट भर गया” | Two-question call: dish, sentiment, issues, hunger. Illness words → escalation + 108 advice |
| 19:00 | Head teacher | “पिछले हफ्ते सबसे कम स्कोर किस दिन था?” | **Food Truth Score**, alerts, registers, 30-day trend, spoken briefing, ask-by-voice |

**Food Truth Score (0–100)** cross-checks what was *reported* with what *happened*:
children ate (35) + nutrition delivered vs norm (20) + parent voice (30) + registers & tasting (15).
An unresolved inspection or an illness report caps it at 40. Alerts: short grain issue vs norm, children not eating, “food finished
but parents say hungry” (under-serving), repeated taste complaints, low stock.

## Voice design — built for real Indian speech

- **Hindi + English + Hinglish, Devanagari or roman.** Chrome returns “अट्ठाईस”, Whisper/Wispr may return
  “atthaees” — both map to the same phonetic key, so one rule set handles every speech engine.
- **Spoken numbers:** all 0–99 Hindi words, “एक सौ चालीस”, “डेढ़ सौ”, **सवा / साढ़े / पौने / डेढ़ / ढाई / आधा / पाव**,
  English “twenty eight”, “two and a half”, Devanagari digits.
- **Local units:** भगोना (pot), कटोरी, बाल्टी, roti count → kilograms.
- **Every number is read back** and saved only after “हाँ”. Corrections: “नहीं, दूसरी 30” or just “नहीं, 25”.
- **Misheard / noise:** unknown → polite re-prompt with an example; optional AI fallback (below).
- **Hands-free kitchen mode:** after each spoken reply the mic re-opens automatically; tap the orb to interrupt.
- **No mic? No Hindi?** Every screen has tap-to-try phrases and a type box that go through the same pipeline.

### Measured parser accuracy (no AI, rules only)

| Set | Cases | Correct |
|---|---|---|
| Tuned set (`api/tests/golden_hi.jsonl`) | 73 | 73 (100%) |
| **Held-out set** (`api/tests/golden_holdout.jsonl`), written after tuning | 20 | **19 (95%) on first run**; the one miss (“jal gaya” = burnt) was then fixed |

```bash
cd api && python -m scripts.eval_golden            # tuned set
cd api && python -m scripts.eval_golden --holdout  # held-out set
```

These are typed transcripts in the style speech engines produce — not audio recordings of real cooks yet.
Real-voice recordings from cooks and teachers are the next evaluation step.

## AI — where it helps, never where safety lives

| Feature | With `GROQ_API_KEY` | Without a key |
|---|---|---|
| Speech-to-text | **Groq Whisper `whisper-large-v3`** (Hindi, any browser) | Chrome Web Speech `hi-IN` |
| Understanding messy speech | `openai/gpt-oss-120b`, strict JSON Schema, **only when rules fail** | rule parser + re-prompt |
| Parent call voice | warm, specific acknowledgement | template reply |
| Ask Annapurna (voice Q&A) | LLM with tools over real register data | “key not set” |
| Daily spoken briefing | LLM narration of computed numbers | template briefing |

**Guardrails (in code):** every number the AI returns must also be found in the spoken text by our own
number parser, or the AI answer is rejected. AI can raise a safety flag but never clear one — only an explicit
inspection result spoken by staff (“जांच हो गई, ठीक है” / “खाना बदल दिया”) can. Quantities,
nutrition, score and alerts are always computed deterministically (`api/app/calc.py`).

## Architecture

```
Browser (React PWA)                          FastAPI (one container, port 3000)
 ├─ mic → Web Speech hi-IN ──── text ──┐      ├─ /api/converse  → parser.py (rules) ─┐
 ├─ mic → 16 kHz WAV ─ /api/stt ─ Groq Whisper / Wispr                                 ├→ dialog.py (read-back, confirm,
 ├─ speechSynthesis hi-IN (replies)    └──→   │                     ai.py (fallback) ─┘   guided kitchen, parent call)
 └─ screens: Teacher · Kitchen · Parent call · Dashboard        ├─ calc.py   norms, quantities, % eaten, score, alerts
                                                                ├─ services.py registers & snapshot  → SQLite
                                                                └─ /api/ask, /api/briefing → ai.py (Groq, tools)
```

- **Backend:** Python 3.12, FastAPI, SQLModel/SQLite, httpx. **Frontend:** React 19, Vite, Tailwind 4, Motion.
- Seed data: one fictional government school (Bal Vatika–Class 8, 264 enrolled), a 6-day national menu
  (dal-chawal, moong dal khichdi, roti-dal, kala chana-chawal, veg pulao, sambar-rice), ~30 days of history.
- **Privacy:** no audio is stored; no child names are ever asked or stored; parent feedback is anonymous.

### Run without Docker (development)

```bash
cd api && python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --reload --port 8000        # API
cd web && npm install && npm run dev                       # UI on :5173 (proxies /api)
cd api && .venv/bin/python -m pytest -q                    # 115 tests
```

## Third-party dependencies & risks

| Dependency | Used for | Cost / availability risk | Fallback |
|---|---|---|---|
| Chrome Web Speech API | default speech-to-text | free; needs internet; Chrome-only | Groq Whisper, Wispr, typing/tap |
| Browser `speechSynthesis` | spoken replies | free; Hindi voice depends on device | text on screen; Sarvam TTS planned |
| Groq `whisper-large-v3` | better Hindi STT | ~$0.11 per audio hour | browser STT |
| Groq `openai/gpt-oss-120b` | AI features | ~$0.15 / $0.60 per M tokens | rules + templates (app fully works) |
| Wispr Flow API | optional STT | access needs Wispr approval | browser / Groq |

## Limits (honest)

- Parent calls are a **browser simulator** in Round 2; real calls need telephony (Exotel/Bolna).
- Cooked-yield factors (e.g. 1 kg rice → 2.8 kg cooked, 1 भगोना ≈ 8 kg) are configurable estimates.
- Golden-set accuracy is on typed transcripts, not on audio recordings of real users yet.
- Demo school, menu and history are fictional/simulated.

## Roadmap (Round 3)

Real phone calls · Marathi/Tamil/Bengali language packs (word lists + reply templates) · offline speech on
low-end Android · photo of the plate as a second consumption signal · block-level dashboard across schools ·
pilot with one block's PM POSHAN cell.

## How we used Wispr Flow

<!-- TODO (author): describe how you dictated prompts, commits and docs with Wispr Flow. -->
The Wispr Flow API is integrated as an optional speech provider (`WISPR_API_KEY`, `/api/stt`, 16 kHz WAV).
