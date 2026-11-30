import pytest

from app.lexicon import HINDI_NUMBERS
from app.numbers import parse_number_text


@pytest.mark.parametrize("text,value", [
    ("28", 28), ("अट्ठाईस", 28), ("atthaees", 28), ("twenty eight", 28), ("सवा दो", 2.25),
    ("साढ़े सात", 7.5), ("पौने तीन", 2.75), ("डेढ़", 1.5), ("ढाई", 2.5), ("आधा", 0.5),
    ("एक सौ चालीस", 140), ("डेढ़ सौ", 150), ("two and a half", 2.5), ("१२", 12), ("sava do", 2.25),
])
def test_spoken_numbers(text, value):
    assert parse_number_text(text) == value


def test_all_hindi_number_words_round_trip():
    for value, word in enumerate(HINDI_NUMBERS):
        assert parse_number_text(word) == value, word
