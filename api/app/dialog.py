"""Turn-by-turn conversation for each role.

Every number that changes a register is read back and saved only after the
speaker says "हाँ". Safety words act immediately, without confirmation.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime
from threading import Lock
from typing import Any, Callable

from sqlmodel import Session

from . import calc, services as svc
from .menu import DISHES, INGREDIENTS, NORMS
from .models import Feedback
from .parser import Parsed, parse
from .replies import (DANGER_TEXT, DISH_TEXT, EXAMPLES, ISSUE_TEXT, class_name, cooking_steps, ing_name, pick,
                      spoken_qty, t)


@dataclass
class State:
    role: str = "teacher"
    pending: dict[str, Any] | None = None
    last_reply: str = ""
    step: int = 0
    call_stage: int = 0
    call: dict[str, Any] = field(default_factory=dict)


_STATES: dict[str, State] = {}
_LOCK = Lock()

# Optional LLM fallback: (text, role, context) -> Parsed | None. Set by ai.py.
AI_UNDERSTAND: Callable[[str, str, dict], Parsed | None] | None = None
# Optional LLM call turn: (state, text, parsed, lang) -> str | None (extra natural reply)
AI_CALL_REPLY: Callable[[dict, str, Parsed, str], str | None] | None = None


def state_for(session_id: str, role: str) -> State:
    with _LOCK:
        st = _STATES.get(session_id)
        if st is None or st.role != role:
            st = State(role=role)
            _STATES[session_id] = st
        return st


def reset_states() -> None:
    with _LOCK:
        _STATES.clear()


@dataclass
class Turn:
    reply: str
    intent: str
    parsed: dict
    card: dict | None = None
    pending: str | None = None
    done: bool = False
    source: str = "rules"
    severity: str | None = None  # critical for safety

    def as_dict(self) -> dict:
        return self.__dict__.copy()


# ---------------------------------------------------------------- helpers

def _attendance_readback(counts: dict[int, int], order: list[int], lang: str, enrolled: dict[int, int],
                         changed: list[int] | None = None) -> tuple[str, dict]:
    p, u = calc.stage_counts(counts)
    # Every class count is on the confirm card; speech says what changed (if anything) and the totals.
    details = "".join((f"{class_name(g, lang)} क्लास में अब {counts[g]} बच्चे हैं, " if lang == "hi"
                       else f"{class_name(g, lang)} now has {counts[g]} children. ") for g in (changed or []))
    missing = [g for g in sorted(enrolled) if g not in counts]
    miss = t("att_missing", lang, names=", ".join(class_name(g, lang) for g in missing)) if missing and counts else ""
    if changed:
        text = t("att_changed", lang, details=details, total=p + u)
    else:
        text = t("att_readback", lang, details=details, total=p + u, p=p, u=u, missing=miss)
    card = {"type": "attendance", "counts": {str(k): v for k, v in sorted(counts.items())}, "primary": p,
            "upper": u, "total": p + u, "missing": missing, "changed": order[-1] if order else None}
    return text, card


def _split_total(total: int, enrolled: dict[int, int], stage_totals: dict[str, int]) -> dict[int, int]:
    """Spread stage totals over classes in proportion to enrolment (read back as an estimate)."""
    out: dict[int, int] = {}
    groups = {"primary": [g for g in enrolled if g <= 5], "upper": [g for g in enrolled if g > 5]}
    if "primary" not in stage_totals and "upper" not in stage_totals:
        ep = sum(enrolled[g] for g in groups["primary"])
        eu = sum(enrolled[g] for g in groups["upper"])
        stage_totals = {"primary": round(total * ep / (ep + eu)), "upper": total - round(total * ep / (ep + eu))}
    for stage, gs in groups.items():
        n = stage_totals.get(stage)
        if n is None:
            continue
        e = sum(enrolled[g] for g in gs) or 1
        acc = 0
        for i, g in enumerate(sorted(gs)):
            share = n - acc if i == len(gs) - 1 else round(n * enrolled[g] / e)
            out[g] = share
            acc += share
    return out


def _plan_card(s: Session, lang: str) -> dict:
    snap = svc.snapshot(s)
    current = next((i["key"] for i in snap["plan"] if not i["issued"]), None)
    return {"type": "plan", "dish": snap["dish"], "items": snap["plan"], "current": current,
            "total": snap["attendance"]["total"], "roti_count": snap["roti_count"]}


def _next_item_text(s: Session, lang: str) -> tuple[str, str | None]:
    m = svc.get_day(s)
    for it in svc.plan(s, m):
        if not it.issued:
            return t("plan_item", lang, item=ing_name(it.key, lang), qty=it.say_hi if lang == "hi" else it.say_en), it.key
    return t("all_issued", lang), None


ISSUE_SENTENCE = {
    "salty": ("नमकीन", "too salty"), "spicy": ("तीखा", "too spicy"), "undercooked": ("कच्चा", "undercooked"),
    "burnt": ("जला हुआ", "burnt"), "watery": ("पतला", "watery"), "cold": ("ठंडा", "cold"), "bland": ("फीका", "bland"),
}


def _summary_text(p: Parsed, lang: str) -> str:
    dish = pick(DISH_TEXT.get(p.dish or "food", ("खाना", "the food")), lang)
    sentence_issues = [i for i in p.issues if i in ISSUE_SENTENCE]
    if not p.danger and sentence_issues:
        word = pick(ISSUE_SENTENCE[sentence_issues[0]], lang)
        return f"{dish} {word} था" if lang == "hi" else f"the {dish} was {word}"
    if not p.danger and ("less_food" in p.issues or "hungry" in p.issues):
        return "खाना कम मिला" if lang == "hi" else "the portion was small"
    parts = []
    if p.dish:
        parts.append(pick(DISH_TEXT.get(p.dish, (p.dish, p.dish)), lang))
    if p.danger:
        parts += [pick(DANGER_TEXT[d], lang) for d in p.danger]
    elif p.issues:
        parts += [pick(ISSUE_TEXT.get(i, (i, i)), lang) for i in p.issues]
    elif p.sentiment == 1:
        parts.append("अच्छा लगा" if lang == "hi" else "liked it")
    elif p.sentiment == -1:
        parts.append("पसंद नहीं आया" if lang == "hi" else "did not like it")
    return ", ".join(parts) or ("ठीक-ठाक" if lang == "hi" else "okay")


# ---------------------------------------------------------------- main entry

def handle(s: Session, session_id: str, role: str, text: str, lang: str = "hi") -> Turn:
    st = state_for(session_id, role)
    m = svc.get_day(s)
    dish = DISHES[m.dish]
    p = parse(text, role=role if role != "officer" else "teacher", pending=(st.pending or {}).get("kind"),
              pulse_key=dish.pulse, call_stage=st.call_stage if role == "parent" else None)
    rules_missed = p.intent == "unknown" or (role == "parent" and not (p.dish or p.issues or p.danger or p.sentiment)
                                             and p.intent != "hunger")
    if rules_missed and AI_UNDERSTAND:
        ai = AI_UNDERSTAND(text, role, {"pending": (st.pending or {}).get("kind"), "dish": dish.en,
                                        "pulse": dish.pulse})
        if ai is not None:
            p = ai
    if role == "parent":
        turn = _parent(s, st, p, lang)
    else:
        turn = _staff(s, st, p, role, lang)
    st.last_reply = turn.reply if turn.intent != "repeat" else st.last_reply
    svc.log(s, role, text, turn.intent, turn.reply, turn.source if p.source == "rules" else p.source)
    if p.source != "rules":
        turn.source = p.source
    return turn


def _staff(s: Session, st: State, p: Parsed, role: str, lang: str) -> Turn:
    m = svc.get_day(s)
    sc = svc.school(s)
    pd = p.to_dict()
    pending = st.pending

    # ---- safety: a danger word puts the dish on hold for inspection (immediate, no confirmation)
    if p.intent == "tasting" and p.tasting == "hold":
        note = ", ".join(pick(DANGER_TEXT.get(d, (d, d)), "hi") for d in p.danger) or p.text
        m.tasting, m.tasting_note, m.tasting_at = "hold", note, datetime.now()
        s.add(m)
        s.commit()
        st.pending = None
        danger = ", ".join(pick(DANGER_TEXT.get(d, (d, d)), lang) for d in p.danger) or p.text
        return Turn(t("taste_hold", lang, danger=danger), "tasting", pd,
                    {"type": "alert", "severity": "critical", "danger": p.danger}, severity="critical")

    # ---- closing an inspection
    if p.intent == "inspection":
        if m.tasting != "hold":
            return Turn(t("inspect_none", lang), "inspection", pd)
        m.tasting = "ok" if p.tasting == "ok" else "replaced"
        m.tasting_note = f"{m.tasting_note} · " + ("जांच के बाद ठीक" if p.tasting == "ok" else "खाना बदला गया")
        m.tasting_at = datetime.now()
        s.add(m)
        s.commit()
        key = "inspect_ok" if p.tasting == "ok" else "inspect_replaced"
        return Turn(t(key, lang), "inspection", pd, {"type": "tasting", "status": m.tasting, "inspected": True}, done=True)

    # ---- pending read-back
    if pending and p.intent in ("confirm", "deny", "correction") or (pending and pending["kind"] == "attendance"
                                                                       and p.intent == "attendance"):
        return _resolve_pending(s, st, p, lang, sc.enrolled)
    if not pending and p.intent in ("confirm", "deny", "correction"):
        return Turn(t("nothing_pending", lang), p.intent, pd)

    if p.intent == "attendance":
        counts = dict(p.classes)
        order = list(p.class_order)
        if not counts and p.stage_totals:
            total = p.stage_totals.get("total") or sum(v for k, v in p.stage_totals.items() if k != "total")
            counts = _split_total(total, sc.enrolled, p.stage_totals)
            pc, uc = calc.stage_counts(counts)
            st.pending = {"kind": "attendance", "counts": counts, "order": order, "estimated": True}
            return Turn(t("att_total_only", lang, total=pc + uc, p=pc, u=uc), "attendance", pd,
                        {"type": "attendance", "counts": {str(k): v for k, v in counts.items()}, "primary": pc,
                         "upper": uc, "total": pc + uc, "estimated": True, "missing": []}, pending="attendance")
        st.pending = {"kind": "attendance", "counts": counts, "order": order}
        text, card = _attendance_readback(counts, order, lang, sc.enrolled)
        return Turn(text, "attendance", pd, card, pending="attendance")

    if p.intent == "tasting":
        if role == "cook":
            return Turn(t("taste_teacher", lang), "tasting", pd)
        if m.tasting == "hold":
            return Turn(t("hold_first", lang), "tasting", pd)
        m.tasting = p.tasting or "ok"
        m.tasting_note = ", ".join(pick(ISSUE_TEXT.get(i, (i, i)), "hi") for i in p.issues)
        m.tasting_at = datetime.now()
        s.add(m)
        s.commit()
        if m.tasting == "issue":
            issues = ", ".join(pick(ISSUE_TEXT.get(i, (i, i)), lang) for i in p.issues) or "स्वाद ठीक नहीं"
            return Turn(t("taste_issue", lang, issues=issues), "tasting", pd,
                        {"type": "tasting", "status": "issue", "issues": p.issues})
        return Turn(t("taste_ok", lang), "tasting", pd, {"type": "tasting", "status": "ok"})

    if p.intent == "stock_receive" and p.item and p.qty_kg:
        st.pending = {"kind": "receive", "item": p.item, "kg": p.qty_kg}
        return Turn(t("rcv_readback", lang, item=ing_name(p.item, lang), qty=calc.say_qty(p.qty_kg, lang)),
                    "stock_receive", pd, {"type": "receive", "item": p.item, "kg": p.qty_kg}, pending="receive")

    if p.intent == "leftover":
        return _leftover(s, st, p, lang)

    if p.intent in ("plan", "stock_issue", "next_step", "repeat") and m.attendance_at is None and p.intent != "repeat":
        return Turn(t("no_attendance", lang), p.intent, pd)

    if p.intent == "plan":
        st.step = 0
        intro = t("plan_intro", lang, dish=pick((DISHES[m.dish].hi, DISHES[m.dish].en), lang),
                  total=sum(m.counts.values()))
        tip = svc.snapshot(s)["tip"]
        if tip and st.step == 0:
            intro += tip[f"voice_{lang}"] + " "
        first = next((it for it in svc.plan(s, m) if not it.issued), None)
        if first:
            qty = first.say_hi if lang == "hi" else first.say_en
            intro += (f"सबसे पहले {ing_name(first.key, lang)} निकालिए — {qty}।" if lang == "hi"
                      else f"First, take out the {ing_name(first.key, lang).lower()} — {qty}.")
        return Turn(intro, "plan", pd, _plan_card(s, lang))

    if p.intent == "stock_issue":
        return _issue(s, st, p, lang)

    if p.intent == "next_step":
        _, remaining = _next_item_text(s, lang)
        if remaining:  # still items to take out — guide that first
            nxt, _ = _next_item_text(s, lang)
            return Turn(nxt, "next_step", pd, _plan_card(s, lang))
        steps = cooking_steps(DISHES[m.dish], svc.plan(s, m), lang)
        if st.step >= len(steps):
            return Turn(t("steps_done", lang), "next_step", pd, {"type": "steps", "steps": steps, "current": len(steps)})
        text = t("step", lang, n=st.step + 1, text=steps[st.step])
        st.step += 1
        return Turn(text, "next_step", pd, {"type": "steps", "steps": steps, "current": st.step - 1})

    if p.intent == "repeat":
        return Turn(st.last_reply or t(f"help_{'cook' if role == 'cook' else 'teacher'}", lang), "repeat", pd)

    if p.intent == "help":
        return Turn(t(f"help_{'cook' if role == 'cook' else 'teacher'}", lang), "help", pd)

    ex = EXAMPLES["cook" if role == "cook" else "teacher"]
    return Turn(t("not_understood", lang, example=pick(ex, lang)), "unknown", pd)


def _resolve_pending(s: Session, st: State, p: Parsed, lang: str, enrolled: dict[int, int]) -> Turn:
    pending = st.pending or {}
    kind = pending.get("kind")
    pd = p.to_dict()
    if p.intent == "deny":
        if kind == "attendance":
            return Turn(t("say_correct", lang), "deny", pd, pending=kind)
        st.pending = None
        return Turn(t("cancelled", lang), "deny", pd)

    if kind == "attendance" and p.intent in ("correction", "attendance"):
        counts: dict[int, int] = {int(k): v for k, v in pending["counts"].items()}
        order: list[int] = list(pending.get("order", []))
        changed: list[int] = []
        if p.classes:
            counts.update(p.classes)
            order += p.class_order
            changed = list(p.class_order)
        elif p.numbers and order:
            counts[order[-1]] = int(p.numbers[0])
            changed = [order[-1]]
        elif p.numbers:
            return Turn(t("correction_which", lang), "correction", pd, pending=kind)
        st.pending = {"kind": "attendance", "counts": counts, "order": order}
        text, card = _attendance_readback(counts, order, lang, enrolled, changed)
        return Turn(text, p.intent, pd, card, pending="attendance")

    if kind in ("receive", "leftover") and p.intent == "correction" and p.qty is not None:
        if kind == "receive":
            pending["kg"] = p.qty_kg or p.qty
            st.pending = pending
            return Turn(t("rcv_readback", lang, item=ing_name(pending["item"], lang),
                          qty=calc.say_qty(pending["kg"], lang)), "correction", pd, pending=kind)
        pending.update(qty=p.qty, unit=p.unit or pending.get("unit"))
        return _leftover_readback(st, pending, lang, pd)

    if p.intent != "confirm":
        return Turn(t("nothing_pending", lang), p.intent, pd)

    st.pending = None
    m = svc.get_day(s)
    if kind == "attendance":
        counts = {int(k): v for k, v in pending["counts"].items()}
        for g in enrolled:
            counts.setdefault(g, 0)
        m.counts_json = json.dumps({str(k): v for k, v in sorted(counts.items())})
        m.attendance_at = datetime.now()
        s.add(m)
        s.commit()
        dish = DISHES[m.dish]
        total = sum(counts.values())
        return Turn(t("att_saved", lang, total=total, dish=pick((dish.hi, dish.en), lang)), "confirm", pd,
                    {"type": "saved", "what": "attendance", "total": total, "plan": _plan_card(s, lang)}, done=True)
    if kind == "receive":
        bal = svc.move_stock(s, m.day, pending["item"], "receive", pending["kg"], None, p.text)
        return Turn(t("rcv_saved", lang, item=ing_name(pending["item"], lang), bal=calc.say_qty(bal, lang)), "confirm",
                    pd, {"type": "saved", "what": "stock", "item": pending["item"], "balance_kg": bal}, done=True)
    if kind == "leftover":
        return _save_leftover(s, m, pending, lang, pd)
    return Turn(t("nothing_pending", lang), "confirm", pd)


def _issue(s: Session, st: State, p: Parsed, lang: str) -> Turn:
    m = svc.get_day(s)
    items = {i.key: i for i in svc.plan(s, m)}
    key = p.item if p.item in items else next((k for k, i in items.items() if not i.issued), None)
    if key is None:
        return Turn(t("all_issued", lang), "stock_issue", p.to_dict(), _plan_card(s, lang))
    planned = items[key].kg
    kg = p.qty_kg if p.qty_kg else planned
    bal = svc.move_stock(s, m.day, key, "issue", kg, planned, p.text)
    text = t("issued", lang, item=ing_name(key, lang), qty=calc.say_qty(kg, lang))
    warned = False
    if abs(kg - planned) > max(0.1 * planned, 0.05):
        text = t("issue_dev", lang, item=ing_name(key, lang), plan=calc.say_qty(planned, lang))
        risk = calc.NUTRIENT_RISK.get(INGREDIENTS[key].category)
        if risk and kg < 0.9 * planned:
            text += t("nutrient_warn", lang, risk=risk[0] if lang == "hi" else risk[1])
            warned = True
    need = calc.daily_need_kg(*calc.stage_counts(m.counts)).get(key, 0)
    if need and bal < 2 * need and INGREDIENTS[key].category not in ("condiment", "veg"):
        text += t("low_stock", lang, item=ing_name(key, lang), bal=calc.say_qty(max(bal, 0), lang))
    if warned:  # stop here so the cook fixes the shortfall first
        return Turn(text, "stock_issue", p.to_dict(), _plan_card(s, lang))
    nxt, _ = _next_item_text(s, lang)
    return Turn(text + nxt, "stock_issue", p.to_dict(), _plan_card(s, lang))


def _leftover(s: Session, st: State, p: Parsed, lang: str) -> Turn:
    m = svc.get_day(s)
    dish = DISHES[m.dish]
    if p.nothing_left:
        pending = {"kind": "leftover", "component": None, "qty": 0, "unit": "kg", "nothing": True}
        return _save_leftover(s, m, pending, lang, p.to_dict())
    if p.qty is None:
        return Turn(t("left_which", lang), "leftover", p.to_dict())
    comp = calc.resolve_component(dish, p.dish)
    pending = {"kind": "leftover", "component": comp, "qty": p.qty, "unit": p.unit}
    return _leftover_readback(st, pending, lang, p.to_dict())


def _leftover_readback(st: State, pending: dict, lang: str, pd: dict) -> Turn:
    st.pending = pending
    comp = pending["component"]
    kg = calc.leftover_to_kg(pending["qty"], pending["unit"], comp)
    approx = ""
    if pending["unit"] not in (None, "kg", "g"):
        approx = f", यानी लगभग {calc.say_qty(kg, 'hi')}" if lang == "hi" else f", about {calc.say_qty(kg, 'en')}"
    dish_name = pick(DISH_TEXT.get(comp, (comp, comp)), lang)
    return Turn(t("left_readback", lang, dish=dish_name, qty=spoken_qty(pending["qty"], pending["unit"], lang),
                  approx=approx), "leftover", pd,
                {"type": "leftover", "component": comp, "kg": round(kg, 2)}, pending="leftover")


def _protein_part(protein: float, lang: str) -> str:
    norm = NORMS["primary"]["protein"]
    if protein < norm:
        return (f", पर प्रोटीन सिर्फ़ {protein} ग्राम — मानक {norm} से कम" if lang == "hi"
                else f", but only {protein} g protein — below the {norm} g norm")
    return f" और {protein} ग्राम प्रोटीन" if lang == "hi" else f" and {protein} g protein"


def _save_leftover(s: Session, m, pending: dict, lang: str, pd: dict) -> Turn:
    left = m.leftovers
    if not pending.get("nothing"):
        comp = pending["component"]
        left[comp] = round(left.get(comp, 0) + calc.leftover_to_kg(pending["qty"], pending["unit"], comp), 2)
    m.leftovers_json = json.dumps(left)
    m.leftovers_at = datetime.now()
    s.add(m)
    s.commit()
    snap = svc.snapshot(s)
    pct = round((snap["eaten"] or 0) * 100)
    nut = (snap["nutrition"]["eaten"] or {}).get("primary", {"kcal": 0, "protein": 0})
    if pending.get("nothing"):
        text = t("left_none", lang)
    elif nut["protein"] < NORMS["primary"]["protein"]:  # lead with the problem
        text = (f"नोट कर लिया। बच्चों ने {pct}% खाना खाया, लेकिन हर बच्चे को सिर्फ़ {nut['protein']} ग्राम प्रोटीन मिला — "
                f"जो {NORMS['primary']['protein']} ग्राम के नॉर्म से कम है।"
                if lang == "hi" else
                f"Noted. Children ate {pct}% of the food, but each child got only {nut['protein']} g of protein — "
                f"below the {NORMS['primary']['protein']} g norm.")
    else:
        text = t("left_saved", lang, pct=pct, kcal=nut["kcal"], protein_part=_protein_part(nut["protein"], lang))
    return Turn(text, "confirm" if not pending.get("nothing") else "leftover", pd,
                {"type": "eaten", "pct": pct, "nutrition": snap["nutrition"], "score": snap["score"]}, done=True)


# ---------------------------------------------------------------- parent call

def start_call(session_id: str, lang: str, dish: str = "") -> Turn:
    st = state_for(session_id, "parent")
    st.call_stage, st.call = 1, {}
    text = t("call_greeting", lang, dish=dish or ("खाना" if lang == "hi" else "the meal"))
    st.last_reply = text
    return Turn(text, "call_start", {}, {"type": "call", "stage": 1})


def _parent(s: Session, st: State, p: Parsed, lang: str) -> Turn:
    pd = p.to_dict()
    if st.call_stage == 0:
        st.call_stage = 1
    if st.call_stage == 1:
        if not (p.dish or p.issues or p.danger or p.sentiment):
            if not st.call.get("retried"):
                st.call["retried"] = True
                return Turn(t("call_unclear", lang), "feedback", pd, {"type": "call", "stage": 1})
        st.call.update(dish=p.dish, sentiment=p.sentiment or 0, issues=list(p.issues), danger=list(p.danger),
                       said=p.text, hungry=p.hungry)
        if p.danger:
            _save_feedback(s, st, urgent=True, source=p.source)
            st.call_stage = 3
            return Turn(t("call_ack", lang, summary=_summary_text(p, lang)) + t("call_urgent", lang), "feedback", pd,
                        {"type": "call", "stage": 3, "urgent": True, "summary": st.call}, done=True,
                        severity="critical")
        st.call_stage = 2
        extra = AI_CALL_REPLY(st.call, p.text, p, lang) if AI_CALL_REPLY else None
        reply = (extra + " " if extra else t("call_ack", lang, summary=_summary_text(p, lang))) + t("call_q2", lang)
        return Turn(reply, "feedback", pd, {"type": "call", "stage": 2, "summary": st.call},
                    source="ai" if extra else "rules")
    if st.call_stage == 2:
        hungry = p.hungry
        st.call["hungry"] = hungry if hungry is not None else st.call.get("hungry")
        if p.issues:
            st.call["issues"] = sorted(set(st.call.get("issues", [])) | set(p.issues))
        st.call["said"] = f"{st.call.get('said', '')} | {p.text}"
        _save_feedback(s, st, urgent=bool(p.danger), source=p.source)
        st.call_stage = 3
        reply = t("call_urgent", lang) if p.danger else t("call_thanks", lang)
        return Turn(reply, "hunger", pd, {"type": "call", "stage": 3, "summary": st.call}, done=True,
                    severity="critical" if p.danger else None)
    return Turn(t("call_thanks", lang), "feedback", pd, {"type": "call", "stage": 3}, done=True)


def _save_feedback(s: Session, st: State, urgent: bool, source: str) -> None:
    c = st.call
    issues = list(c.get("issues", []))
    if c.get("hungry") and "hungry" not in issues and "less_food" not in issues:
        issues.append("hungry")
    s.add(Feedback(day=svc.today(), dish=c.get("dish"), sentiment=-1 if urgent else int(c.get("sentiment") or 0),
                   issues=",".join(sorted(set(issues + list(c.get("danger", []))))), hungry=c.get("hungry"),
                   urgent=urgent, said=str(c.get("said", ""))[:300], source=source))
    s.commit()
