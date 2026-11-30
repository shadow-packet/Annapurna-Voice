"""Spoken numbers in Hindi / English / digits.

Handles: "28", "अट्ठाईस", "twenty eight", "सवा दो" (2.25), "साढ़े सात" (7.5),
"पौने तीन" (2.75), "डेढ़" (1.5), "ढाई" (2.5), "आधा" (0.5), "एक सौ चालीस" (140),
"डेढ़ सौ" (150), "two and a half" (2.5).
"""

from __future__ import annotations

from dataclasses import dataclass

from .lexicon import FRACTIONS, HUNDRED, NUMBERS
from .textnorm import Token

AND_WORDS = {"and", "aur", "or", "va", "ani"}


@dataclass
class NumSpan:
    value: float
    start: int  # token index (inclusive)
    end: int  # token index (exclusive)


def _basic(tokens: list[Token], i: int) -> tuple[float, int] | None:
    """A plain number (digits or a number word), possibly English tens+units."""
    if i >= len(tokens):
        return None
    tok = tokens[i]
    if tok.num is not None:
        return tok.num, i + 1
    value = NUMBERS.match(tok)
    if not isinstance(value, int):
        return None
    j = i + 1
    # English "twenty eight"
    if value >= 20 and value % 10 == 0 and value < 100 and j < len(tokens):
        nxt = NUMBERS.match(tokens[j])
        if isinstance(nxt, int) and 1 <= nxt <= 9 and tokens[j].num is None:
            return float(value + nxt), j + 1
    return float(value), j


def _with_fraction(tokens: list[Token], i: int) -> tuple[float, int] | None:
    frac = FRACTIONS.match(tokens[i]) if i < len(tokens) else None
    if isinstance(frac, tuple):
        kind, amount = frac
        if kind == "add":
            base = _basic(tokens, i + 1)
            if base is not None:
                return base[0] + amount, base[1]
            return None
        return float(amount), i + 1
    return _basic(tokens, i)


def read_number(tokens: list[Token], i: int) -> tuple[float, int] | None:
    first = _with_fraction(tokens, i)
    if first is None:
        # bare "sau"/"hundred" = 100
        if i < len(tokens) and HUNDRED.match(tokens[i]):
            value, j = 100.0, i + 1
        else:
            return None
    else:
        value, j = first
    # hundreds: "ek sau", "डेढ़ सौ"
    if j < len(tokens) and HUNDRED.match(tokens[j]) and value < 10:
        value *= 100
        j += 1
        k = j + 1 if j < len(tokens) and tokens[j].key in AND_WORDS else j
        rest = _basic(tokens, k)
        if rest is not None and rest[0] < 100:
            value += rest[0]
            j = rest[1]
    # "two and a half" / "do aur aadha"
    if j + 1 < len(tokens) and tokens[j].key in AND_WORDS:
        k = j + 1
        if k < len(tokens) and tokens[k].key == "a":
            k += 1
        frac = FRACTIONS.match(tokens[k]) if k < len(tokens) else None
        if frac == ("abs", 0.5):
            value += 0.5
            j = k + 1
    return value, j


def find_numbers(tokens: list[Token]) -> list[NumSpan]:
    spans: list[NumSpan] = []
    i = 0
    while i < len(tokens):
        if tokens[i].ordinal is not None:
            i += 1
            continue
        got = read_number(tokens, i)
        if got is None:
            i += 1
            continue
        value, j = got
        spans.append(NumSpan(value=value, start=i, end=j))
        i = j
    return spans


def parse_number_text(text: str) -> float | None:
    from .textnorm import tokenize

    spans = find_numbers(tokenize(text))
    return spans[0].value if spans else None
