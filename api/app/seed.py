"""Demo data: one fictional government school and ~30 school days of history."""

from __future__ import annotations

import json
import random
from datetime import date, datetime, time

from sqlmodel import Session, select

from . import calc, services as svc
from .menu import DISHES, dish_for_weekday
from .models import Feedback, MealDay, School, Stock, StockTxn

ENROLLED = {0: 22, 1: 30, 2: 32, 3: 28, 4: 31, 5: 27, 6: 35, 7: 30, 8: 29}
STOCK = {"rice": 160.0, "wheat": 60.0, "turdal": 24.0, "mungdal": 16.0, "chana": 3.5, "veg": 30.0,
         "oil": 9.0, "salt": 6.0, "spices": 3.0}

GOOD = ["खाना अच्छा था", "बच्चे ने कहा बहुत बढ़िया था", "dal chawal accha tha", "खिचड़ी स्वादिष्ट थी", "मज़ा आया"]
BAD = {"salty": "दाल बहुत नमकीन थी", "undercooked": "चावल कच्चा था", "watery": "दाल पानी जैसी पतली थी",
       "cold": "खाना ठंडा था", "less_food": "खाना कम मिला", "spicy": "सब्ज़ी तीखी थी"}


def seed(s: Session, force: bool = False) -> bool:
    if s.exec(select(School)).first() and not force:
        return False
    rnd = random.Random(42)
    s.add(School(name="राजकीय प्राथमिक एवं उच्च प्राथमिक विद्यालय, रामपुर (डेमो)", udise="09999900101",
                 block="Demo Block", district="Demo District", state="Demo State", enrolled_json=json.dumps(ENROLLED)))
    for k, v in STOCK.items():
        s.add(Stock(key=k, balance_kg=v))
    days = svc.dates_back(30)
    for idx, day in enumerate(days):
        d = date.fromisoformat(day)
        dish = dish_for_weekday(d.weekday())
        rate = rnd.uniform(0.82, 0.95)
        counts = {g: max(0, int(round(n * rate + rnd.randint(-2, 2)))) for g, n in ENROLLED.items()}
        m = MealDay(day=day, dish=dish.key, counts_json=json.dumps({str(k): v for k, v in counts.items()}),
                    attendance_at=datetime.combine(d, time(9, 40)))
        p, u = calc.stage_counts(counts)
        items = calc.plan_for(dish, p, u)
        short_day = idx in (9, 21)  # two days with grain issued below norm
        for it in items:
            kg = it.kg * (0.8 if short_day and it.key == dish.grain else rnd.uniform(0.97, 1.03))
            s.add(StockTxn(day=day, ts=datetime.combine(d, time(10, 15)), key=it.key, kind="issue",
                           qty_kg=round(kg, 2), planned_kg=it.kg, said="(seed)"))
        if idx % 6 == 0:
            s.add(StockTxn(day=day, ts=datetime.combine(d, time(9, 0)), key="rice", kind="receive", qty_kg=150,
                           said="(seed) चावल 150 किलो आया"))
        stop_day = idx == len(days) - 12
        m.tasting = "replaced" if stop_day else ("issue" if rnd.random() < 0.08 else "ok")
        m.tasting_note = "कीड़ा · जांच के बाद खाना बदला गया" if stop_day else ("ज़्यादा नमक" if m.tasting == "issue" else "")
        m.tasting_at = datetime.combine(d, time(12, 20))
        raw = {it.key: it.kg for it in items}
        cooked = calc.cooked_kg(dish, raw)
        waste = rnd.uniform(0.04, 0.22) if not stop_day else 1.0
        m.leftovers_json = json.dumps({k: round(v * waste * rnd.uniform(0.7, 1.2), 2) for k, v in cooked.items()})
        m.leftovers_at = datetime.combine(d, time(14, 0))
        s.add(m)

        yesterday = idx == len(days) - 1
        for n in range(rnd.randint(4, 8)):
            ts = datetime.combine(d, time(18, 10 + n * 3))
            if yesterday and n < 3:
                issue, sent = "salty", -1  # drives today's cook tip
            elif stop_day and n < 2:
                s.add(Feedback(day=day, ts=ts, dish="pulse", sentiment=-1, issues="stomach", hungry=None, urgent=True,
                               said="खाने के बाद पेट दर्द", source="simulated"))
                continue
            elif rnd.random() < 0.3:
                issue, sent = rnd.choice(list(BAD)), -1
            else:
                issue, sent = "", 1
            said = BAD.get(issue, rnd.choice(GOOD))
            dish_c = "pulse" if issue in ("salty", "watery") else rnd.choice([c.key for c in dish.components])
            s.add(Feedback(day=day, ts=ts, dish=dish_c, sentiment=sent, issues=issue,
                           hungry=(issue == "less_food") or None, said=said, source="simulated"))
    s.commit()
    return True


SIM_CALLS = [
    ("बच्चे ने कहा दाल-चावल अच्छा था", "हाँ पेट भर गया"),
    ("खाना बहुत बढ़िया था", "हां जी"),
    ("दाल थोड़ी पतली थी पर चावल अच्छे थे", "हाँ भर गया"),
    ("सब्ज़ी में नमक कम था", "हाँ"),
    ("खाना ठीक था", "नहीं, थोड़ा कम मिला"),
    ("mast tha khana", "haan pet bhar gaya"),
    ("चावल थोड़ा कच्चा था", "हाँ"),
    ("बहुत स्वादिष्ट था, बच्चे खुश थे", "हाँ"),
]


def simulate_calls(s: Session, n: int = 6) -> int:
    """Run n scripted parent calls through the real parser (for demos)."""
    from .dialog import handle, start_call

    rnd = random.Random()
    before = {f.id for f in svc.feedback_rows(s, svc.today())}
    for i, (a, b) in enumerate(rnd.sample(SIM_CALLS, k=min(n, len(SIM_CALLS)))):
        sid = f"sim-{datetime.now().timestamp()}-{i}"
        start_call(sid, "hi")
        handle(s, sid, "parent", a, "hi")
        handle(s, sid, "parent", b, "hi")
    for f in svc.feedback_rows(s, svc.today()):
        if f.id not in before:
            f.source = "simulated"
            s.add(f)
    s.commit()
    return n


__all__ = ["seed", "simulate_calls", "DISHES"]
