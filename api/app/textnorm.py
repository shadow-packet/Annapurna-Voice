"""Script-independent text normalisation.

Speech engines return Hindi either in Devanagari ("अट्ठाईस किलो") or in
roman script ("atthais kilo"), often mixed with English. We map every word
to a lossy *phonetic key* so that both spellings meet in one place, then
match keys exactly or with edit distance 1. Lexicons are written in both
scripts and normalised with the same function, so they always agree.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache

HALANT = "्"
NUKTA = "़"
ANUSVARA = "ं"
CHANDRABINDU = "ँ"
VISARGA = "ः"

VOWELS = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ii", "उ": "u", "ऊ": "uu", "ऋ": "ru",
    "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ॲ": "a", "ऍ": "e",
}
MATRAS = {
    "ा": "aa", "ि": "i", "ी": "ii", "ु": "u", "ू": "uu", "ृ": "ru", "े": "e",
    "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e", "ॆ": "e", "ॊ": "o",
}
CONSONANTS = {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh",
    "ज": "j", "झ": "jh", "ञ": "n", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh",
    "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p",
    "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l",
    "ळ": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h",
    "क़": "k", "ख़": "kh", "ग़": "g", "ज़": "j", "ड़": "d", "ढ़": "dh", "फ़": "ph",
    "य़": "y", "ऱ": "r",
}
DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
_SCHWA = "@"


def _deva_word(word: str) -> str:
    """Transliterate one Devanagari word; inherent vowels are marked '@'."""
    out: list[str] = []
    i, n = 0, len(word)
    while i < n:
        c = word[i]
        if c in CONSONANTS:
            base = CONSONANTS[c]
            i += 1
            if i < n and word[i] == NUKTA:
                i += 1
            if i < n and word[i] in MATRAS:
                out.append(base + MATRAS[word[i]])
                i += 1
            elif i < n and word[i] == HALANT:
                out.append(base)
                i += 1
            else:
                out.append(base + _SCHWA)
        elif c in VOWELS:
            out.append(VOWELS[c])
            i += 1
        elif c in (ANUSVARA, CHANDRABINDU):
            out.append("n")
            i += 1
        elif c == VISARGA:
            out.append("h")
            i += 1
        elif c in (NUKTA, HALANT):
            i += 1
        else:
            out.append(c)
            i += 1
    return "".join(out)


def squash(s: str) -> str:
    """Collapse spelling variation in a roman word."""
    s = s.lower()
    # Geminate "ch" (बच्चे children) must stay distinct from single (बचे leftover).
    s = s.replace("chch", "C").replace("cch", "C")
    for a, b in (("chh", "ch"), ("ee", "i"), ("ii", "i"), ("oo", "u"), ("uu", "u"),
                 ("w", "v"), ("z", "j"), ("q", "k"), ("f", "ph"), ("mb", "nb"), ("mp", "np")):
        s = s.replace(a, b)
    s = re.sub(r"(th|dh|kh|gh|ch|ph|bh|sh|jh)\1+", r"\1", s)
    s = re.sub(r"([a-z])\1+", r"\1", s)
    return s


def word_keys(word: str) -> tuple[str, ...]:
    """Phonetic keys for one word. First key is the primary one."""
    word = word.translate(DEVANAGARI_DIGITS).lower()
    if not any("ऀ" <= ch <= "ॿ" for ch in word):
        return (squash(word),)
    raw = _deva_word(word)
    # Hindi drops the word-final inherent vowel.
    raw = re.sub(r"@$", "", raw)
    full = squash(raw.replace(_SCHWA, "a"))
    # Variant: keep the first inherent vowel, drop medial ones (सदतीस → sadtis).
    first = raw.find(_SCHWA)
    if first >= 0:
        reduced = raw[: first] + "a" + raw[first + 1:].replace(_SCHWA, "")
        short = squash(reduced)
        if short != full:
            return (full, short)
    return (full,)


@dataclass
class Token:
    raw: str
    keys: tuple[str, ...]
    num: float | None = None
    ordinal: int | None = None

    @property
    def key(self) -> str:
        return self.keys[0]


ORDINAL_SUFFIX = re.compile(r"^([0-8])(st|nd|rd|th|vi|vin|vim|va|ve|ri|ra|li|la|thi|tha)$")
NUM_UNIT = re.compile(r"^(\d+(?:\.\d+)?)([a-z]+)$")
SPLIT = re.compile(r"[^\w.\u0900-\u0963\u0966-\u097f]+")  # danda (।, ॥) acts as a sentence break

# Two-word compounds that are really one word.
COMPOUNDS = {
    ("bal", "vatika"): "balvatika", ("bal", "vatka"): "balvatika",
    ("tur", "dal"): "turdal", ("tuvar", "dal"): "turdal", ("toor", "dal"): "turdal",
    ("arhar", "dal"): "turdal", ("mung", "dal"): "mungdal", ("moong", "dal"): "mungdal",
    ("chana", "dal"): "chanadal", ("kala", "chana"): "kalachana",
    ("mid", "day"): "midday",
}


_COMPOUND_KEYS = {(squash(a), squash(b)): squash(v) for (a, b), v in COMPOUNDS.items()}


def tokenize(text: str) -> list[Token]:
    text = text.translate(DEVANAGARI_DIGITS).lower()
    text = text.replace("-", " ").replace("–", " ")
    pieces: list[str] = []
    for chunk in SPLIT.split(text):
        chunk = chunk.strip(".")
        if not chunk:
            continue
        # split "28kg" -> "28", "kg"; keep "5vi" / "5th" as one ordinal token.
        latin = word_keys(chunk)[0]
        m = NUM_UNIT.match(latin)
        if m and not ORDINAL_SUFFIX.match(latin):
            pieces.extend([m.group(1), m.group(2)])
        else:
            pieces.append(chunk)

    tokens: list[Token] = []
    for p in pieces:
        keys = word_keys(p)
        tok = Token(raw=p, keys=keys)
        if re.fullmatch(r"\d+(\.\d+)?", keys[0]):
            tok.num = float(keys[0])
        else:
            om = ORDINAL_SUFFIX.match(keys[0])
            if om:
                tok.ordinal = int(om.group(1))
        tokens.append(tok)

    merged: list[Token] = []
    i = 0
    while i < len(tokens):
        if i + 1 < len(tokens):
            pair = (tokens[i].key, tokens[i + 1].key)
            if pair in _COMPOUND_KEYS:
                k = _COMPOUND_KEYS[pair]
                merged.append(Token(raw=tokens[i].raw + " " + tokens[i + 1].raw, keys=(k,)))
                i += 2
                continue
        merged.append(tokens[i])
        i += 1
    return merged


def edit_distance(a: str, b: str, limit: int = 2) -> int:
    if abs(len(a) - len(b)) > limit:
        return limit + 1
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


@dataclass
class Lexicon:
    """Maps spellings (any script) to a canonical value."""

    name: str
    exact: dict[str, object] = field(default_factory=dict)
    fuzzy: list[tuple[str, object]] = field(default_factory=list)
    min_fuzzy_len: int = 5

    @classmethod
    def build(cls, name: str, entries: dict[object, list[str]], min_fuzzy_len: int = 5) -> "Lexicon":
        lex = cls(name=name, min_fuzzy_len=min_fuzzy_len)
        for value, spellings in entries.items():
            for s in spellings:
                for k in word_keys(s):
                    lex.exact.setdefault(k, value)
                    lex.fuzzy.append((k, value))
        return lex

    def match(self, tok: Token) -> object | None:
        for k in tok.keys:
            if k in self.exact:
                return self.exact[k]
        key = tok.key
        if len(key) < self.min_fuzzy_len or not key.isalpha():
            return None
        best: list[object] = []
        for cand, value in self.fuzzy:
            if len(cand) >= self.min_fuzzy_len and edit_distance(key, cand, 1) <= 1:
                if value not in best:
                    best.append(value)
        return best[0] if len(best) == 1 else None


def phrase_keys(phrase: str) -> str:
    return " ".join(word_keys(w)[0] for w in phrase.split())


@lru_cache(maxsize=None)
def _phrase_pattern(phrase: str) -> re.Pattern[str]:
    return re.compile(r"(?:^| )" + re.escape(phrase_keys(phrase)) + r"(?: |$)")


def has_phrase(tokens: list[Token], phrases: list[str]) -> bool:
    joined_variants = {" ".join(t.keys[0] for t in tokens), " ".join(t.keys[-1] for t in tokens)}
    for p in phrases:
        pat = _phrase_pattern(p)
        if any(pat.search(j) for j in joined_variants):
            return True
    return False
