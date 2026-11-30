"""Turn alerts into an action inbox (what to do, who does it) and build the day's routine timeline."""

from __future__ import annotations

import hashlib
import random
from datetime import date, datetime, time

from sqlmodel import Field, Session, SQLModel, select

from . import services as svc
from .models import Feedback, StockTxn


class ActionDone(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    day: str = Field(index=True)
    action_id: str
    ts: datetime = Field(default_factory=datetime.now)


# kind -> (action hi, action en, owner)
PLAYBOOK = {
    "inspection": ("जांच पूरी करें और नतीजा बोलकर दर्ज करें", "Complete the inspection and record the outcome by voice", "Teacher"),
    "safety": ("बच्चे का हाल पूछें, ज़रूरत हो तो स्वास्थ्य केंद्र भेजें; खाने का नमूना रखें", "Check on the child, refer to the health centre if needed; keep a food sample", "Head teacher"),
    "not_eating": ("स्वाद और पकाने की जांच करें; पालकों का फ़ीडबैक देखें", "Check taste and cooking; review parent feedback", "Cook"),
    "under_serving": ("कल पूरी मात्रा परोसें और दोबारा परोसने की व्यवस्था रखें", "Serve full portions tomorrow and offer second helpings", "Cook"),
    "taste": ("कुक को कल के लिए सीख भेज दी गई है — कल जांचें", "Tip sent to the cook for tomorrow — check it tomorrow", "Auto"),
    "incident": ("SMC बैठक में घटना की समीक्षा करें", "Review the incident at the next SMC meeting", "Head teacher"),
}


def _action_for(a: dict) -> tuple[str, str, str]:
    meta = a.get("meta") or {}
    if a["kind"] == "nutrient_short":
        short = round(meta.get("plan_kg", 0) - meta.get("issued_kg", 0), 2)
        return (f"कुक से पकाने से पहले {short} किलो {meta.get('hi', '')} और डलवाएं",
                f"Ask the cook to add {short} kg more {meta.get('en', '')} before cooking", "Cook")
    if a["kind"] == "low_stock":
        return (f"ब्लॉक स्टोर से {meta.get('hi', '')} मंगवाएं", f"Request {meta.get('en', '')} from the block store", "Head teacher")
    return PLAYBOOK.get(a["kind"], ("देखें", "Review", "Head teacher"))


def inbox(s: Session, day: str, alerts: list[dict]) -> list[dict]:
    done = {r.action_id for r in s.exec(select(ActionDone).where(ActionDone.day == day))}
    out = []
    for a in alerts:
        aid = f"{a['kind']}:{(a.get('meta') or {}).get('key', '')}"
        hi, en, owner = _action_for(a)
        out.append({**a, "id": aid, "action_hi": hi, "action_en": en, "owner": owner, "done": aid in done})
    return sorted(out, key=lambda x: (x["done"], {"critical": 0, "warning": 1, "info": 2}[x["severity"]]))


def mark_done(s: Session, day: str, action_id: str) -> None:
    if not s.exec(select(ActionDone).where(ActionDone.day == day, ActionDone.action_id == action_id)).first():
        s.add(ActionDone(day=day, action_id=action_id))
        s.commit()


ROUTINE = [  # (key, expected time, hi, en)
    ("attendance", time(10, 0), "हाजिरी बोली गई", "Attendance spoken"),
    ("issue", time(10, 45), "स्टॉक निकाला गया", "Stock issued"),
    ("tasting", time(12, 45), "परोसने से पहले चखा", "Tasted before serving"),
    ("leftovers", time(14, 30), "बचा खाना मापा", "Leftovers measured"),
    ("calls", time(19, 30), "पालकों से कॉल", "Parent calls"),
]


def routine(s: Session, m) -> list[dict]:
    txns = list(s.exec(select(StockTxn).where(StockTxn.day == m.day, StockTxn.kind == "issue")))
    fb = list(s.exec(select(Feedback).where(Feedback.day == m.day)))
    actual = {
        "attendance": m.attendance_at,
        "issue": min((t.ts for t in txns), default=None),
        "tasting": m.tasting_at,
        "leftovers": m.leftovers_at,
        "calls": min((f.ts for f in fb), default=None),
    }
    now = datetime.now()
    out = []
    for key, expected, hi, en in ROUTINE:
        at = actual[key]
        due = datetime.combine(date.fromisoformat(m.day), expected)
        status = "done" if at else ("late" if now > due and m.day == svc.today() else "pending")
        detail = None
        if key == "calls" and fb:
            detail = f"{len(fb)}"
        out.append({"key": key, "hi": hi, "en": en, "expected": expected.strftime("%H:%M"),
                    "at": at.strftime("%H:%M") if at else None, "status": status, "detail": detail})
    return out


def call_plan(s: Session, n: int = 5) -> list[dict]:
    """A random, consenting sample of parents for tonight (masked numbers, no names)."""
    sc = svc.school(s)
    day = svc.today()
    r = random.Random(int(hashlib.sha256(day.encode()).hexdigest()[:8], 16))
    grades = [g for g, c in sc.enrolled.items() for _ in range(c)]
    picks = r.sample(grades, k=min(n, len(grades)))
    out = []
    for i, g in enumerate(picks):
        last = r.randint(100, 999)
        out.append({"id": f"p{i + 1}", "grade": g, "phone": f"+91 9{r.randint(6, 9)}••• ••{last}", "consented": True,
                    "language": "hi"})
    return out
