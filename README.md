# Annapurna Voice

**Every child's plate, accounted for — by voice.**

A voice-first assistant for India's school mid-day meal scheme (**PM POSHAN**). The teacher and the cook simply
speak in their own language; Annapurna calculates exact quantities, checks every ingredient against the nutrition
norm, keeps the registers, measures what children actually ate, and calls parents in the evening for honest feedback.

Built for every Indian language — this prototype speaks **Hindi, English and Hinglish**.

> Built for **India Runs on Voice** (Scaler × Wispr) · Theme: **Healthcare access — child nutrition**

**Live demo:** _https://annapurna-voice.onrender.com_ (free tier — the first load can take ~30–50 s while it wakes up)

---

## Contents

1. [Quick start](#quick-start)
2. [The problem](#the-problem)
3. [The solution](#the-solution--one-school-day-all-by-voice)
4. [Try the guided demo](#try-the-guided-demo)
5. [How the voice pipeline works](#how-the-voice-pipeline-works)
6. [Architecture](#architecture)
7. [Accuracy & tests](#accuracy--tests)
8. [AI: where it helps, never where safety lives](#ai-where-it-helps-never-where-safety-lives)
9. [Configuration (API keys)](#configuration-api-keys)
10. [Dependencies, costs & fallbacks](#dependencies-costs--fallbacks)
11. [Deploy](#deploy)
12. [Project structure](#project-structure)
13. [What is real vs simulated](#what-is-real-vs-simulated)
14. [Roadmap](#roadmap)

---

## Quick start

**Requirements:** Docker (with Docker Compose). Nothing else — no keys, no `.env`.

```bash
git clone <this-repo-url>
cd Annapurna-Voice
docker compose up --build
```

Open **http://localhost:3000** and press **▶ Watch the demo**.

The app runs fully without any API keys (rule-based Hindi parser + browser speech). Keys only add AI features —
see [Configuration](#configuration-api-keys).

<details>
<summary><b>Run without Docker (for development)</b></summary>

```bash
# API (Python 3.12+)
cd api
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --reload --port 8000

# Web (Node 20+) — in a second terminal
cd web
npm install
npm run dev          # http://localhost:5173 (proxies /api to :8000)

# Tests
cd api && .venv/bin/python -m pytest -q
```
</details>

**Tip:** use **Chrome** for speaking to the app (browser speech recognition). Every screen also has tap-to-say
phrases and a type box, so it works without a microphone too.

---

## The problem

PM POSHAN serves a hot meal to **~11 crore children in ~10 lakh government schools** every school day, cooked by
**24 lakh+ cooks** (mostly women, many with limited literacy). Between the kitchen and the plate, four things are not
measured today:

- **Quantity** — attendance changes daily, so the cook guesses how much to cook.
- **Nutrition** — if less dal is used the plate still looks full, but protein falls below the norm
  (primary: 450 kcal / 12 g protein per child per day; upper primary: 700 kcal / 20 g).
- **Safety** — the tasting register is often filled later, if at all.
- **Consumption & feedback** — nobody records what children actually ate or what parents say.

Forms don't work in a kitchen (wet hands, busy stove, many languages). Annapurna Voice captures all of it by voice.

---

## The solution — one school day, all by voice

| Time | Who | Says (example) | Annapurna does |
|---|---|---|---|
| 09:40 | Teacher | “बालवाटिका 15, पहली 24, दूसरी 26 …” → “नहीं, दूसरी में 25” → “हाँ” | Reads the total back, takes corrections, saves attendance **only after “हाँ”** |
| 09:41 | — | — | Headcount × menu × PM POSHAN norms → **exact kilograms** for the cook |
| 10:15 | Cook (hands-free) | “आज क्या बनाना है?” · “दाल दो किलो ले लिया” | Guides each ingredient, records stock issued, **warns when an ingredient is short** (“अरहर दाल कम है — 4 किलो 600 ग्राम चाहिए, वरना हर बच्चे को प्रोटीन कम मिलेगा”), speaks **yesterday's parent feedback** as a tip (“नमक थोड़ा कम डालें”) |
| 12:20 | Teacher | “खाना चखा, स्वाद ठीक है” · or “दाल से बदबू आ रही है” | Tasting register. A safety complaint puts **that dish on hold for inspection**, informs the head teacher and asks to keep a sample; staff close it by voice |
| 14:00 | Cook | “आधा भगोना चावल बचा” → “हाँ” | Leftovers → **% eaten** → kcal and protein **actually delivered per child** vs the norm |
| 18:30 | Parent (call) | “दाल अच्छी थी, पर चावल थोड़ा कच्चा था” · “हाँ, पेट भर गया” | Short anonymous call to a few random parents: dish, sentiment, issues, hunger. Illness words → escalation |
| 19:00 | Head teacher | “आज बच्चों ने कितना खाया?” | **Food Truth Score**, action inbox, registers, 30-day trend, block view, ask-by-voice |

**Food Truth Score (0–100)** cross-checks what was *reported* with what *happened*:
children ate (35) + nutrition delivered vs norm (20) + parent voice (30) + registers & tasting (15).
An unresolved inspection or an illness report caps it at 40.

**Action inbox** turns findings into owner-assigned tasks — e.g. *“Protein at risk: arhar dal issued 2.0 kg vs
4.6 kg norm”*, *“2 parents: rice was undercooked → tip sent to the cook for tomorrow”*.

---

## Try the guided demo

On the home page (or the **▶ Demo** button in the top bar):

- **▶ Watch the demo · 3 min** — the app plays one school day by itself: real screens, real parser, real backend,
  with recorded voices (narrator, teacher, cook, parent, Annapurna) and English subtitles. Pause, skip a part or exit
  any time.
- **🎙 Try it with your voice** — the same demo with three **“Your turn”** moments (teacher correction, cook taking
  out dal, parent feedback). Speak, tap the suggested phrase, or let it play for you.

After the demo, explore any screen yourself: **Teacher · Kitchen · Parent call · Dashboard**.

> The demo uses one shared demo school and resets its day when it starts — run it in one tab at a time.

---

## How the voice pipeline works

```
 speak ─► speech-to-text ─► normalise ─► rule parser ─► (AI fallback) ─► read-back ─► "हाँ" ─► saved
          browser / Whisper   Devanagari     intents,       only if rules    "Total 197,      register,
                              ↔ roman,       numbers,       fail; numbers    is that          quantities,
                              phonetic keys  units          re-checked       correct?"        alerts
```

- **Hindi + English + Hinglish, Devanagari or roman.** “अट्ठाईस” and “atthaees” map to the same phonetic key,
  so one rule set works with any speech engine.
- **Spoken numbers the way people say them:** 0–99 Hindi words, “एक सौ चालीस”, **सवा / साढ़े / पौने / डेढ़ / ढाई /
  आधा / पाव**, English “twenty eight”, Devanagari digits.
- **Kitchen units:** भगोना (pot), कटोरी, बाल्टी → kilograms.
- **Every number is read back** and saved only after “हाँ”. Corrections: “नहीं, दूसरी में 25”.
- **Hands-free kitchen mode:** the mic re-opens after each reply.
- **Natural voice replies:** Sarvam Bulbul (when a key is set), otherwise the browser's voice.
- **Privacy:** no audio stored, no child names asked or stored, parent feedback is anonymous.

---

## Architecture

```
Browser (React PWA)                                    FastAPI · one container · port 3000
┌──────────────────────────────┐                      ┌────────────────────────────────────────────┐
│ Teacher · Kitchen · Parent    │  text / audio        │ /api/stt     Groq Whisper (optional)        │
│ call · Dashboard · Guided demo│ ───────────────────► │ /api/converse                               │
│                               │                      │   textnorm.py → parser.py (rules)           │
│ mic → Web Speech API (hi-IN)  │                      │        └─► ai.py (Groq, strict JSON) only    │
│ mic → 16 kHz WAV → /api/stt   │                      │            if rules fail; numbers re-checked │
│ replies → /api/tts or browser │ ◄─────────────────── │   dialog.py  read-back, confirm, kitchen     │
└──────────────────────────────┘   reply + snapshot   │              guide, inspection, parent call  │
                                                       │   calc.py    norms, kg, % eaten, nutrition,  │
                                                       │              Food Truth Score, alerts        │
                                                       │   actions.py action inbox, routine           │
                                                       │   services.py registers → SQLite             │
                                                       │ /api/ask, /api/briefing → Groq (tools)       │
                                                       │ /api/tts → Sarvam Bulbul (optional)          │
                                                       └────────────────────────────────────────────┘
```

- **Backend:** Python 3.12, FastAPI, SQLModel / SQLite, httpx.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, Motion.
- **Deterministic core:** quantities, nutrition, score and alerts are always computed by code (`api/app/calc.py`),
  never by an AI model.
- **Seed data:** one fictional government school (Bal Vatika–Class 8, 264 enrolled), a 6-day national menu, ~30 days
  of history, and a small block of schools for the block view.

---

## Accuracy & tests

Rule parser only (no AI):

| Set | Cases | Result |
|---|---|---|
| Tuned set — `api/tests/golden_hi.jsonl` | 78 | **78 / 78** |
| Held-out set — `api/tests/golden_holdout.jsonl` (written after tuning) | 20 | **19 / 20 on first run**; the one miss (“jal gaya” = burnt) was then fixed |

```bash
cd api
.venv/bin/python -m scripts.eval_golden              # tuned set
.venv/bin/python -m scripts.eval_golden --holdout    # held-out set
.venv/bin/python -m pytest -q                        # 124 tests (parser, numbers, dialog, API, AI guardrails)
```

These are typed transcripts in the style speech engines produce, not audio recordings of real cooks yet —
real-voice recordings are the next evaluation step.

---

## AI: where it helps, never where safety lives

| Feature | With `GROQ_API_KEY` | Without a key |
|---|---|---|
| Speech-to-text | Groq **whisper-large-v3** (any browser) | Chrome Web Speech `hi-IN` |
| Understanding messy speech | `openai/gpt-oss-120b`, strict JSON schema, **only when rules fail** | rule parser + polite re-prompt |
| Parent call replies | warm, specific acknowledgement | template reply |
| Ask Annapurna (voice Q&A) | LLM with tools over the real register data | “key not set” |
| Daily spoken briefing | LLM narration of computed numbers | template briefing |
| Natural voice (`SARVAM_API_KEY`) | Sarvam **Bulbul** voice | browser speech synthesis |

**Guardrails (in code):** every number the AI returns must also be found in the spoken text by our own number
parser, or the AI answer is rejected. AI can raise a safety flag but never clear one — only an inspection result
spoken by staff can.

---

## Configuration (API keys)

All keys are **optional**. Copy the example file and fill in what you have:

```bash
cp .env.example .env
```

| Variable | What it enables | Get it from |
|---|---|---|
| `GROQ_API_KEY` | Whisper speech-to-text, AI understanding, Ask Annapurna, briefing, call replies | https://console.groq.com/keys |
| `SARVAM_API_KEY` | Natural Indian-language voice for Annapurna's replies | https://dashboard.sarvam.ai |
| `WISPR_API_KEY` | Wispr Flow as an optional speech-to-text provider | Wispr (access on approval) |
| `GROQ_MODEL`, `GROQ_STT_MODEL` | Model overrides | — |
| `DATA_DIR` | Where the SQLite database lives | default `/data` |

Never commit `.env` — it is git-ignored. On a host like Render, set keys in the dashboard.

---

## Dependencies, costs & fallbacks

| Dependency | Used for | Cost / availability risk | If it gets costly or stops |
|---|---|---|---|
| Chrome Web Speech API | default speech-to-text | free; needs internet; Chrome only | Groq Whisper, Wispr, or tap/type |
| Groq `whisper-large-v3` | better Hindi STT | ~$0.11 per audio hour | browser STT |
| Groq `openai/gpt-oss-120b` | AI features | ~$0.15 / $0.60 per million tokens | rules + templates — **the core app works with no AI** |
| Sarvam Bulbul TTS | natural voice | pay per character | browser speech synthesis |
| Wispr Flow API | optional STT | access needs approval | browser / Groq |
| SQLite | storage | none | swap for Postgres at scale |

---

## Deploy

**Render (free):** this repo includes `render.yaml`.

1. Push the repo to GitHub.
2. render.com → **New → Blueprint** → select the repo.
3. Paste `GROQ_API_KEY` / `SARVAM_API_KEY` when asked (optional) → **Apply**.

The same Docker image runs locally and in production (`Dockerfile`: Node builds the web app, Python serves
the API and the built UI on one port).

---

## Project structure

```
api/                 FastAPI backend
  app/
    main.py          HTTP API (converse, stt, tts, ask, today, registers, block, exports, demo)
    textnorm.py      Devanagari ↔ roman normalisation, phonetic keys
    numbers.py       spoken Hindi/English numbers, fractions, units
    lexicon.py       words for classes, ingredients, dishes, issues
    parser.py        intents + entities (rules)
    dialog.py        conversation state: read-back, confirm, kitchen guide, inspection, parent call
    replies.py       spoken reply templates (Hindi + English)
    calc.py          norms, quantities, % eaten, nutrition, Food Truth Score, alerts
    actions.py       action inbox, daily routine, call plan
    services.py      registers, daily snapshot, history
    ai.py            Groq: guarded understanding, Ask (tools), briefing, call replies
    tts.py           Sarvam Bulbul voices
    seed.py, menu.py, block.py, models.py, db.py
  tests/             124 tests + golden sets
  scripts/           golden-set evaluator
web/                 React app
  src/pages/         Home, Teacher, Kitchen, ParentCall, Dashboard
  src/components/    VoiceConsole, DemoPlayer, cards, UI
  src/demo/          guided demo script + camera helpers
  src/lib/           API client, speech (STT/TTS), store, i18n
  public/demo/       recorded voices for the guided demo
Dockerfile · docker-compose.yml · render.yaml · .env.example
```

---

## What is real vs simulated

- **Real:** the parser, dialog, calculations, registers, score, alerts, AI guardrails, speech-to-text and voice
  replies — every reply on screen is the app's own.
- **Simulated:** parent calls run in a browser phone simulator (real calls would use telephony such as
  Exotel/Bolna); the school, menu and history are fictional demo data; the guided demo uses pre-recorded voices for
  the people speaking.
- **Estimates:** cooked-yield factors (e.g. 1 भगोना ≈ 8 kg cooked rice) are configurable estimates.

## Roadmap

Real phone calls · more language packs (Marathi, Tamil, Bengali, …) as word lists + reply templates · offline speech
on low-end Android · plate photo as a second consumption signal · block-level dashboard across schools · pilot with one
block's PM POSHAN cell.

## How we used Wispr Flow

The Wispr Flow API is integrated as an optional speech-to-text provider (`WISPR_API_KEY`, `/api/stt`, 16 kHz WAV).
<!-- Author: add a line on how you used Wispr Flow while building (dictating prompts, notes, commits). -->
