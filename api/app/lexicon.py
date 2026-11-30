"""Hindi + English (Hinglish) word lists. Every entry may be written in
Devanagari or roman script; textnorm normalises both. Add a regional
language by adding spellings here (and reply templates in replies.py)."""

from __future__ import annotations

from .textnorm import Lexicon

HINDI_NUMBERS = (
    "शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस "
    "बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस "
    "पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस "
    "सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ "
    "इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर "
    "पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी "
    "अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे"
).split()

ROMAN_NUMBERS: dict[int, list[str]] = {
    1: ["ek", "ik"], 2: ["do", "doh"], 3: ["teen", "tin"], 4: ["char", "chaar"],
    5: ["paanch", "panch", "पाँच"], 6: ["chhah", "chah", "chhe", "che", "छः", "छे"],
    7: ["saat", "sat"], 8: ["aath", "ath"], 9: ["nau"], 10: ["das", "dus"],
    11: ["gyarah", "gyara"], 12: ["barah", "bara", "baarah"], 13: ["terah", "tera"],
    14: ["chaudah", "chauda", "chodah"], 15: ["pandrah", "pandra", "पन्द्रह"],
    16: ["solah", "sola"], 17: ["satrah", "satra"], 18: ["atharah", "athara", "attharah"],
    19: ["unnis", "unees", "unnees"], 20: ["bees", "bis"], 21: ["ikkees", "ikkis"],
    22: ["baees", "bais", "baais"], 23: ["teis", "teees", "tes"], 24: ["chaubees", "chaubis", "chobis"],
    25: ["pachchees", "pachis", "pachees", "पच्चिस"], 26: ["chhabbees", "chabbis", "chhabbis"],
    27: ["sattaees", "sattais", "sataees"], 28: ["atthaees", "atthais", "athais", "aththais"],
    29: ["untees", "untis"], 30: ["tees", "tis"], 31: ["iktees", "iktis", "ikattis"],
    32: ["battees", "battis", "batis"], 33: ["taintees", "taintis", "tetis"],
    34: ["chauntees", "chautis", "chontis"], 35: ["paintees", "paintis", "pentis"],
    36: ["chhattees", "chattis", "chhattis"], 37: ["saintees", "saintis", "sentis"],
    38: ["adtees", "adatis", "artis", "adtis"], 39: ["untaalees", "untalis"],
    40: ["chaalees", "chalis", "chaalis"], 41: ["iktaalees", "iktalis"], 42: ["bayaalees", "bayalis", "byalis"],
    43: ["taintaalees", "taintalis", "tentalis"], 44: ["chavaalees", "chavalis", "chawalis"],
    45: ["paintaalees", "paintalis", "pentalis"], 46: ["chhiyaalees", "chhiyalis", "chiyalis"],
    47: ["saintaalees", "saintalis", "sentalis"], 48: ["adtaalees", "adtalis", "artalis"],
    49: ["unchaas", "unchas"], 50: ["pachaas", "pachas"], 51: ["ikyaavan", "ikyavan"],
    52: ["baavan", "bavan"], 53: ["tirpan"], 54: ["chauvan", "chauwan"], 55: ["pachpan"],
    56: ["chhappan", "chappan"], 57: ["sattaavan", "sattavan"], 58: ["atthaavan", "atthavan"],
    59: ["unsath"], 60: ["saath", "sath"], 61: ["iksath"], 62: ["baasath", "basath"],
    63: ["tirsath"], 64: ["chaunsath", "chausath"], 65: ["painsath", "pensath"],
    66: ["chhiyaasath", "chhiyasath"], 67: ["sadsath", "sarsath"], 68: ["adsath", "arsath"],
    69: ["unhattar"], 70: ["sattar"], 71: ["ikhattar"], 72: ["bahattar"], 73: ["tihattar"],
    74: ["chauhattar"], 75: ["pachhattar", "pachattar"], 76: ["chhihattar"], 77: ["sathattar"],
    78: ["athhattar", "athattar"], 79: ["unyaasi", "unasi"], 80: ["assi", "assee"],
    81: ["ikyaasi", "ikyasi"], 82: ["bayaasi", "bayasi"], 83: ["tiraasi", "tirasi"],
    84: ["chauraasi", "chaurasi"], 85: ["pachaasi", "pachasi"], 86: ["chhiyaasi", "chhiyasi"],
    87: ["sattaasi", "sattasi"], 88: ["atthaasi", "atthasi"], 89: ["navaasi", "navasi"],
    90: ["nabbe", "nabbay"], 91: ["ikyaanave", "ikyanve"], 92: ["baanave", "banve"],
    93: ["tiraanave", "tiranve"], 94: ["chauraanave", "chauranve"], 95: ["pachaanave", "pachanve"],
    96: ["chhiyaanave", "chhiyanve"], 97: ["sattaanave", "sattanve"], 98: ["atthaanave", "atthanve"],
    99: ["ninyaanave", "ninyanve"],
}

ENGLISH_UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
                 "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
                 "eighteen", "nineteen"]
ENGLISH_TENS = {20: "twenty", 30: "thirty", 40: "forty", 50: "fifty", 60: "sixty", 70: "seventy",
                80: "eighty", 90: "ninety"}


def _number_entries() -> dict[object, list[str]]:
    entries: dict[object, list[str]] = {}
    for value, word in enumerate(HINDI_NUMBERS):
        entries.setdefault(value, []).append(word)
    for value, words in ROMAN_NUMBERS.items():
        entries.setdefault(value, []).extend(words)
    for value, word in enumerate(ENGLISH_UNITS):
        entries.setdefault(value, []).append(word)
    for value, word in ENGLISH_TENS.items():
        entries.setdefault(value, []).append(word)
    # Words that are too risky as numbers in normal speech.
    entries[0] = [w for w in entries[0] if w != "zero"] + ["zero"]
    return entries


NUMBERS = Lexicon.build("number", _number_entries(), min_fuzzy_len=6)

# Fraction words: (kind, value)
FRACTIONS = Lexicon.build("fraction", {
    ("add", 0.25): ["सवा", "sava", "savva", "sawa"],
    ("add", 0.5): ["साढ़े", "साढे", "sadhe", "saadhe", "sade", "saade"],
    ("add", -0.25): ["पौने", "paune", "pone", "paune"],
    ("abs", 1.5): ["डेढ़", "डेढ", "dedh", "derh", "dedha"],
    ("abs", 2.5): ["ढाई", "dhai", "dhaai", "dhaee"],
    ("abs", 0.5): ["आधा", "आधी", "आधे", "aadha", "adha", "aadhi", "half"],
    ("abs", 0.25): ["पाव", "pav", "paav", "quarter"],
}, min_fuzzy_len=99)

HUNDRED = Lexicon.build("hundred", {100: ["सौ", "sau", "hundred"]}, min_fuzzy_len=99)

UNITS = Lexicon.build("unit", {
    "kg": ["किलो", "किलोग्राम", "kilo", "kilos", "kg", "kgs", "kilogram", "kilograms", "keelo"],
    "g": ["ग्राम", "gram", "grams", "gm", "gms", "g", "gr"],
    "l": ["लीटर", "लिटर", "litre", "liter", "litres", "liters", "ltr", "l"],
    "katori": ["कटोरी", "कटोरियां", "katori", "katoriyan", "bowl", "bowls", "वाटी", "vati"],
    "bhagona": ["भगोना", "भगोने", "पतीला", "पतीले", "देगची", "देग", "bhagona", "bhagone", "patila",
                "patile", "degchi", "deg", "vessel", "vessels", "pot", "pots", "handi", "हांडी", "हंडी"],
    "balti": ["बाल्टी", "बाल्टियां", "balti", "bucket", "buckets"],
}, min_fuzzy_len=6)

# Ingredients in the store room (stock keys).
INGREDIENTS = Lexicon.build("ingredient", {
    "rice": ["चावल", "चांवल", "chawal", "chaawal", "chaval", "rice", "चाउर", "tandul", "तांदूळ"],
    "wheat": ["गेहूं", "गेहूँ", "आटा", "gehun", "gehu", "atta", "aata", "wheat", "flour"],
    "turdal": ["turdal", "अरहर", "arhar", "toor", "tur", "तूर", "तुअर"],
    "mungdal": ["mungdal", "मूंग", "मूँग", "moong", "mung", "mug"],
    "chana": ["चना", "चने", "chana", "chane", "chickpea", "chickpeas", "kalachana", "chanadal"],
    "veg": ["सब्जी", "सब्ज़ी", "सब्जियां", "sabzi", "sabji", "subzi", "sabjiyan", "vegetable",
            "vegetables", "veggies", "तरकारी", "tarkari", "bhaji", "भाजी"],
    "oil": ["तेल", "tel", "oil"],
    "salt": ["नमक", "namak", "salt", "मीठ"],
    "spices": ["मसाला", "मसाले", "masala", "masale", "spices", "हल्दी", "haldi", "मिर्च", "mirch"],
}, min_fuzzy_len=5)

# Generic words for "dal / pulse" — resolved to the day's pulse.
PULSE_GENERIC = Lexicon.build("pulse", {"pulse": ["दाल", "dal", "daal", "dāl", "pulse", "pulses",
                                                  "lentil", "lentils", "डाळ"]}, min_fuzzy_len=99)

# Cooked dishes / components (for leftovers and feedback).
DISHES = Lexicon.build("dish", {
    "rice": ["चावल", "भात", "chawal", "chaawal", "chaval", "bhat", "bhaat", "rice"],
    "pulse": ["दाल", "dal", "daal", "lentil", "lentils", "sambar", "सांभर", "सांबर", "chana", "चना", "चने",
              "chane", "chhole", "छोले", "rajma", "राजमा"],
    "main": ["खिचड़ी", "खिचडी", "khichdi", "khichadi", "khichri", "pulao", "पुलाव", "pulav", "biryani",
             "tahri", "तहरी", "tehri"],
    "veg": ["सब्जी", "सब्ज़ी", "sabzi", "sabji", "subzi", "vegetable", "vegetables", "veg", "tarkari", "तरकारी"],
    "roti": ["रोटी", "रोटियां", "roti", "rotiyan", "chapati", "chapatis", "phulka"],
    "food": ["खाना", "भोजन", "khana", "khaana", "bhojan", "food", "meal", "lunch", "jevan"],
}, min_fuzzy_len=5)

CLASS_ORDINALS = Lexicon.build("class", {
    0: ["बालवाटिका", "balvatika", "anganwadi", "ukg", "lkg", "nursery"],
    1: ["पहली", "पहिली", "pehli", "pahli", "pehla", "pahla", "first", "1st"],
    2: ["दूसरी", "दूसरा", "dusri", "doosri", "dusra", "doosra", "second", "2nd"],
    3: ["तीसरी", "तीसरा", "tisri", "teesri", "tisra", "teesra", "third", "3rd"],
    4: ["चौथी", "चौथा", "chauthi", "chouthi", "chautha", "fourth", "4th"],
    5: ["पांचवी", "पांचवीं", "पाँचवीं", "पाँचवी", "panchvi", "paanchvi", "panchvin", "fifth", "5th"],
    6: ["छठी", "छठवीं", "छठवी", "chhathi", "chathi", "chhatvi", "sixth", "6th"],
    7: ["सातवीं", "सातवी", "satvi", "saatvi", "satvin", "seventh", "7th"],
    8: ["आठवीं", "आठवी", "athvi", "aathvi", "athvin", "eighth", "8th"],
}, min_fuzzy_len=5)

CLASS_WORDS = Lexicon.build("classword", {"class": [
    "कक्षा", "क्लास", "class", "kaksha", "std", "standard", "grade", "इयत्ता", "iyatta", "varg", "वर्ग"]},
    min_fuzzy_len=99)

STAGE_WORDS = Lexicon.build("stage", {
    "primary": ["प्राथमिक", "primary", "prathmik", "prathamik", "chhote", "छोटे"],
    "upper": ["उच्च", "upper", "uchch", "uchcha", "bade", "बड़े", "बडे", "middle"],
    "total": ["कुल", "टोटल", "kul", "total", "sab", "सब", "milake", "ekun"],
}, min_fuzzy_len=99)

# ---- Intent cue words -------------------------------------------------------

YES = Lexicon.build("yes", {True: [
    "हाँ", "हां", "हा", "जी", "हांजी", "हाँजी", "सही", "ठीक", "बिल्कुल", "बिलकुल", "हो", "बरोबर",
    "haan", "han", "ha", "haa", "ji", "haanji", "sahi", "theek", "thik", "bilkul", "yes", "yeah", "yep",
    "correct", "right", "ok", "okay", "okk", "done", "confirm", "ho"]}, min_fuzzy_len=99)

NO = Lexicon.build("no", {True: [
    "नहीं", "नही", "ना", "नो", "गलत", "ग़लत", "नाही", "nahi", "nahin", "nhi", "na", "naa", "no",
    "nope", "galat", "wrong", "incorrect", "cancel", "not"]}, min_fuzzy_len=99)

CORRECTION_CUES = ["गलत", "galat", "wrong", "नहीं", "nahi", "nahin", "no", "बदलो", "badlo", "change",
                   "actually", "matlab", "मतलब", "sorry"]

ATTENDANCE_CUES = Lexicon.build("attendance", {True: [
    "हाजिरी", "हाज़िरी", "उपस्थिति", "उपस्थित", "हाजिर", "हाज़िर", "बच्चे", "बच्चों", "छात्र", "विद्यार्थी",
    "haziri", "hajiri", "upasthiti", "upasthit", "hazir", "hajir", "bachche", "bacche",
    "bachcho", "bachchon", "chhatra", "attendance", "present", "students", "children", "kids"]}, min_fuzzy_len=99)

RECEIVE_CUES = ["आया", "आई", "आए", "आये", "मिला", "मिली", "मिले", "पहुंचा", "पहुँचा", "आवक", "जमा",
                "aaya", "aya", "aayi", "aai", "aaye", "mila", "mili", "mile", "pahuncha", "received",
                "arrived", "delivery", "delivered", "supply", "stock aaya", "maal", "माल"]
ISSUE_CUES = ["लिया", "ले लिया", "ले ली", "le li", "ली", "निकाल ली", "लिए", "ले लिए", "निकाला", "निकाल लिया", "liya", "le liya", "liye",
              "le liye", "nikala", "nikal liya", "took", "taken", "take", "got", "ghetla", "घेतला"]
NEXT_CUES = ["आगे", "अगला", "अब क्या", "फिर", "उसके बाद", "aage", "agla", "ab kya", "phir", "uske baad",
             "next", "then", "after that", "what next", "pudhe"]
REPEAT_CUES = ["दोबारा", "फिर से", "फिरसे", "दुबारा", "repeat", "dobara", "dubara", "phir se", "again",
               "kya bola", "क्या बोला", "samjha nahi", "समझा नहीं"]
PLAN_CUES = ["आज क्या", "शुरू", "कितना", "कितनी", "मात्रा", "aaj kya", "shuru", "start", "kitna", "kitni",
             "matra", "how much", "quantity", "quantities", "menu", "plan", "kya banana", "क्या बनाना",
             "kya banega", "क्या बनेगा", "today"]
TASTE_CUES = ["चखा", "चख", "चखी", "चखकर", "चखने", "स्वाद", "chakha", "chakh", "chakhi", "chakhkar",
              "chakhne", "swad", "svad", "taste", "tasted", "tasting", "chav"]
LEFTOVER_CUES = ["बचा", "बची", "बचे", "बच गया", "बच गई", "बच गए", "bacha", "bachi", "bache", "bach gaya",
                 "bach gayi", "bach gaye", "left", "leftover", "leftovers", "remaining", "waste",
                 "wasted", "बर्बाद", "barbad", "fenka", "फेंका"]
NOTHING_LEFT = ["कुछ नहीं बचा", "kuch nahi bacha", "kuchh nahi bacha", "sab khatam", "सब खत्म",
                "सब ख़त्म", "nothing left", "nothing", "khatam", "खत्म", "ख़त्म", "zero"]
INSPECT_OK_CUES = ["जांच हो गई", "जाँच हो गई", "जांच पूरी", "जाँच पूरी", "जांच कर ली", "जाँच कर ली", "जांच ठीक",
                   "jaanch ho gayi", "janch ho gayi", "jach ho gayi", "jaanch puri", "inspection done", "inspected",
                   "checked it", "check ho gaya", "चेक हो गया", "चेक कर लिया"]
REPLACED_CUES = ["बदल दिया", "बदल दी", "बदल दिए", "नया बनाया", "नया खाना", "दोबारा बनाया", "फेंक दिया", "फेंक दी",
                 "हटा दिया", "badal diya", "badal di", "naya banaya", "dobara banaya", "phenk diya", "fenk diya",
                 "replaced", "discarded", "thrown away", "cooked again", "made fresh"]
HELP_CUES = ["मदद", "help", "madad", "क्या बोलूं", "kya bolu", "kaise", "कैसे"]

POSITIVE = Lexicon.build("positive", {True: [
    "अच्छा", "अच्छी", "अच्छे", "बढ़िया", "बढिया", "स्वादिष्ट", "मज़ेदार", "मजेदार", "पसंद", "बहुत अच्छा",
    "accha", "achha", "acha", "achchha", "achhi", "achi", "badhiya", "badiya", "swadisht", "mazedar",
    "majedar", "pasand", "tasty", "good", "nice", "great", "yummy", "delicious", "mast", "maza", "मज़ा",
    "मजा", "khush", "खुश", "chhan"]}, min_fuzzy_len=6)

NEGATIVE = Lexicon.build("negative", {True: [
    "खराब", "ख़राब", "बेकार", "बुरा", "बुरी", "गंदा", "गंदी", "kharab", "bekar", "bekaar", "bura",
    "buri", "ganda", "gandi", "bad", "worst", "yuck", "terrible", "horrible", "awful"]}, min_fuzzy_len=6)

ISSUES = Lexicon.build("issue", {
    "salty": ["नमकीन", "खारा", "खारी", "namkeen", "namkin", "khara", "khari", "salty", "kharat"],
    "spicy": ["तीखा", "तीखी", "तीखे", "मिर्ची", "teekha", "tikha", "teekhi", "tikhi", "spicy", "mirchi"],
    "undercooked": ["कच्चा", "कच्ची", "कच्चे", "kachcha", "kacha", "kachchi", "kachi", "kachche",
                    "raw", "undercooked", "sakht", "सख्त", "kadak", "कड़क"],
    "burnt": ["जला", "जली", "जले", "jala", "jali", "jale", "burnt", "burned", "burnt"],
    "watery": ["पतला", "पतली", "पानी जैसा", "patla", "patli", "watery"],
    "cold": ["ठंडा", "ठंडी", "ठंडे", "thanda", "thandi", "cold"],
    "bland": ["फीका", "फीकी", "फीके", "pheeka", "phika", "fika", "feeka", "bland", "tasteless", "besvad", "बेस्वाद"],
    "less_food": ["कम", "kam", "less", "kami", "insufficient"],
    "hungry": ["भूख", "भूखा", "भूखी", "भूखे", "bhookh", "bhukh", "bhuk", "bhookha", "bhukha", "bhookhi",
               "hungry", "starving"],
}, min_fuzzy_len=6)

# Words that stop service immediately (food safety). value = issue code.
DANGER = Lexicon.build("danger", {
    "insect": ["कीड़ा", "कीड़े", "कीडा", "कीडे", "कीट", "इल्ली", "keeda", "kida", "keede", "kide", "keet",
               "insect", "insects", "worm", "worms", "illi", "कॉकरोच", "cockroach", "tilchatta", "तिलचट्टा"],
    "lizard": ["छिपकली", "chipkali", "chhipkali", "lizard"],
    "smell": ["बदबू", "बदबूदार", "badbu", "badboo", "smell", "smells", "smelly", "stink", "stinks",
              "durgandh", "दुर्गंध"],
    "rotten": ["rotten", "spoiled", "spoilt", "basi", "बासी", "stale", "fungus", "फफूंद", "phaphund"],
    "sick": ["उल्टी", "उलटी", "ulti", "vomit", "vomiting", "vomited", "vomits", "puked", "बीमार", "bimar", "beemar", "sick", "ill",
             "चक्कर", "chakkar", "dizzy", "दस्त", "dast", "diarrhoea", "diarrhea", "बेहोश", "behosh",
             "hospital", "अस्पताल", "aspatal"],
    "stomach": ["पेटदर्द", "petdard", "stomachache"],
}, min_fuzzy_len=99)
DANGER_PHRASES = {
    "stomach": ["पेट दर्द", "pet dard", "pet me dard", "पेट में दर्द", "stomach ache", "stomach pain",
                "pet kharab", "पेट खराब"],
    "smell": ["बू आ", "boo aa", "bu aa", "bad smell"],
    "rotten": ["सड़ गया", "सड़ गई", "सड़ा हुआ", "सड़ी हुई", "sad gaya", "sad gayi", "sada hua", "sadi hui"],
}
