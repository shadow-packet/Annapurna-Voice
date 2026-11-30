import json
from pathlib import Path

import pytest

from scripts.eval_golden import check

HERE = Path(__file__).parent
CASES = [json.loads(line) for f in ("golden_hi.jsonl", "golden_holdout.jsonl")
         for line in (HERE / f).read_text(encoding="utf-8").splitlines() if line.strip()]


@pytest.mark.parametrize("case", CASES, ids=[c["id"] for c in CASES])
def test_golden(case):
    assert check(case) == []
