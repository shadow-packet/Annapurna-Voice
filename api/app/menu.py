"""PM POSHAN norms, ingredients and the weekly menu.

Norms (per child per day, Ministry of Education, PM POSHAN):
  Primary / Bal Vatika: 450 kcal, 12 g protein — grains 100 g, pulses 20 g, veg 50 g, oil 5 g
  Upper primary:        700 kcal, 20 g protein — grains 150 g, pulses 30 g, veg 75 g, oil 7.5 g
Nutrient values per 100 g raw are approximate NIN / IFCT figures.
"""

from __future__ import annotations

from dataclasses import dataclass, field

NORMS = {
    "primary": {"kcal": 450, "protein": 12, "grains": 100, "pulses": 20, "veg": 50, "oil": 5.0},
    "upper": {"kcal": 700, "protein": 20, "grains": 150, "pulses": 30, "veg": 75, "oil": 7.5},
}
# Salt and spices are "as per need" in the norms; these are practical kitchen amounts.
CONDIMENTS = {"primary": {"salt": 2.0}, "upper": {"salt": 3.0}}


@dataclass(frozen=True)
class Ingredient:
    key: str
    hi: str
    en: str
    category: str  # grains / pulses / veg / oil / condiment
    kcal: float  # per 100 g raw
    protein: float  # g per 100 g raw


INGREDIENTS: dict[str, Ingredient] = {i.key: i for i in [
    Ingredient("rice", "चावल", "Rice", "grains", 345, 6.8),
    Ingredient("wheat", "आटा", "Wheat flour", "grains", 341, 12.1),
    Ingredient("turdal", "अरहर दाल", "Arhar dal", "pulses", 335, 22.3),
    Ingredient("mungdal", "मूंग दाल", "Moong dal", "pulses", 348, 24.5),
    Ingredient("chana", "काला चना", "Kala chana", "pulses", 360, 17.1),
    Ingredient("veg", "सब्ज़ी", "Vegetables", "veg", 40, 1.8),
    Ingredient("oil", "तेल", "Oil", "oil", 900, 0.0),
    Ingredient("salt", "नमक", "Salt", "condiment", 0, 0.0),
    Ingredient("spices", "मसाला", "Spices", "condiment", 0, 0.0),
]}


@dataclass(frozen=True)
class Component:
    """A cooked part of the meal that can be left over (rice, dal, khichdi…)."""

    key: str  # rice / pulse / main / veg / roti
    hi: str
    en: str
    ingredients: tuple[str, ...]
    yield_factor: float  # cooked kg per raw kg of its ingredients


@dataclass(frozen=True)
class Dish:
    key: str
    hi: str
    en: str
    grain: str
    pulse: str
    components: tuple[Component, ...]
    style: str  # separate / onepot / roti
    emoji: str = "🍛"
    steps: tuple[str, ...] = field(default_factory=tuple)


def _c(key: str, hi: str, en: str, ingredients: tuple[str, ...], y: float) -> Component:
    return Component(key, hi, en, ingredients, y)


DISHES: dict[str, Dish] = {d.key: d for d in [
    Dish("dal_chawal", "दाल-चावल और सब्ज़ी", "Dal, rice & sabzi", "rice", "turdal",
         (_c("rice", "चावल", "Rice", ("rice",), 2.8), _c("pulse", "दाल", "Dal", ("turdal",), 4.5),
          _c("veg", "सब्ज़ी", "Sabzi", ("veg", "oil"), 0.9)), "separate", "🍛"),
    Dish("khichdi", "मूंग दाल खिचड़ी", "Moong dal khichdi", "rice", "mungdal",
         (_c("main", "खिचड़ी", "Khichdi", ("rice", "mungdal", "veg", "oil"), 3.2),), "onepot", "🥣"),
    Dish("roti_dal", "रोटी, अरहर दाल, सब्ज़ी", "Roti, arhar dal & sabzi", "wheat", "turdal",
         (_c("roti", "रोटी", "Roti", ("wheat",), 1.4), _c("pulse", "दाल", "Dal", ("turdal",), 4.5),
          _c("veg", "सब्ज़ी", "Sabzi", ("veg", "oil"), 0.9)), "roti", "🫓"),
    Dish("chana_chawal", "काला चना और चावल", "Kala chana & rice", "rice", "chana",
         (_c("rice", "चावल", "Rice", ("rice",), 2.8), _c("pulse", "चना", "Chana curry", ("chana", "veg", "oil"), 2.6)),
         "separate", "🍲"),
    Dish("veg_pulao", "सब्ज़ी पुलाव और मूंग दाल", "Veg pulao & moong dal", "rice", "mungdal",
         (_c("main", "पुलाव", "Pulao", ("rice", "veg", "oil"), 2.6), _c("pulse", "दाल", "Dal", ("mungdal",), 4.5)),
         "onepot", "🍚"),
    Dish("sambar_rice", "सांभर-चावल", "Sambar rice", "rice", "turdal",
         (_c("rice", "चावल", "Rice", ("rice",), 2.8), _c("pulse", "सांभर", "Sambar", ("turdal", "veg", "oil"), 3.0)),
         "separate", "🍛"),
]}

# Monday = 0 … Saturday = 5. Sunday (6) reuses Monday so a weekend demo still works.
WEEKLY_MENU = ["dal_chawal", "khichdi", "roti_dal", "chana_chawal", "veg_pulao", "sambar_rice", "dal_chawal"]

# Cooked-food vessel sizes (kg) used to turn "आधा भगोना" into kilograms.
VESSEL_KG = {"bhagona": 8.0, "balti": 10.0, "katori": 0.15}
ROTI_KG = 0.035  # one cooked roti


def dish_for_weekday(weekday: int) -> Dish:
    return DISHES[WEEKLY_MENU[weekday % 7]]


def per_child_grams(dish: Dish, stage: str) -> dict[str, float]:
    """Raw grams per child for each ingredient of a dish, from the norms."""
    n = NORMS[stage]
    g: dict[str, float] = {dish.grain: n["grains"], dish.pulse: n["pulses"], "veg": n["veg"], "oil": n["oil"]}
    g.update(CONDIMENTS[stage])
    return g


def nutrition_per_child(dish: Dish, stage: str) -> tuple[float, float]:
    kcal = protein = 0.0
    for key, grams in per_child_grams(dish, stage).items():
        ing = INGREDIENTS[key]
        kcal += ing.kcal * grams / 100
        protein += ing.protein * grams / 100
    return round(kcal), round(protein, 1)
