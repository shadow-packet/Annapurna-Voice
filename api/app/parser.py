"""Deterministic intent parser for kitchen / classroom / parent speech.

Rules run first and always decide safety words and numbers. An optional LLM
(see ai.py) is consulted only when this returns intent "unknown".
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Literal

from . import lexicon as L
from .numbers import NumSpan, find_numbers
from .textnorm import Token, has_phrase, tokenize

Role = Literal["teacher", "cook", "parent", "officer"]

INTENTS = (
    "attendance", "correction", "confirm", "deny", "stock_receive", "stock_issue", "plan",
    "next_step", "repeat", "tasting", "inspection", "leftover", "feedback", "hunger", "help", "unknown",
)


@dataclass
class Parsed:
    intent: str = "unknown"
    text: str = ""
    classes: dict[int, int] = field(default_factory=dict)  # grade -> count
    class_order: list[int] = field(default_factory=list)
    stage_totals: dict[str, int] = field(default_factory=dict)  # primary/upper/total
    numbers: list[float] = field(default_factory=list)
    item: str | None = None  # ingredient key
    qty: float | None = None
    unit: str | None = None  # kg/g/l/katori/bhagona/balti
    qty_kg: float | None = None  # only for weight units
    dish: str | None = None  # rice/pulse/main/veg/roti/food
    tasting: str | None = None  # ok / issue / hold (+ inspection outcome: ok / replaced)
    danger: list[str] = field(default_factory=list)
    issues: list[str] = field(default_factory=list)
    sentiment: int | None = None  # -1, 0, 1
    hungry: bool | None = None
    nothing_left: bool = False
    source: str = "rules"
    confidence: float = 1.0

    def to_dict(self) -> dict:
        d = asdict(self)
        d["classes"] = {str(k): v for k, v in self.classes.items()}
        return d


def _matches(tokens: list[Token], lex: L.Lexicon) -> list[tuple[int, object]]:
    out = []
    for i, t in enumerate(tokens):
        if t.num is not None:
            continue
        v = lex.match(t)
        if v is not None:
            out.append((i, v))
    return out


def _any(tokens: list[Token], lex: L.Lexicon) -> bool:
    return bool(_matches(tokens, lex))


def _danger(tokens: list[Token]) -> list[str]:
    found = [str(v) for _, v in _matches(tokens, L.DANGER)]
    for code, phrases in L.DANGER_PHRASES.items():
        if has_phrase(tokens, phrases):
            found.append(code)
    return sorted(set(found))


def _negated_after(tokens: list[Token], idx: int, window: int = 3) -> bool:
    for t in tokens[idx + 1: idx + 1 + window]:
        if L.NO.match(t):
            return True
    return False


def _negated_before(tokens: list[Token], idx: int) -> bool:
    return idx > 0 and bool(L.NO.match(tokens[idx - 1]))


def _unit_after(tokens: list[Token], span: NumSpan) -> str | None:
    for k in (span.end, span.end + 1):
        if k < len(tokens):
            u = L.UNITS.match(tokens[k])
            if u:
                return str(u)
    return None


def _to_kg(qty: float, unit: str | None) -> float | None:
    if unit in (None, "kg"):
        return qty
    if unit == "g":
        return qty / 1000
    if unit == "l":
        return qty  # oil: 1 litre ≈ 0.92 kg; close enough for stock talk
    return None


def _item(tokens: list[Token], pulse_key: str | None) -> str | None:
    found = _matches(tokens, L.INGREDIENTS)
    if found:
        return str(found[0][1])
    if _any(tokens, L.PULSE_GENERIC):
        return pulse_key or "turdal"
    return None


def _quantity(tokens: list[Token], spans: list[NumSpan]) -> tuple[float | None, str | None]:
    """Prefer a number that has a unit right after it."""
    for s in spans:
        u = _unit_after(tokens, s)
        if u:
            return s.value, u
    # "आधा भगोना" — fraction followed by unit is already a span; else first number
    if spans:
        return spans[0].value, None
    for i, t in enumerate(tokens):
        u = L.UNITS.match(t)
        if u:  # "भगोना चावल बचा" → one vessel
            return 1.0, str(u)
    return None, None


def _attendance(tokens: list[Token], spans: list[NumSpan]) -> tuple[dict[int, int], list[int], dict[str, int]]:
    classes: dict[int, int] = {}
    order: list[int] = []
    totals: dict[str, int] = {}
    used: set[int] = set()

    anchors: list[tuple[int, int]] = []  # (token index, grade)
    for i, t in enumerate(tokens):
        if t.ordinal is not None:
            anchors.append((i, t.ordinal))
            continue
        g = L.CLASS_ORDINALS.match(t) if t.num is None else None
        if isinstance(g, int):
            anchors.append((i, g))
            continue
        # "class 3 28" / "कक्षा 3 में 28"
        if L.CLASS_WORDS.match(t) and i + 1 < len(tokens) and tokens[i + 1].num is not None:
            grade = int(tokens[i + 1].num or 0)
            if 0 <= grade <= 8:
                anchors.append((i + 1, grade))
                for si, s in enumerate(spans):
                    if s.start == i + 1:
                        used.add(si)

    stage_anchors: list[tuple[int, str]] = []
    for i, t in enumerate(tokens):
        st = L.STAGE_WORDS.match(t) if t.num is None else None
        if not st:
            continue
        # "उच्च प्राथमिक" / "upper primary" is one stage, not two.
        if st == "primary" and stage_anchors and stage_anchors[-1] == (i - 1, "upper"):
            continue
        stage_anchors.append((i, str(st)))

    positions = sorted([a[0] for a in anchors] + [s[0] for s in stage_anchors])

    def next_anchor(pos: int) -> int:
        later = [p for p in positions if p > pos]
        return later[0] if later else len(tokens)

    def take_after(pos: int) -> NumSpan | None:
        limit = next_anchor(pos)
        for si, s in enumerate(spans):
            if si not in used and pos < s.start < limit and s.value == int(s.value):
                used.add(si)
                return s
        return None

    def take_before(pos: int) -> NumSpan | None:
        for si in range(len(spans) - 1, -1, -1):
            s = spans[si]
            if si not in used and s.end <= pos and s.end >= pos - (3 if number_first else 1):
                used.add(si)
                return s
        return None

    all_anchor_pos = sorted([a[0] for a in anchors] + [s[0] for s in stage_anchors])
    number_first = bool(spans and all_anchor_pos and spans[0].start < all_anchor_pos[0])

    def take(pos: int) -> NumSpan | None:
        return (take_before(pos) or take_after(pos)) if number_first else (take_after(pos) or take_before(pos))

    for pos, grade in anchors:
        s = take(pos)
        if s is not None and 0 <= s.value <= 200:
            classes[grade] = int(s.value)
            if grade in order:
                order.remove(grade)
            order.append(grade)
    for pos, stage in stage_anchors:
        s = take(pos)
        if s is not None and 0 <= s.value <= 2000:
            totals[stage] = int(s.value)
    return classes, order, totals


def _feedback(p: Parsed, tokens: list[Token]) -> None:
    dishes = _matches(tokens, L.DISHES)
    specific = [d for _, d in dishes if d != "food"]
    p.dish = str(specific[0]) if specific else (str(dishes[0][1]) if dishes else None)

    pos = 0
    neg = 0
    for i, _ in _matches(tokens, L.POSITIVE):
        if _negated_after(tokens, i) or _negated_before(tokens, i):
            neg += 1
        else:
            pos += 1
    neg += len(_matches(tokens, L.NEGATIVE))

    issues: list[str] = []
    salt_idx = [i for i, v in _matches(tokens, L.INGREDIENTS) if v == "salt"]
    for i, issue in _matches(tokens, L.ISSUES):
        issue = str(issue)
        if issue == "less_food" and any(abs(i - s) <= 2 for s in salt_idx):
            issue = "bland"  # "नमक कम" = less salt, not less food
        if issue == "hungry" and _negated_before(tokens, i):
            continue  # "भूख नहीं" handled as not hungry
        issues.append(issue)
    if has_phrase(tokens, ["pet nahi bhara", "पेट नहीं भरा", "pet nahin bhara", "not enough", "पूरा नहीं", "थोड़ा मिला", "थोड़ा सा मिला", "thoda mila", "thoda sa mila"]):
        issues.append("less_food")
    if has_phrase(tokens, ["namak zyada", "नमक ज्यादा", "नमक ज़्यादा", "too much salt", "zyada namak"]):
        issues.append("salty")
    if has_phrase(tokens, ["paani jaisa", "पानी जैसा", "पानी जैसी", "pani jaisa"]):
        issues.append("watery")
    if has_phrase(tokens, ["jal gaya", "jal gayi", "जल गया", "जल गई", "जल गयी"]):
        issues.append("burnt")
    if has_phrase(tokens, ["nahi khaya", "नहीं खाया", "nahin khaya", "didn't eat", "did not eat", "खाया नहीं",
                           "khaya nahi", "नहीं खाई", "nahi khayi"]):
        neg += 1
    p.issues = sorted(set(issues))
    issue_pos = [i for i, _ in _matches(tokens, L.ISSUES)]
    if issue_pos and specific:
        dish_pos = [(i, d) for i, d in dishes if d != "food"]
        first = issue_pos[0]
        before = [x for x in dish_pos if x[0] < first]
        p.dish = str((before[-1] if before else min(dish_pos, key=lambda x: abs(x[0] - first)))[1])
    p.hungry = True if {"hungry", "less_food"} & set(p.issues) else None
    if p.danger:
        p.sentiment = -1
    elif (neg or p.issues) and pos:
        p.sentiment = 0
    elif neg or p.issues:
        p.sentiment = -1
    elif pos:
        p.sentiment = 1
    else:
        p.sentiment = 0


def _hunger_answer(tokens: list[Token]) -> bool | None:
    """Answer to 'was the child's stomach full?' → hungry?"""
    if has_phrase(tokens, ["pet bhar gaya", "पेट भर गया", "भर गया", "bhar gaya", "full", "pet bhara"]) and not _any(tokens, L.NO):
        return False
    if _any(tokens, L.ISSUES) and any(v in ("hungry", "less_food") for _, v in _matches(tokens, L.ISSUES)):
        return True
    if _any(tokens, L.NO):
        return True
    if _any(tokens, L.YES):
        return False
    return None


def parse(text: str, role: Role = "teacher", pending: str | None = None,
          pulse_key: str | None = None, call_stage: int | None = None) -> Parsed:
    p = Parsed(text=text)
    tokens = tokenize(text)
    if not tokens:
        return p
    spans = find_numbers(tokens)
    p.numbers = [s.value for s in spans]
    p.danger = _danger(tokens)
    yes = _any(tokens, L.YES)
    no = _any(tokens, L.NO)

    # Parent call -------------------------------------------------------------
    if role == "parent":
        if call_stage == 2 and not p.danger:
            p.intent = "hunger"
            _feedback(p, tokens)
            p.hungry = _hunger_answer(tokens)
            if p.hungry is None and p.issues:
                p.hungry = bool({"hungry", "less_food"} & set(p.issues))
            return p
        p.intent = "feedback"
        _feedback(p, tokens)
        return p

    # Closing an inspection: "जांच हो गई, ठीक है" / "खाना बदल दिया".
    if role in ("teacher", "cook"):
        if has_phrase(tokens, L.REPLACED_CUES):
            p.intent, p.tasting = "inspection", "replaced"
            return p
        if has_phrase(tokens, L.INSPECT_OK_CUES):
            p.intent, p.tasting = "inspection", "ok"
            return p

    # Safety first: a danger word puts the dish on hold for inspection (never auto-served).
    if p.danger and role in ("teacher", "cook"):
        p.intent = "tasting"
        p.tasting = "hold"
        return p

    classes, order, totals = _attendance(tokens, spans)

    # Pending read-back ------------------------------------------------------
    if pending:
        if no and (classes or spans):
            p.intent = "correction"
            p.classes, p.class_order, p.stage_totals = classes, order, totals
            if not classes and spans:
                p.qty, p.unit = _quantity(tokens, spans)
                p.qty_kg = _to_kg(p.qty, p.unit) if p.qty is not None else None
            return p
        if pending == "attendance" and classes:
            p.intent = "attendance"
            p.classes, p.class_order, p.stage_totals = classes, order, totals
            return p
        if no and not spans:
            p.intent = "deny"
            return p
        if yes and not spans:
            p.intent = "confirm"
            return p

    # Stock received ---------------------------------------------------------
    item = _item(tokens, pulse_key)
    if role != "parent" and has_phrase(tokens, L.RECEIVE_CUES) and item and spans:
        p.intent = "stock_receive"
        p.item = item
        p.qty, p.unit = _quantity(tokens, spans)
        p.qty_kg = _to_kg(p.qty, p.unit) if p.qty is not None else None
        return p

    # Tasting ----------------------------------------------------------------
    if has_phrase(tokens, L.TASTE_CUES):
        p.intent = "tasting"
        _feedback(p, tokens)
        p.tasting = "issue" if (p.issues or p.sentiment == -1) else "ok"
        return p

    # Leftovers --------------------------------------------------------------
    if has_phrase(tokens, L.LEFTOVER_CUES) or has_phrase(tokens, L.NOTHING_LEFT):
        p.intent = "leftover"
        dishes = [d for _, d in _matches(tokens, L.DISHES) if d not in ("food",)]
        p.dish = str(dishes[0]) if dishes else None
        if has_phrase(tokens, L.NOTHING_LEFT) and not spans:
            p.nothing_left = True
            p.qty, p.unit, p.qty_kg = 0.0, "kg", 0.0
            return p
        p.qty, p.unit = _quantity(tokens, spans)
        p.qty_kg = _to_kg(p.qty, p.unit) if p.qty is not None and p.unit in (None, "kg", "g") else None
        return p

    # Stock issue ("ले लिया") -------------------------------------------------
    if has_phrase(tokens, L.ISSUE_CUES):
        p.intent = "stock_issue"
        p.item = item
        if spans:
            p.qty, p.unit = _quantity(tokens, spans)
            p.qty_kg = _to_kg(p.qty, p.unit) if p.qty is not None else None
        return p

    if has_phrase(tokens, L.REPEAT_CUES):
        p.intent = "repeat"
        return p
    if has_phrase(tokens, L.NEXT_CUES):
        p.intent = "next_step"
        return p

    # Attendance ---------------------------------------------------------------
    if classes or totals:
        p.intent = "attendance"
        p.classes, p.class_order, p.stage_totals = classes, order, totals
        return p
    if _any(tokens, L.ATTENDANCE_CUES) and spans:
        p.intent = "attendance"
        p.stage_totals = {"total": int(spans[0].value)}
        return p

    if has_phrase(tokens, L.PLAN_CUES):
        p.intent = "plan"
        return p

    if no and not spans:
        p.intent = "deny"
        return p
    if yes and not spans:
        p.intent = "confirm"
        return p
    if has_phrase(tokens, L.HELP_CUES):
        p.intent = "help"
        return p
    p.confidence = 0.0
    return p
