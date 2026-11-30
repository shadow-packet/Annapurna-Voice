"""What Annapurna says back, in Hindi and English. Short sentences — they are
spoken aloud to a busy cook. Add a language by adding a column."""

from __future__ import annotations

from .calc import PlanItem, say_qty
from .menu import INGREDIENTS, Dish

CLASS_HI = ["बालवाटिका", "पहली", "दूसरी", "तीसरी", "चौथी", "पांचवीं", "छठी", "सातवीं", "आठवीं"]
CLASS_EN = ["Bal Vatika", "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6", "Class 7", "Class 8"]

T: dict[str, tuple[str, str]] = {
    "att_readback": ("{details}टोटल {total} बच्चे हैं — प्राइमरी में {p} और अपर प्राइमरी में {u}।{missing} क्या यह सही है?",
                    "{details}There are {total} children in total — {p} in primary and {u} in upper primary.{missing} Is that correct?"),
    "att_changed": ("{details}यानी टोटल {total} बच्चे। क्या यह सही है?",
                   "{details}That makes {total} children in total. Is that correct?"),
    "att_missing": (" {names} की संख्या नहीं मिली, शून्य मानूंगी।", " No count for {names}; I will take zero."),
    "att_total_only": ("कुल {total} बच्चे, अनुमानित बंटवारा — प्राथमिक {p}, उच्च प्राथमिक {u}। सही है?",
                       "Total {total} children, estimated split — primary {p}, upper primary {u}. Is that right?"),
    "att_saved": ("हाजिरी सेव हो गई है। आज {total} बच्चों का खाना बनेगा, और कुक को सही मात्रा भेज दी गई है।",
                 "Attendance is saved. Today's meal is for {total} children, and the cook has the exact quantities."),
    "say_correct": ("ठीक है, सही संख्या बोलिए। जैसे: दूसरी 25।", "Okay, say the correct number. For example: class 2, 25."),
    "correction_which": ("किस कक्षा की संख्या बदलूं?", "Which class should I change?"),
    "taste_ok": ("चखने की एंट्री हो गई: स्वाद ठीक है। अब खाना परोस सकते हैं।", "Tasting recorded: taste is fine. You can serve now."),
    "taste_issue": ("चखने की एंट्री: {issues}। परोसने से पहले ठीक करवाइए।", "Tasting recorded: {issues}. Fix it before serving."),
    "taste_hold": ("ध्यान दें: {danger} की सूचना दर्ज की। यह खाना अभी जांच तक रोका गया है और हेडमास्टर को बताया गया है। "
                   "थोड़ा नमूना अलग रख लें। जांच के बाद बोलिए — ‘जांच हो गई, ठीक है’ या ‘खाना बदल दिया’।",
                   "Noted: {danger} reported. This dish is on hold until it is inspected, and the head teacher has been informed. "
                   "Keep a small sample aside. After checking, say ‘inspection done, it's fine’ or ‘food replaced’."),
    "inspect_ok": ("जांच दर्ज: खाना ठीक पाया गया। अब परोस सकते हैं।", "Inspection logged: the food was found fine. You can serve now."),
    "inspect_replaced": ("दर्ज किया: खाना बदला गया। घटना रजिस्टर में सेव है, हेडमास्टर को जानकारी है।",
                         "Logged: the food was replaced. The incident is saved and the head teacher is informed."),
    "inspect_none": ("अभी कोई जांच बाकी नहीं है।", "There is no inspection pending."),
    "hold_first": ("खाना अभी जांच के लिए रुका है। पहले जांच पूरी करें, फिर बोलें ‘जांच हो गई, ठीक है’।",
                   "The food is on hold for inspection. Finish the check, then say ‘inspection done, it's fine’."),
    "taste_teacher": ("चखना शिक्षक करेंगे। शिक्षक से बोलिए कि चखकर बताएं।", "A teacher must taste the food. Please call the teacher."),
    "rcv_readback": ("{item} {qty} आया — सही है?", "{item}, {qty} received — is that right?"),
    "rcv_saved": ("स्टॉक में जोड़ दिया। {item} अब {bal} है।", "Added to stock. {item} is now {bal}."),
    "no_attendance": ("आज की हाजिरी अभी नहीं आई। पहले शिक्षक हाजिरी बोलें।",
                      "Today's attendance is not in yet. The teacher should speak attendance first."),
    "plan_intro": ("आज {total} बच्चों का मेन्यू है: {dish}। ",
                  "Today's menu for {total} children: {dish}. "),
    "plan_item": ("{item}: {qty}।",
                 "{item}: {qty}."),
    "issued": ("{item} दर्ज। ",
              "{item} noted. "),
    "issue_dev": ("रुकिए, {item} कम है — {plan} चाहिए। ",
                 "Wait, the {item} is short — {plan} is needed. "),
    "all_issued": ("सारा सामान निकल गया। 'आगे क्या' बोलिए, मैं बनाने के स्टेप बताऊंगी।",
                   "Everything is taken out. Say 'next' and I will tell you the cooking steps."),
    "nutrient_warn": ("इससे हर बच्चे को {risk} कम मिलेगा, इसलिए पूरी मात्रा लीजिए।",
                     "That means less {risk} for every child, so please take the full amount."),
    "low_stock": ("{item} का स्टॉक कम है, सिर्फ़ {bal} बचा। ", "{item} stock is low, only {bal} left. "),
    "step": ("स्टेप {n}: {text}", "Step {n}: {text}"),
    "steps_done": ("खाना तैयार। परोसने से पहले शिक्षक से चखवाइए।", "Food is ready. Get a teacher to taste it before serving."),
    "left_readback": ("{dish} {qty} बचा है{approx}। क्या यह सही है?",
                     "{qty} of {dish} is left{approx}. Is that correct?"),
    "left_saved": ("नोट किया। बच्चों ने {pct}% खाना खाया — हर बच्चे को {kcal} कैलोरी{protein_part}।",
                  "Noted. Children ate {pct}% of the food — {kcal} kcal per child{protein_part}."),
    "left_none": ("बढ़िया! कुछ नहीं बचा — बच्चों ने पूरा खाना खाया।", "Great! Nothing left — children ate everything."),
    "left_which": ("क्या बचा? जैसे: आधा भगोना चावल।", "What was left? For example: half a pot of rice."),
    "cancelled": ("ठीक है, रद्द किया।", "Okay, cancelled."),
    "nothing_pending": ("अभी कुछ पूछा नहीं था। बोलिए क्या करना है।", "There is nothing to confirm. Tell me what to do."),
    "not_understood": ("माफ़ कीजिए, समझ नहीं आया। दोबारा बोलिए, जैसे: '{example}'।",
                       "Sorry, I did not get that. Try again, for example: '{example}'."),
    "help_teacher": ("आप बोल सकते हैं: 'पहली 28, दूसरी 31', 'खाना चखा, ठीक है', या 'चावल 50 किलो आया'।",
                     "You can say: 'class 1, 28, class 2, 31', 'tasted, it is fine', or '50 kilo rice received'."),
    "help_cook": ("आप बोल सकते हैं: 'आज क्या बनाना है', 'ले लिया', 'आगे क्या', या 'आधा भगोना चावल बचा'।",
                  "You can say: 'what is today's menu', 'taken', 'next', or 'half a pot of rice left'."),
    "call_greeting": ("नमस्ते! मैं अन्नपूर्णा हूँ, स्कूल के मिड-डे मील से बात कर रही हूँ। आज स्कूल का मेन्यू था: {dish}। आपके बच्चे को खाना कैसा लगा?",
                     "Hello! This is Annapurna, calling from the school mid-day meal. Today's school menu was {dish}. How did your child like the food?"),
    "call_ack": ("समझ गई, {summary}। मैं यह बात कल सुबह कुक तक पहुँचा दूँगी। ",
                "I understand, {summary}. I will pass this on to the cook tomorrow morning. "),
    "call_q2": ("क्या आज आपके बच्चे का पेट भर गया था?",
               "Was your child full today?"),
    "call_thanks": ("धन्यवाद! आपकी बात बिना नाम के स्कूल तक पहुँच गई है।",
                   "Thank you! Your feedback has reached the school, without your name."),
    "call_urgent": ("यह गंभीर है। मैंने हेडमास्टर को तुरंत बता दिया है। बच्चा बीमार है तो पास के स्वास्थ्य केंद्र जाइए या 108 पर कॉल कीजिए।",
                    "This is serious. I have informed the head teacher right away. If the child is unwell, go to the nearest health centre or call 108."),
    "call_unclear": ("माफ़ कीजिए, ठीक से सुनाई नहीं दिया। खाना कैसा था — अच्छा, ठीक-ठाक या खराब?",
                     "Sorry, I could not hear clearly. Was the food good, okay or bad?"),
}

DANGER_TEXT = {"insect": ("कीड़ा", "insect"), "lizard": ("छिपकली", "lizard"), "smell": ("बदबू", "bad smell"),
               "rotten": ("सड़ा खाना", "spoiled food"), "sick": ("बीमारी/उल्टी", "illness/vomiting"),
               "stomach": ("पेट दर्द", "stomach pain")}
ISSUE_TEXT = {"salty": ("ज़्यादा नमक", "too salty"), "spicy": ("तीखा", "too spicy"),
              "undercooked": ("कच्चा", "undercooked"), "burnt": ("जला हुआ", "burnt"), "watery": ("पतला", "watery"),
              "cold": ("ठंडा", "cold"), "bland": ("फीका", "bland"), "less_food": ("कम मिला", "not enough"),
              "hungry": ("भूखा रहा", "stayed hungry")}
DISH_TEXT = {"rice": ("चावल", "rice"), "pulse": ("दाल", "dal"), "main": ("खिचड़ी/पुलाव", "khichdi/pulao"),
             "veg": ("सब्ज़ी", "sabzi"), "roti": ("रोटी", "roti"), "food": ("खाना", "food")}
UNIT_TEXT = {"bhagona": ("भगोना", "pot"), "katori": ("कटोरी", "bowl"), "balti": ("बाल्टी", "bucket"),
             "kg": ("किलो", "kilo"), "g": ("ग्राम", "grams"), "l": ("लीटर", "litre")}


def t(key: str, lang: str, **kw: object) -> str:
    hi, en = T[key]
    return (hi if lang == "hi" else en).format(**kw)


def pick(pair: tuple[str, str], lang: str) -> str:
    return pair[0] if lang == "hi" else pair[1]


def class_name(grade: int, lang: str) -> str:
    return (CLASS_HI if lang == "hi" else CLASS_EN)[grade]


def ing_name(key: str, lang: str) -> str:
    ing = INGREDIENTS[key]
    return ing.hi if lang == "hi" else ing.en


def num(x: float) -> str:
    return str(int(x)) if float(x).is_integer() else f"{x:g}"


def spoken_qty(qty: float, unit: str | None, lang: str) -> str:
    if unit in (None, "kg"):
        return say_qty(qty, lang)
    if unit == "g":
        return say_qty(qty / 1000, lang)
    if qty == 0.5:
        word = "आधा" if lang == "hi" else "half a"
    elif qty == 0.25:
        word = "पाव" if lang == "hi" else "a quarter"
    elif qty == 0.75:
        word = "पौना" if lang == "hi" else "three quarters of a"
    elif qty == 1.5:
        word = "डेढ़" if lang == "hi" else "one and a half"
    else:
        word = num(qty)
    return f"{word} {pick(UNIT_TEXT.get(unit, (unit, unit)), lang)}"


# ---------------------------------------------------------------- cooking steps

def cooking_steps(dish: Dish, items: list[PlanItem], lang: str) -> list[str]:
    q = {i.key: i for i in items}

    def s(key: str) -> str:
        return say_qty(q[key].kg, lang) if key in q else ""

    grain, pulse = dish.grain, dish.pulse
    g_kg, p_kg = (q[grain].kg if grain in q else 0), (q[pulse].kg if pulse in q else 0)
    hi = lang == "hi"
    gname, pname = ing_name(grain, lang), ing_name(pulse, lang)
    steps: list[str] = []
    if pulse == "chana":
        steps.append(f"{pname} {s(pulse)} रात भर भिगोया हुआ हो। उसे धोकर {round(p_kg * 3)} लीटर पानी में उबालिए।" if hi else
                     f"The {pname} ({s(pulse)}) should be soaked overnight. Wash and boil it in {round(p_kg * 3)} litres of water.")
    if dish.style == "roti":
        steps.append(f"आटा {s(grain)} में करीब {round(g_kg * 0.6)} लीटर पानी डालकर गूंथिए।" if hi else
                     f"Knead {s(grain)} of flour with about {round(g_kg * 0.6)} litres of water.")
    elif dish.style == "onepot" and dish.key == "khichdi":
        steps.append(f"{gname} {s(grain)} और {pname} {s(pulse)} साथ में साफ़ करके दो बार धोइए।" if hi else
                     f"Clean and wash {s(grain)} {gname} and {s(pulse)} {pname} together, twice.")
    else:
        steps.append(f"{gname} {s(grain)} साफ़ करके दो बार धोइए।" if hi else f"Clean {s(grain)} of {gname} and wash it twice.")
    steps.append(f"सब्ज़ी {s('veg')} पहले धोइए, फिर काटिए — ऐसे पोषण नहीं बहता।" if hi else
                 f"Wash the vegetables ({s('veg')}) first, then cut — this keeps the nutrients.")
    if dish.style == "onepot":
        water = round((g_kg + (p_kg if dish.key == "khichdi" else 0)) * 3)
        steps.append(f"तेल {s('oil')} में तड़का लगाइए, सब्ज़ी भूनिए, फिर सब डालकर {water} लीटर पानी में धीमी आंच पर पकाइए।" if hi else
                     f"Heat {s('oil')} of oil for tadka, fry the vegetables, add everything with {water} litres of water and cook on low flame.")
        if dish.key != "khichdi":
            steps.append(f"{pname} {s(pulse)} को {round(p_kg * 4)} लीटर पानी में हल्दी डालकर अलग पकाइए।" if hi else
                         f"Cook {s(pulse)} of {pname} separately in {round(p_kg * 4)} litres of water with turmeric.")
    else:
        if dish.style != "roti":
            steps.append(f"{gname} को {round(g_kg * 2)} लीटर उबलते पानी में पकाइए।" if hi else
                         f"Cook the {gname} in {round(g_kg * 2)} litres of boiling water.")
        if pulse != "chana":
            steps.append(f"{pname} {s(pulse)} धोकर {round(p_kg * 4)} लीटर पानी में हल्दी डालकर पकाइए।" if hi else
                         f"Wash {s(pulse)} of {pname} and cook it in {round(p_kg * 4)} litres of water with turmeric.")
        steps.append(f"तेल {s('oil')} में तड़का लगाइए, नमक {s('salt')} डालिए।" if hi else
                     f"Make the tadka in {s('oil')} of oil and add {s('salt')} of salt.")
    if dish.style == "roti":
        steps.append("रोटियां बेलकर सेंकिए, हर छोटे बच्चे के लिए करीब 3 और बड़े के लिए 5।" if hi else
                     "Roll and cook the rotis — about 3 per small child and 5 per older child.")
    steps.append("खाना तैयार होने पर शिक्षक को चखने के लिए बुलाइए। ढककर रखिए।" if hi else
                 "When the food is ready, call a teacher to taste it. Keep it covered.")
    return steps


EXAMPLES = {
    "teacher": ("पहली 28, दूसरी 31", "class 1 28, class 2 31"),
    "cook": ("आज क्या बनाना है", "what is today's menu"),
    "parent": ("दाल अच्छी थी पर नमक ज़्यादा था", "the dal was good but salty"),
}
