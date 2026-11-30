"""Reads and writes for one school day, plus the dashboard snapshot."""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta

from sqlmodel import Session, col, select

from . import actions, calc
from .menu import DISHES, INGREDIENTS, NORMS, dish_for_weekday
from .models import Feedback, MealDay, School, Stock, StockTxn, VoiceLog


def today() -> str:
    return date.today().isoformat()


def school(s: Session) -> School:
    sc = s.exec(select(School)).first()
    assert sc is not None, "database not seeded"
    return sc


def get_day(s: Session, day: str | None = None) -> MealDay:
    day = day or today()
    m = s.exec(select(MealDay).where(MealDay.day == day)).first()
    if m is None:
        m = MealDay(day=day, dish=dish_for_weekday(date.fromisoformat(day).weekday()).key)
        s.add(m)
        s.commit()
        s.refresh(m)
    return m


def txns(s: Session, day: str, kind: str | None = None) -> list[StockTxn]:
    q = select(StockTxn).where(StockTxn.day == day)
    if kind:
        q = q.where(StockTxn.kind == kind)
    return list(s.exec(q.order_by(col(StockTxn.ts))))


def issued_map(s: Session, day: str) -> dict[str, float]:
    out: dict[str, float] = {}
    for t in txns(s, day, "issue"):
        out[t.key] = out.get(t.key, 0) + t.qty_kg
    return out


def plan(s: Session, m: MealDay) -> list[calc.PlanItem]:
    p, u = calc.stage_counts(m.counts)
    items = calc.plan_for(DISHES[m.dish], p, u)
    issued = issued_map(s, m.day)
    for it in items:
        if it.key in issued:
            it.issued_kg = round(issued[it.key], 2)
            it.issued = True
    return items


def stock_balance(s: Session, key: str) -> float:
    st = s.get(Stock, key)
    return st.balance_kg if st else 0.0


def move_stock(s: Session, day: str, key: str, kind: str, kg: float, planned: float | None, said: str) -> float:
    st = s.get(Stock, key) or Stock(key=key, balance_kg=0)
    st.balance_kg = round(st.balance_kg + (kg if kind == "receive" else -kg), 3)
    s.add(st)
    s.add(StockTxn(day=day, key=key, kind=kind, qty_kg=kg, planned_kg=planned, said=said))
    s.commit()
    return st.balance_kg


def low_stock(s: Session) -> list[dict]:
    sc = school(s)
    p, u = calc.stage_counts(sc.enrolled)
    need = calc.daily_need_kg(int(p * 0.9), int(u * 0.9))
    out = []
    for st in s.exec(select(Stock)):
        n = need.get(st.key, 0)
        if n > 0 and INGREDIENTS[st.key].category not in ("condiment", "veg"):  # veg is bought fresh daily
            days = st.balance_kg / n
            if days < 3:
                ing = INGREDIENTS[st.key]
                out.append({"key": st.key, "hi": ing.hi, "en": ing.en, "balance_kg": st.balance_kg,
                            "days": round(days, 1)})
    return out


def feedback_rows(s: Session, day: str) -> list[Feedback]:
    return list(s.exec(select(Feedback).where(Feedback.day == day).order_by(col(Feedback.ts))))


def previous_school_day(s: Session, day: str) -> str | None:
    m = s.exec(select(MealDay).where(MealDay.day < day).order_by(col(MealDay.day).desc())).first()
    return m.day if m else None


def log(s: Session, role: str, said: str, intent: str, reply: str, source: str = "rules") -> None:
    s.add(VoiceLog(role=role, said=said, intent=intent, reply=reply, source=source))
    s.commit()


# ---------------------------------------------------------------- snapshot

def day_metrics(s: Session, m: MealDay) -> dict:
    dish = DISHES[m.dish]
    counts = m.counts
    p, u = calc.stage_counts(counts)
    items = plan(s, m)
    planned_raw = {i.key: i.kg for i in items}
    issued = issued_map(s, m.day)
    raw = {k: issued.get(k, planned_raw.get(k, 0)) for k in planned_raw}

    eaten = calc.eaten_fraction(dish, raw, m.leftovers) if m.leftovers_at else None
    grain_plan = planned_raw.get(dish.grain, 0)
    grain_ratio = (issued[dish.grain] / grain_plan) if (dish.grain in issued and grain_plan) else None
    issue_ok = None
    if issued:
        issue_ok = all(abs(issued.get(i.key, 0) - i.kg) <= max(0.1 * i.kg, 0.05) for i in items
                       if INGREDIENTS[i.key].category != "condiment")

    planned_nut = calc.planned_nutrition(dish)
    delivered_ratio = None
    eaten_nut = None
    if eaten is not None:
        # nutrition actually supplied, ingredient by ingredient (less dal → less protein), times % eaten
        kcal_ratio, protein_ratio = calc.supply_ratios(planned_raw, raw)
        eaten_nut = {st: {"kcal": round(v["kcal"] * kcal_ratio * eaten), "protein": round(v["protein"] * protein_ratio * eaten, 1)}
                     for st, v in planned_nut.items()}
        # weighted vs norm
        norm_total = p * NORMS["primary"]["kcal"] + u * NORMS["upper"]["kcal"]
        got_total = p * eaten_nut["primary"]["kcal"] + u * eaten_nut["upper"]["kcal"]
        delivered_ratio = (got_total / norm_total) if norm_total else None

    fb = calc.summarise_feedback(feedback_rows(s, m.day))
    score = calc.truth_score(has_attendance=m.attendance_at is not None, tasting=m.tasting, eaten=eaten,
                             delivered_ratio=delivered_ratio, issue_ok=issue_ok, fb=fb)
    alerts = calc.build_alerts(tasting=m.tasting, tasting_note=m.tasting_note, eaten=eaten,
                               shortfalls=calc.nutrient_shortfalls(planned_raw, issued), children=p + u, fb=fb,
                               low_stock=low_stock(s))
    # nutrition supplied by what has been taken out so far (fills up live in the kitchen)
    so_far = {k: issued.get(k, 0.0) for k in planned_raw}
    kr, pr = calc.supply_ratios(planned_raw, so_far)
    live_nut = {st: {"kcal": round(v["kcal"] * kr), "protein": round(v["protein"] * pr, 1)} for st, v in planned_nut.items()}
    return {
        "live_nutrition": live_nut,
        "children": p + u, "primary": p, "upper": u, "eaten": eaten, "grain_ratio": grain_ratio,
        "planned_nutrition": planned_nut, "eaten_nutrition": eaten_nut, "feedback": calc.as_dict(fb),
        "score": calc.as_dict(score), "alerts": alerts, "items": items,
    }


def snapshot(s: Session, day: str | None = None) -> dict:
    sc = school(s)
    m = get_day(s, day)
    dish = DISHES[m.dish]
    met = day_metrics(s, m)
    prev = previous_school_day(s, m.day)
    tip = calc.cook_tip(calc.summarise_feedback(feedback_rows(s, prev))) if prev else None
    p, u = met["primary"], met["upper"]
    steps_done = {
        "attendance": m.attendance_at is not None,
        "quantities": m.attendance_at is not None,
        "issue": bool(issued_map(s, m.day)),
        "tasting": m.tasting != "pending",
        "leftovers": m.leftovers_at is not None,
        "parents": met["feedback"]["calls"] > 0,
        "score": m.leftovers_at is not None and met["feedback"]["calls"] > 0,
    }
    report = None
    if m.attendance_at:
        report = (f"PMPOSHAN {sc.udise} {datetime.fromisoformat(m.day):%d%m%y} "
                  f"P{p} U{u} T{p + u} M:{dish.key.upper()} TASTE:{m.tasting.upper()}")
    return {
        "date": m.day,
        "school": {"name": sc.name, "udise": sc.udise, "block": sc.block, "district": sc.district,
                   "state": sc.state, "enrolled": sc.enrolled, "enrolled_total": sum(sc.enrolled.values())},
        "dish": {"key": dish.key, "hi": dish.hi, "en": dish.en, "emoji": dish.emoji,
                 "components": [{"key": c.key, "hi": c.hi, "en": c.en} for c in dish.components]},
        "attendance": {"counts": {str(k): v for k, v in sorted(m.counts.items())}, "primary": p, "upper": u,
                       "total": p + u, "at": m.attendance_at.isoformat() if m.attendance_at else None},
        "plan": [calc.as_dict(i) for i in met["items"]] if m.attendance_at else [],
        "roti_count": calc.roti_count(dish, p, u) if m.attendance_at else None,
        "tasting": {"status": m.tasting, "note": m.tasting_note,
                    "at": m.tasting_at.isoformat() if m.tasting_at else None},
        "leftovers": m.leftovers, "eaten": met["eaten"],
        "nutrition": {"planned": met["planned_nutrition"], "eaten": met["eaten_nutrition"], "norms": NORMS,
                      "supplied": met["live_nutrition"] if m.attendance_at else None},
        "feedback": met["feedback"], "score": met["score"], "alerts": actions.inbox(s, m.day, met["alerts"]), "tip": tip,
        "routine": actions.routine(s, m),
        "report_sms": report, "loop": steps_done,
        "stock": [{"key": st.key, "hi": INGREDIENTS[st.key].hi, "en": INGREDIENTS[st.key].en,
                   "balance_kg": round(st.balance_kg, 2)} for st in s.exec(select(Stock))],
    }


def history(s: Session, days: int = 30) -> list[dict]:
    rows = list(s.exec(select(MealDay).order_by(col(MealDay.day).desc()).limit(days)))
    out = []
    for m in reversed(rows):
        if not m.attendance_at or (m.day == today() and not m.leftovers_at):
            continue  # skip days with no data and today's still-running day
        met = day_metrics(s, m)
        out.append({"date": m.day, "dish": m.dish, "children": met["children"],
                    "eaten": round(met["eaten"], 3) if met["eaten"] is not None else None,
                    "score": met["score"]["total"], "calls": met["feedback"]["calls"],
                    "positive": met["feedback"]["positive"], "hungry": met["feedback"]["hungry"],
                    "tasting": m.tasting, "alerts": len([a for a in met["alerts"] if a["severity"] != "info"])})
    return out


def registers(s: Session, limit: int = 60) -> dict:
    meals = list(s.exec(select(MealDay).order_by(col(MealDay.day).desc()).limit(limit)))
    stock = list(s.exec(select(StockTxn).order_by(col(StockTxn.ts).desc()).limit(limit)))
    fb = list(s.exec(select(Feedback).order_by(col(Feedback.ts).desc()).limit(limit)))
    voice = list(s.exec(select(VoiceLog).order_by(col(VoiceLog.ts).desc()).limit(40)))
    return {
        "attendance": [{"date": m.day, "dish": m.dish, "counts": m.counts, "total": sum(m.counts.values())}
                       for m in meals if m.attendance_at],
        "tasting": [{"date": m.day, "status": m.tasting, "note": m.tasting_note,
                     "at": m.tasting_at.isoformat() if m.tasting_at else None} for m in meals if m.tasting != "pending"],
        "stock": [{"date": t.day, "ts": t.ts.isoformat(), "key": t.key, "hi": INGREDIENTS[t.key].hi,
                   "en": INGREDIENTS[t.key].en, "kind": t.kind, "qty_kg": t.qty_kg, "planned_kg": t.planned_kg,
                   "said": t.said} for t in stock],
        "feedback": [{"date": f.day, "ts": f.ts.isoformat(), "dish": f.dish, "sentiment": f.sentiment,
                      "issues": [i for i in f.issues.split(",") if i], "hungry": f.hungry, "urgent": f.urgent,
                      "said": f.said, "source": f.source} for f in fb],
        "voice": [{"ts": v.ts.isoformat(), "role": v.role, "said": v.said, "intent": v.intent, "reply": v.reply,
                   "source": v.source} for v in voice],
    }


def reset_day(s: Session, day: str | None = None) -> None:
    day = day or today()
    for t in txns(s, day):
        st = s.get(Stock, t.key)
        if st:
            st.balance_kg += -t.qty_kg if t.kind == "receive" else t.qty_kg
            s.add(st)
        s.delete(t)
    for f in feedback_rows(s, day):
        s.delete(f)
    for a in s.exec(select(actions.ActionDone).where(actions.ActionDone.day == day)):
        s.delete(a)
    m = s.exec(select(MealDay).where(MealDay.day == day)).first()
    if m:
        s.delete(m)
    for v in s.exec(select(VoiceLog).where(VoiceLog.ts >= datetime.fromisoformat(day))):
        s.delete(v)
    s.commit()


def dates_back(n: int) -> list[str]:
    """Last n school days before today (Mon–Sat)."""
    out, d = [], date.today() - timedelta(days=1)
    while len(out) < n:
        if d.weekday() != 6:
            out.append(d.isoformat())
        d -= timedelta(days=1)
    return list(reversed(out))


def counts_json(counts: dict[int, int]) -> str:
    return json.dumps({str(k): v for k, v in counts.items()})


def backdate_today(s: Session) -> None:
    """Demo helper: place today's events on a realistic school-day schedule for recordings."""
    from datetime import timedelta

    day = today()
    base = datetime.fromisoformat(day)
    m = s.exec(select(MealDay).where(MealDay.day == day)).first()
    if not m:
        return
    at = lambda h, mi, sec=0: base + timedelta(hours=h, minutes=mi, seconds=sec)  # noqa: E731
    if m.attendance_at:
        m.attendance_at = at(9, 40)
    if m.tasting_at:
        m.tasting_at = at(12, 20)
    if m.leftovers_at:
        m.leftovers_at = at(14, 0)
    s.add(m)
    for i, t in enumerate(txns(s, day, "issue")):
        t.ts = at(10, 15, i * 40)
        s.add(t)
    for i, f in enumerate(feedback_rows(s, day)):
        f.ts = at(18, 30 + i * 2)
        s.add(f)
    s.commit()
