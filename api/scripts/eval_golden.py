"""Run the golden test set and print parser accuracy.

Usage: python -m scripts.eval_golden [--verbose]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from app.parser import parse

GOLDEN = Path(__file__).resolve().parent.parent / "tests" / ("golden_holdout.jsonl" if "--holdout" in sys.argv else "golden_hi.jsonl")


def load() -> list[dict]:
    return [json.loads(line) for line in GOLDEN.read_text(encoding="utf-8").splitlines() if line.strip()]


def check(case: dict) -> list[str]:
    p = parse(case["text"], role=case["role"], pending=case.get("pending"),
              pulse_key=case.get("pulse"), call_stage=case.get("stage")).to_dict()
    errors = []
    for key, want in case["expect"].items():
        got = p.get(key)
        if isinstance(want, float) or isinstance(got, float):
            ok = got is not None and abs(float(got) - float(want)) < 1e-6
        elif isinstance(want, list):
            ok = sorted(map(str, got or [])) == sorted(map(str, want)) if key != "numbers" else got == want
        else:
            ok = got == want
        if not ok:
            errors.append(f"{key}: want {want!r} got {got!r}")
    return errors


def main() -> int:
    cases = load()
    failed = 0
    for c in cases:
        errs = check(c)
        if errs:
            failed += 1
            print(f"FAIL {c['id']}: {c['text']}\n      " + "\n      ".join(errs))
        elif "--verbose" in sys.argv:
            print(f"ok   {c['id']}: {c['text']}")
    total = len(cases)
    print(f"\nGolden set: {total - failed}/{total} correct ({100 * (total - failed) / total:.1f}%)")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
