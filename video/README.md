# Submission video pipeline

The 3-minute demo video is produced from the **real running app** — no screen mock-ups.

| Step | File | What it does |
|---|---|---|
| 1. Plan | `plan.py` | Runs the golden school day through the real API, captures Annapurna's exact replies, generates every voice with **Sarvam Bulbul**, measures durations, writes `manifest.json`. |
| 2. Film | `record.mjs` | Drives a real Chrome window (Xvfb, 1920×1080, 30 fps, ffmpeg `x11grab`). Each demo line is "spoken" into the app through the `av-say` director hook, so the live transcript, parser and backend do the work on camera. Logs wall-clock events. |
| 3. Edit | `edit.py` | Uses a black→white sync flash to map events to video time, cuts shots, speeds up the call montage, places voices, burns English subtitles + role labels, adds a soft music bed ducked under speech, normalises loudness (−15 LUFS). |

Script, narration and subtitles live in `script.json`; title and stat cards are rendered from `card.html`. Camera moves (smooth in-browser zoom + pulsing highlight rings) come from `focus.mjs`, targeting elements marked `data-focus="…"` in the app. `edit.py` also adds synthesized SFX (confirm tick, whoosh, phone ring, pick-up) and a day-progress strip.

**Voices (Sarvam Bulbul):** Annapurna = Aparna (`bulbul:v4-flash`, `aparna_hi_customer`) · Teacher = Simran (`simran_hi_conversation`) · Cook = Kavya (`bulbul:v3`) · Parent = Ratan (`bulbul:v3`) · Narrator = Rohan (`bulbul:v3`, English).

```bash
docker compose up -d                       # app on :3000 with GROQ_API_KEY + SARVAM_API_KEY in .env
python video/plan.py                       # pass 1
Xvfb :99 -screen 0 1920x1080x24 &          # virtual display
(cd video && npm install) && DISPLAY=:99 node video/record.mjs   # pass 2
python video/edit.py                       # → _preview/video/annapurna-voice-demo.mp4
```

Demo-only API helpers used by the recorder: `/api/demo/reset`, `/api/demo/flags` (rules reply on calls for a reproducible take), `/api/demo/backdate` (places today's events on a 09:40–18:30 school-day schedule).
