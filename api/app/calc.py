"""All kitchen maths. Deterministic — never decided by an LLM."""

from __future__ import annotations

from collections import Counter
from dataclasses import asdict, dataclass

from .menu import (DISHES, INGREDIENTS, NORMS, ROTI_KG, VESSEL_KG, Dish, nutrition_per_child,
                   per_child_grams)


def stage_of(grade: int) -> str:
    return "primary" if grade <= 5 else "upper"


def stage_counts(counts: dict[int, int]) -> tuple[int, int]:
    p = sum(v for g, v in counts.items() if stage_of(g) == "primary")
    u = sum(v for g, v in counts.items() if stage_of(g) == "upper")
    return p, u


# ---------------------------------------------------------------- quantities

def round_kg(kg: float, category: str) -> float:
    if kg <= 0:
        return 0.0
    if category in ("oil", "condiment") or kg < 1:
        return max(0.01, round(kg * 100) / 100)  # 10 g steps
    if category == "pulses":
        return round(kg * 20) / 20  # 50 g steps
    return round(kg * 4) / 4  # quarter kilo


def say_qty(kg: float, lang: str = "hi") -> str:
    """Speakable quantity: 'सवा सात किलो', '700 ग्राम', '7 and a quarter kilo'."""
    if kg < 1:
        g = int(round(kg * 1000 / 10) * 10)
        return f"{g} ग्राम" if lang == "hi" else f"{g} grams"
    q = round(kg * 4) / 4
    if abs(q - kg) > 0.01:  # not a quarter: say it exactly, "5 किलो 650 ग्राम"
        whole, grams = int(kg), int(round((kg - int(kg)) * 1000 / 10) * 10)
        return f"{whole} किलो {grams} ग्राम" if lang == "hi" else f"{whole} kilo {grams} grams"
    whole, frac = int(q), q - int(q)
    if lang == "hi":
        if frac == 0:
            return f"{whole} किलो"
        if frac == 0.25:
            return f"सवा {whole} किलो"
        if frac == 0.5:
            return {1: "डेढ़ किलो", 2: "ढाई किलो"}.get(whole, f"साढ़े {whole} किलो")
        return f"पौने {whole + 1} किलो"
    if frac == 0:
        return f"{whole} kilo"
    word = {0.25: "a quarter", 0.5: "a half", 0.75: "three quarters"}[frac]
    return f"{whole} and {word} kilo"


@dataclass
class PlanItem:
    key: str
    hi: str
    en: str
    kg: float
    say_hi: str
    say_en: str
    issued_kg: float = 0.0
    issued: bool = False


def plan_for(dish: Dish, primary: int, upper: int) -> list[PlanItem]:
    gp, gu = per_child_grams(dish, "primary"), per_child_grams(dish, "upper")
    items = []
    for key in gp:
        ing = INGREDIENTS[key]
        kg = round_kg((gp[key] * primary + gu[key] * upper) / 1000, ing.category)
        items.append(PlanItem(key, ing.hi, ing.en, kg, say_qty(kg, "hi"), say_qty(kg, "en")))
    return items


def roti_count(dish: Dish, primary: int, upper: int) -> int | None:
    if dish.style != "roti":
        return None
    flour = (NORMS["primary"]["grains"] * primary + NORMS["upper"]["grains"] * upper) / 1000
    return int(flour * 1.4 / ROTI_KG)


# ---------------------------------------------------------------- consumption

def leftover_to_kg(qty: float, unit: str | None, component: str) -> float:
    if unit in VESSEL_KG:
        return qty * VESSEL_KG[unit]
    if unit == "g":
        return qty / 1000
    if unit is None and component == "roti":
        return qty * ROTI_KG
    return qty


def resolve_component(dish: Dish, spoken: str | None) -> str:
    keys = [c.key for c in dish.components]
    if spoken in keys:
        return spoken
    if spoken in ("rice", "main", "food", None):
        for k in ("main", "rice", "roti"):
            if k in keys:
                return k
    if spoken == "veg" and "veg" not in keys:
        return "main" if "main" in keys else "pulse"
    return keys[0]


def cooked_kg(dish: Dish, raw: dict[str, float]) -> dict[str, float]:
    out = {}
    for c in dish.components:
        out[c.key] = round(sum(raw.get(i, 0) for i in c.ingredients) * c.yield_factor, 2)
    return out


def component_kcal(dish: Dish, raw: dict[str, float]) -> dict[str, float]:
    return {c.key: sum(raw.get(i, 0) * INGREDIENTS[i].kcal * 10 for i in c.ingredients) for c in dish.components}


def eaten_fraction(dish: Dish, raw: dict[str, float], leftovers: dict[str, float]) -> float:
    cooked = cooked_kg(dish, raw)
    weights = component_kcal(dish, raw)
    total = sum(weights.values()) or 1
    eaten = 0.0
    for key, w in weights.items():
        left = min(leftovers.get(key, 0.0), cooked.get(key, 0) or 0)
        frac = 1 - (left / cooked[key]) if cooked.get(key) else 1
        eaten += w * frac
    return max(0.0, min(1.0, eaten / total))


# ---------------------------------------------------------------- feedback & score

@dataclass
class FeedbackSummary:
    calls: int = 0
    positive: int = 0
    neutral: int = 0
    negative: int = 0
    hungry: int = 0
    urgent: int = 0
    issues: dict[str, int] | None = None
    dishes: dict[str, int] | None = None


def summarise_feedback(rows: list) -> FeedbackSummary:
    s = FeedbackSummary(issues={}, dishes={})
    issues: Counter[str] = Counter()
    dish_issue: Counter[str] = Counter()
    for r in rows:
        s.calls += 1
        if r.sentiment > 0:
            s.positive += 1
        elif r.sentiment < 0:
            s.negative += 1
        else:
            s.neutral += 1
        s.hungry += 1 if r.hungry else 0
        s.urgent += 1 if r.urgent else 0
        for i in filter(None, (r.issues or "").split(",")):
            issues[i] += 1
            dish_issue[f"{r.dish or 'food'}:{i}"] += 1
    s.issues = dict(issues.most_common())
    s.dishes = dict(dish_issue.most_common())
    return s


@dataclass
class Score:
    total: int
    consumption: float
    nutrition: float
    parents: float
    process: float
    capped: bool
    pending: list[str]


def truth_score(*, has_attendance: bool, tasting: str, eaten: float | None, delivered_ratio: float | None,
                issue_ok: bool | None, fb: FeedbackSummary) -> Score:
    pending = []
    consumption = 35 * eaten if eaten is not None else 0.0
    if eaten is None:
        pending.append("leftovers")
    nutrition = 20 * min(1.0, delivered_ratio) if delivered_ratio is not None else 0.0
    if delivered_ratio is None:
        pending.append("nutrition")
    if fb.calls:
        good = (fb.positive + 0.5 * fb.neutral) / fb.calls
        parents = 30 * good * (1 - 0.5 * fb.hungry / fb.calls)
    else:
        parents = 0.0
        pending.append("parents")
    process = (5 if has_attendance else 0) + {"ok": 5, "replaced": 3, "issue": 2}.get(tasting, 0) \
        + (5 if issue_ok else 0)
    total = consumption + nutrition + parents + process
    capped = tasting == "hold" or fb.urgent > 0  # unresolved inspection or illness report
    if capped:
        total = min(total, 40)
    return Score(round(total), round(consumption, 1), round(nutrition, 1), round(parents, 1), process, capped, pending)


# ---------------------------------------------------------------- alerts & tips

ISSUE_TEXT = {
    "salty": ("नमकीन", "too salty"), "spicy": ("तीखा", "too spicy"), "undercooked": ("कच्चा", "undercooked"),
    "burnt": ("जला हुआ", "burnt"), "watery": ("पतला", "watery"), "cold": ("ठंडा", "cold"),
    "bland": ("फीका", "bland"), "less_food": ("कम मिला", "not enough"), "hungry": ("भूखे रहे", "still hungry"),
}
TIP_TEXT = {
    "salty": ("आज नमक थोड़ा कम डालें।", "use a little less salt today."),
    "spicy": ("आज मिर्च कम रखें, छोटे बच्चे तीखा नहीं खाते।", "Go easy on chilli today; small children leave spicy food."),
    "undercooked": ("आज चावल 10 मिनट ज़्यादा पकाएं।", "cook the rice 10 minutes longer today."),
    "burnt": ("आंच धीमी रखें और बीच-बीच में चलाते रहें।", "Keep the flame low and stir often."),
    "watery": ("दाल थोड़ी गाढ़ी बनाएं, पानी कम रखें।", "Make the dal a little thicker — less water."),
    "cold": ("खाना ढककर रखें और गरम परोसें।", "Keep food covered and serve it hot."),
    "bland": ("तड़का अच्छे से लगाएं, नमक सही मात्रा में डालें।", "Add a proper tadka and the right amount of salt."),
    "less_food": ("पूरी मात्रा पकाएं और हर बच्चे को पूरा परोसें।", "Cook the full quantity and serve every child a full plate."),
    "hungry": ("पूरी मात्रा पकाएं, बचा हो तो दोबारा परोसें।", "Cook the full quantity and offer second helpings."),
}


def cook_tip(fb: FeedbackSummary, dish_hi: str | None = None) -> dict | None:
    if not fb.calls or not fb.issues:
        return None
    issue, n = next(iter(fb.issues.items()))
    if n < 2 and n / fb.calls < 0.3:
        return None
    hi, en = TIP_TEXT.get(issue, TIP_TEXT["less_food"])
    label_hi, label_en = ISSUE_TEXT.get(issue, (issue, issue))
    return {
        "issue": issue, "count": n, "calls": fb.calls,
        "hi": f"कल {n} पालकों ने बताया खाना {label_hi} था — {hi}",
        "en": f"Yesterday {n} parents said the food was {label_en} — {en}",
        "short_hi": hi, "short_en": en[:1].upper() + en[1:],
        # spoken by Annapurna to the cook: one fluent sentence
        "voice_hi": f"कल पेरेंट्स ने खाना {label_hi} बताया था, इसलिए {hi}",
        "voice_en": f"Yesterday parents said the food was {label_en}, so {en}",
    }


NUTRIENT_RISK = {
    "grains": ("ऊर्जा (कैलोरी)", "energy (calories)"),
    "pulses": ("प्रोटीन", "protein"),
    "veg": ("विटामिन व खनिज", "vitamins & minerals"),
    "oil": ("ऊर्जा", "energy"),
}


def nutrient_shortfalls(planned: dict[str, float], issued: dict[str, float]) -> list[dict]:
    """Every ingredient (not just rice) issued below 90% of the norm — and what nutrient that costs."""
    out = []
    for key, plan_kg in planned.items():
        ing = INGREDIENTS[key]
        if ing.category not in NUTRIENT_RISK or key not in issued or plan_kg <= 0:
            continue
        if issued[key] < 0.9 * plan_kg:
            risk_hi, risk_en = NUTRIENT_RISK[ing.category]
            out.append({"key": key, "hi": ing.hi, "en": ing.en, "category": ing.category, "plan_kg": round(plan_kg, 2),
                        "issued_kg": round(issued[key], 2), "risk_hi": risk_hi, "risk_en": risk_en})
    return out


def supply_ratios(planned: dict[str, float], actual: dict[str, float]) -> tuple[float, float]:
    """Calories and protein actually supplied vs planned, from ingredient-level quantities."""
    def total(q: dict[str, float], attr: str) -> float:
        return sum(q.get(k, 0) * getattr(INGREDIENTS[k], attr) for k in planned)
    pk, pp = total(planned, "kcal"), total(planned, "protein")
    return (min(1.1, total(actual, "kcal") / pk) if pk else 1.0, min(1.1, total(actual, "protein") / pp) if pp else 1.0)


def alert(kind: str, severity: str, hi: str, en: str, meta: dict | None = None) -> dict:
    return {"kind": kind, "severity": severity, "hi": hi, "en": en, "meta": meta or {}}


def build_alerts(*, tasting: str, tasting_note: str, eaten: float | None, shortfalls: list[dict], children: int,
                 fb: FeedbackSummary, low_stock: list[dict]) -> list[dict]:
    out = []
    if tasting == "hold":
        out.append(alert("inspection", "critical", f"खाना जांच के लिए रोका गया ({tasting_note}) — जांच पूरी करें",
                         f"Dish on hold for inspection ({tasting_note}) — complete the check"))
    elif tasting == "replaced":
        out.append(alert("incident", "info", f"घटना दर्ज: {tasting_note}", f"Incident logged: {tasting_note}"))
    if fb.urgent:
        out.append(alert("safety", "critical", f"{fb.urgent} माता-पिता ने खाने के बाद बीमारी बताई — तुरंत जांच करें",
                         f"{fb.urgent} parent(s) reported illness after the meal — check now"))
    for sf in shortfalls:
        out.append(alert("nutrient_short", "warning",
                         f"{sf['risk_hi']} कम पड़ सकता है: {sf['hi']} {sf['issued_kg']} किलो निकाला, मानक {sf['plan_kg']} किलो ({children} बच्चे)",
                         f"{sf['risk_en'].capitalize()} at risk: {sf['en']} issued {sf['issued_kg']} kg vs {sf['plan_kg']} kg norm for {children} children",
                         meta=sf))
    if eaten is not None and eaten < 0.65:
        out.append(alert("not_eating", "warning", f"बच्चों ने सिर्फ़ {eaten:.0%} खाना खाया — स्वाद जांचें",
                         f"Children ate only {eaten:.0%} of the food — check taste"))
    if eaten is not None and eaten > 0.92 and fb.calls >= 3 and fb.hungry / fb.calls >= 0.3:
        out.append(alert("under_serving", "warning",
                         f"खाना पूरा खत्म, पर {fb.hungry} माता-पिता कहते हैं बच्चा भूखा रहा — मात्रा कम हो सकती है",
                         f"Food fully finished but {fb.hungry} parents say the child stayed hungry — portions may be short"))
    for issue, n in (fb.issues or {}).items():
        if n >= 2 and issue not in ("hungry", "less_food"):
            hi, en = ISSUE_TEXT.get(issue, (issue, issue))
            out.append(alert("taste", "info", f"{n} माता-पिता: खाना {hi} था", f"{n} parents: food was {en}"))
            break
    for s in low_stock:
        out.append(alert("low_stock", "info", f"{s['hi']} का स्टॉक कम: {s['balance_kg']:.1f} किलो (~{s['days']} दिन)",
                         f"Low stock: {s['en']} {s['balance_kg']:.1f} kg (~{s['days']} days)", meta=s))
    return out


def daily_need_kg(primary: int, upper: int) -> dict[str, float]:
    """Average daily need per ingredient across the weekly menu."""
    need: Counter[str] = Counter()
    dishes = list(DISHES.values())
    for d in dishes:
        gp, gu = per_child_grams(d, "primary"), per_child_grams(d, "upper")
        for k in gp:
            need[k] += (gp[k] * primary + gu[k] * upper) / 1000 / len(dishes)
    return dict(need)


def planned_nutrition(dish: Dish) -> dict:
    return {stage: dict(zip(("kcal", "protein"), nutrition_per_child(dish, stage))) for stage in ("primary", "upper")}


def as_dict(obj) -> dict:
    return asdict(obj)
